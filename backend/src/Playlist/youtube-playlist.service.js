const axios = require('axios');

const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';
const MAX_IMPORT_TRACKS = 150;
const safeThumbnail = (value) => {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && (url.hostname === 'i.ytimg.com' || url.hostname.endsWith('.ytimg.com')) ? url.href : null;
    } catch {
        return null;
    }
};
const thumbnailSizes = ['uhd', 'qhd', 'fhd', 'maxres', 'standard', 'high', 'medium', 'default'];
const stableThumbnail = (thumbnails = {}) => ['high', 'medium', 'default']
    .map(size => safeThumbnail(thumbnails[size]?.url)).find(Boolean) || null;
const probeThumbnail = async (url) => {
    const response = await axios.head(url, { timeout: 4000, validateStatus: () => true });
    const contentType = String(response.headers['content-type'] || '');
    const contentLength = Number(response.headers['content-length'] || 0);
    return response.status === 200 && contentType.startsWith('image/') && contentLength >= 4000;
};
const resolveAvailableThumbnail = async (thumbnails = {}, probe = probeThumbnail) => {
    for (const size of thumbnailSizes) {
        const url = safeThumbnail(thumbnails[size]?.url);
        if (!url) continue;
        try {
            if (await probe(url)) return { cover: url, verified: true };
        } catch (_) { /* Try the next thumbnail size. */ }
    }
    return { cover: stableThumbnail(thumbnails), verified: false };
};

const extractPlaylistId = (value) => {
    let url;
    try {
        url = new URL(String(value || '').trim());
    } catch {
        throw Object.assign(new Error('Hãy nhập một đường dẫn playlist YouTube hợp lệ.'), { status: 400 });
    }

    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
        throw Object.assign(new Error('Hiện chỉ hỗ trợ playlist từ YouTube.'), { status: 400 });
    }

    const playlistId = url.searchParams.get('list');
    if (!playlistId || !/^[A-Za-z0-9_-]{10,128}$/.test(playlistId)) {
        throw Object.assign(new Error('Không tìm thấy mã playlist trong đường dẫn.'), { status: 400 });
    }
    return playlistId;
};

const extractYoutubeVideoId = (value) => {
    let url;
    try {
        const input = String(value || '').trim();
        if (input.length > 2048) throw new Error('URL too long');
        url = new URL(input);
    } catch {
        throw Object.assign(new Error('Hãy nhập đường dẫn video YouTube hợp lệ.'), { status: 400 });
    }

    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
        throw Object.assign(new Error('Hãy nhập đường dẫn video YouTube hợp lệ.'), { status: 400 });
    }

    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) {
        throw Object.assign(new Error('Hiện chỉ hỗ trợ video từ YouTube.'), { status: 400 });
    }

    let videoId = null;
    if (host === 'youtu.be') videoId = url.pathname.split('/').filter(Boolean)[0];
    else if (url.pathname === '/watch') videoId = url.searchParams.get('v');
    else if (/^\/(shorts|embed|live)\//.test(url.pathname)) videoId = url.pathname.split('/')[2];

    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        throw Object.assign(new Error('Không tìm thấy mã video trong đường dẫn.'), { status: 400 });
    }
    return videoId;
};

const parseYoutubeDuration = (duration = '') => {
    const match = String(duration).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    if (!match) return null;
    const seconds = (Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0);
    return seconds > 0 ? seconds : null;
};

const getYoutubeVideo = async (value) => {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
        throw Object.assign(new Error('Backend chưa được cấu hình YOUTUBE_API_KEY.'), { status: 503, code: 'YOUTUBE_NOT_CONFIGURED' });
    }

    const videoId = extractYoutubeVideoId(value);
    const response = await axios.get(`${YOUTUBE_API}/videos`, {
        params: { part: 'snippet,contentDetails,status', id: videoId, key: apiKey }, timeout: 12000
    });
    const video = response.data?.items?.[0];
    if (!video?.snippet || video.status?.privacyStatus !== 'public') {
        throw Object.assign(new Error('Không tìm thấy video công khai hoặc video không thể truy cập.'), { status: 404 });
    }
    if (video.status?.embeddable === false) {
        throw Object.assign(new Error('Video này không cho phép phát nhúng trên MUSI.'), { status: 422 });
    }

    const snippet = video.snippet;
    const thumbnails = snippet.thumbnails || {};
    const { cover, verified: coverVerified } = await resolveAvailableThumbnail(thumbnails);
    return {
        provider: 'youtube',
        videoId,
        title: String(snippet.title || '').trim().slice(0, 255),
        artist: String(snippet.videoOwnerChannelTitle || snippet.channelTitle || 'YouTube').trim().slice(0, 255),
        cover,
        coverVerified,
        durationSeconds: parseYoutubeDuration(video.contentDetails?.duration)
    };
};

const getYoutubePlaylist = async (value) => {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
        throw Object.assign(new Error('Backend chưa được cấu hình YOUTUBE_API_KEY.'), { status: 503, code: 'YOUTUBE_NOT_CONFIGURED' });
    }

    const playlistId = extractPlaylistId(value);
    const playlistResponse = await axios.get(`${YOUTUBE_API}/playlists`, {
        params: { part: 'snippet', id: playlistId, maxResults: 1, key: apiKey }, timeout: 12000
    });
    const playlist = playlistResponse.data?.items?.[0];
    if (!playlist) throw Object.assign(new Error('Không tìm thấy playlist công khai hoặc playlist không thể truy cập.'), { status: 404 });

    const tracks = [];
    let pageToken;
    let truncated = false;
    do {
        const response = await axios.get(`${YOUTUBE_API}/playlistItems`, {
            params: {
                part: 'snippet,contentDetails', playlistId, maxResults: 50,
                ...(pageToken ? { pageToken } : {}), key: apiKey
            }, timeout: 12000
        });
        const items = Array.isArray(response.data?.items) ? response.data.items : [];
        for (const item of items) {
            const snippet = item?.snippet;
            const videoId = item?.contentDetails?.videoId || snippet?.resourceId?.videoId;
            if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || !snippet?.title || snippet.title === 'Deleted video' || snippet.title === 'Private video') continue;
            const thumbs = snippet.thumbnails || {};
            const thumbnail = stableThumbnail(thumbs);
            tracks.push({
                id: `youtube:${videoId}`,
                provider: 'youtube',
                videoId,
                title: String(snippet.title).slice(0, 500),
                artist: String(snippet.videoOwnerChannelTitle || snippet.channelTitle || 'YouTube').slice(0, 200),
                cover: thumbnail,
                total_views: 0,
                position: Number.isInteger(snippet.position) ? snippet.position : tracks.length
            });
            if (tracks.length >= MAX_IMPORT_TRACKS) break;
        }
        if (tracks.length >= MAX_IMPORT_TRACKS) {
            truncated = Boolean(response.data?.nextPageToken);
            pageToken = null;
        } else {
            pageToken = response.data?.nextPageToken;
        }
    } while (pageToken);

    const snippet = playlist.snippet || {};
    const thumbs = snippet.thumbnails || {};
    return {
        provider: 'youtube',
        sourcePlaylistId: playlistId,
        title: String(snippet.title || 'YouTube playlist').slice(0, 100),
        cover: stableThumbnail(thumbs) || tracks[0]?.cover || null,
        trackCount: tracks.length,
        tracks,
        truncated
    };
};

module.exports = { extractPlaylistId, getYoutubePlaylist, extractYoutubeVideoId, getYoutubeVideo, resolveAvailableThumbnail, MAX_IMPORT_TRACKS };
