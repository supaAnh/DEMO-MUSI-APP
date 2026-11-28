const { Op } = require('sequelize');
const { sequelize } = require('../../config/database');
const Song = require('./song.model');
const SongStats = require('./songStats.model');
const ListeningHistory = require('../Listening/listening-history.model');
const Playlist = require('../Playlist/playlist.model');
const ArtistFollow = require('../Artist/artist-follow.model');
const { normalizeArtistName, getArtistKey } = require('../Artist/artist-utils');

const UNKNOWN_ARTIST_KEY = getArtistKey('Chưa rõ nghệ sĩ');
const SONG_ATTRIBUTES = [
    'id', 'title', 'artist', 'cover', 'audio_url', 'total_views',
    'source_provider', 'source_video_id', 'createdAt'
];

const addArtistAffinity = (affinity, names, artistName, weight) => {
    const name = normalizeArtistName(artistName);
    const key = getArtistKey(name);
    if (!name || !key || key === UNKNOWN_ARTIST_KEY) return;
    affinity.set(key, (affinity.get(key) || 0) + weight);
    if (!names.has(key)) names.set(key, name);
};

const getPlayableSong = song => Boolean(song.audio_url || (
    song.source_provider === 'youtube' && song.source_video_id
));

exports.getRecommendationsForUser = async (userId, requestedLimit = 12, options = {}) => {
    const limit = Math.max(1, Math.min(30, Number.parseInt(requestedLimit, 10) || 12));
    const clientExcludedSongIds = [...new Set((Array.isArray(options.excludeIds) ? options.excludeIds : []).filter(Boolean))];
    const allowRepeat = options.allowRepeat === true;
    const [historyRows, favoritePlaylist, followedRows] = await Promise.all([
        ListeningHistory.findAll({
            where: { user_id: userId },
            include: [{
                model: Song,
                as: 'song',
                attributes: ['id', 'artist'],
                required: true
            }],
            order: [['last_played_at', 'DESC']],
            limit: 40
        }),
        Playlist.findOne({
            where: { user_id: userId, title: 'Yêu thích' },
            attributes: ['id']
        }),
        ArtistFollow.findAll({
            where: { user_id: userId },
            attributes: ['artist_name', 'artist_key'],
            order: [['createdAt', 'DESC']],
            limit: 100
        })
    ]);

    const likedSongs = favoritePlaylist
        ? await favoritePlaylist.getSongs({
            attributes: ['id', 'artist'],
            joinTableAttributes: [],
            limit: 60
        })
        : [];

    const artistAffinity = new Map();
    const artistNames = new Map();
    const followedArtistKeys = new Set();
    const likedArtistKeys = new Set();

    historyRows.forEach((row, index) => {
        const recencyWeight = index < 8 ? 2.2 : index < 20 ? 1.5 : 1;
        const repeatWeight = Math.min(5, Math.max(1, Number(row.play_count) || 1)) * 0.45;
        addArtistAffinity(artistAffinity, artistNames, row.song?.artist, recencyWeight + repeatWeight);
    });

    likedSongs.forEach(song => {
        const key = getArtistKey(song.artist);
        if (!key || key === UNKNOWN_ARTIST_KEY) return;
        likedArtistKeys.add(key);
        addArtistAffinity(artistAffinity, artistNames, song.artist, 5);
    });

    followedRows.forEach(follow => {
        const name = follow.artist_name || follow.artist_key;
        const key = getArtistKey(name);
        if (!key || key === UNKNOWN_ARTIST_KEY) return;
        followedArtistKeys.add(key);
        addArtistAffinity(artistAffinity, artistNames, name, 8);
    });

    const recentSongIds = historyRows.slice(0, 16).map(row => row.song_id).filter(Boolean);
    const excludedSongIds = [...new Set([
        ...(allowRepeat ? [] : recentSongIds),
        ...(allowRepeat ? [] : likedSongs.map(song => song.id)),
        ...clientExcludedSongIds
    ])];
    const candidateWhere = {
        is_public: true,
        [Op.or]: [
            { audio_url: { [Op.not]: null } },
            { source_provider: 'youtube', source_video_id: { [Op.not]: null } }
        ]
    };
    if (excludedSongIds.length) candidateWhere.id = { [Op.notIn]: excludedSongIds };

    const affinityArtistNames = [...artistNames.entries()]
        .sort((left, right) => (artistAffinity.get(right[0]) || 0) - (artistAffinity.get(left[0]) || 0))
        .slice(0, 24)
        .map(([, name]) => name);
    const relatedArtistCondition = affinityArtistNames.length
        ? { [Op.or]: affinityArtistNames.map(name => ({ artist: { [Op.iLike]: name.replace(/[\\%_]/g, '\\$&') } })) }
        : null;

    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 13);
    const sinceDate = twoWeeksAgo.toISOString().slice(0, 10);

    const [relatedSongs, popularSongs, trendingRows] = await Promise.all([
        relatedArtistCondition
            ? Song.findAll({
                where: { [Op.and]: [candidateWhere, relatedArtistCondition] },
                attributes: SONG_ATTRIBUTES,
                order: [['total_views', 'DESC'], ['createdAt', 'DESC']],
                limit: 120
            })
            : Promise.resolve([]),
        Song.findAll({
            where: candidateWhere,
            attributes: SONG_ATTRIBUTES,
            order: [['total_views', 'DESC'], ['createdAt', 'DESC']],
            limit: 120
        }),
        SongStats.findAll({
            attributes: ['song_id', [sequelize.fn('SUM', sequelize.col('daily_views')), 'period_views']],
            where: { date: { [Op.gte]: sinceDate } },
            group: ['song_id'],
            order: [[sequelize.fn('SUM', sequelize.col('daily_views')), 'DESC']],
            limit: 100,
            raw: true
        })
    ]);

    const trendBySongId = new Map(trendingRows.map(row => [row.song_id, Number(row.period_views) || 0]));
    const trendingIds = [...trendBySongId.keys()];
    const trendingSongs = trendingIds.length
        ? await Song.findAll({
            where: { [Op.and]: [candidateWhere, { id: { [Op.in]: trendingIds } }] },
            attributes: SONG_ATTRIBUTES
        })
        : [];

    const candidates = new Map();
    [...relatedSongs, ...popularSongs, ...trendingSongs].forEach(song => {
        if (!candidates.has(song.id)) candidates.set(song.id, song);
    });

    const maxPeriodViews = Math.max(0, ...trendBySongId.values());
    const maxTotalViews = Math.max(0, ...[...candidates.values()].map(song => Number(song.total_views) || 0));
    const now = Date.now();
    const ranked = [...candidates.values()]
        .filter(song => !excludedSongIds.includes(song.id) && getPlayableSong(song))
        .map(song => {
            const artistKey = getArtistKey(song.artist);
            const affinity = artistAffinity.get(artistKey) || 0;
            const periodViews = trendBySongId.get(song.id) || 0;
            const totalViews = Number(song.total_views) || 0;
            const ageDays = song.createdAt ? Math.max(0, (now - new Date(song.createdAt).getTime()) / 86_400_000) : 365;
            const trendScore = maxPeriodViews ? Math.log1p(periodViews) / Math.log1p(maxPeriodViews) * 8 : 0;
            const popularityScore = maxTotalViews ? Math.log1p(totalViews) / Math.log1p(maxTotalViews) * 3 : 0;
            const freshnessScore = Math.max(0, 1 - ageDays / 30) * 1.5;
            const recommendationReason = followedArtistKeys.has(artistKey)
                ? 'Nghệ sĩ bạn theo dõi'
                : likedArtistKeys.has(artistKey)
                    ? 'Nghệ sĩ bạn yêu thích'
                    : affinity > 0
                        ? 'Gần với gu nghe của bạn'
                        : 'Đang thịnh hành';

            return {
                song,
                artistKey: artistKey && artistKey !== UNKNOWN_ARTIST_KEY ? artistKey : song.id,
                score: affinity * 10 + trendScore + popularityScore + freshnessScore,
                totalViews,
                recommendationReason
            };
        })
        .sort((left, right) => right.score - left.score || right.totalViews - left.totalViews);

    const selected = [];
    const deferred = [];
    const artistCounts = new Map();
    for (const candidate of ranked) {
        const artistCount = artistCounts.get(candidate.artistKey) || 0;
        if (artistCount >= 2) {
            deferred.push(candidate);
            continue;
        }
        selected.push(candidate);
        artistCounts.set(candidate.artistKey, artistCount + 1);
        if (selected.length >= limit) break;
    }
    if (selected.length < limit) {
        for (const candidate of deferred) {
            selected.push(candidate);
            if (selected.length >= limit) break;
        }
    }

    return selected.map(({ song, recommendationReason }) => ({
        id: song.id,
        title: song.title,
        artist: song.artist || 'Chưa rõ nghệ sĩ',
        cover: song.cover,
        coverImg: song.cover || 'https://placehold.co/150x150/1e90ff/ffffff?text=Music',
        audio_url: song.audio_url,
        total_views: Number(song.total_views) || 0,
        provider: song.source_provider || null,
        videoId: song.source_video_id || null,
        recommendationReason
    }));
};
