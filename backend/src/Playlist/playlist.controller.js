const Playlist = require('./playlist.model');
const Album = require('../Album/album.model');
const Song = require('../Song/song.model');
const cache = require('../../config/redis');
const { getShareCode } = require('../utils/shareCode');
const { isStringWithin } = require('../utils/inputValidation');
const { Op } = require('sequelize');
const LibraryItem = require('../Library/library.model');
const PlaylistCollaborator = require('./playlist-collaborator.model');
const User = require('../User/user.model');
const UserNotification = require('../Admin/admin-notification.model');
const { getYoutubePlaylist } = require('./youtube-playlist.service');
const { sequelize } = require('../../config/database');

const LIBRARY_TTL = 60;          // 60 giây
const DETAILS_TTL = 300;         // 5 phút cho chi tiết playlist/album
const libraryKey = (userId) => `library:${userId}`;
const playlistDetailKey = (id) => `playlist_detail:v2:${id}`;
const formatSong = (song) => ({
    id: song.id,
    title: song.title,
    artist: song.artist || 'Chưa rõ nghệ sĩ',
    album: song.album?.title || null,
    cover: song.cover || null,
    audio_url: song.audio_url || null,
    total_views: song.total_views || 0,
    ...(song.source_provider ? { provider: song.source_provider, videoId: song.source_video_id } : {})
});

const createYouTubePlaylist = async (userId, metadata, { title, avatar } = {}) => {
    const existing = await Playlist.findOne({
        where: { user_id: userId, source_provider: 'youtube', source_playlist_id: metadata.sourcePlaylistId },
        include: [{ model: Song, as: 'songs' }]
    });
    if (existing) {
        const songs = (existing.songs || []).map(formatSong);
        return {
            created: false,
            playlist: {
                id: existing.id,
                title: existing.title,
                avatar: existing.avatar || null,
                cover: existing.cover || null,
                type: 'playlist',
                owner: 'Bạn',
                sourceProvider: existing.source_provider,
                sourcePlaylistId: existing.source_playlist_id,
                trackCount: songs.length || existing.external_tracks?.length || 0,
                songs: songs.length ? songs : existing.external_tracks || []
            }
        };
    }

    const transaction = await sequelize.transaction();
    try {
        const playlist = await Playlist.create({
            title: String(title || '').trim().slice(0, 100) || metadata.title,
            user_id: userId,
            cover: metadata.cover,
            avatar: avatar || metadata.cover,
            source_provider: metadata.provider,
            source_playlist_id: metadata.sourcePlaylistId,
            is_public: true
        }, { transaction });

        await Song.bulkCreate(metadata.tracks.map(track => ({
            title: track.title,
            artist: track.artist,
            uploader_id: userId,
            cover: track.cover,
            audio_url: null,
            source_provider: 'youtube',
            source_video_id: track.videoId,
            is_public: true
        })), { transaction, ignoreDuplicates: true });

        const storedSongs = await Song.findAll({
            where: {
                uploader_id: userId,
                source_provider: 'youtube',
                source_video_id: { [Op.in]: metadata.tracks.map(track => track.videoId) }
            },
            transaction
        });
        const songByVideoId = new Map(storedSongs.map(song => [song.source_video_id, song]));
        const songs = metadata.tracks.map(track => songByVideoId.get(track.videoId)).filter(Boolean);

        await playlist.addSongs(songs, { transaction });
        await transaction.commit();

        return {
            created: true,
            playlist: {
                id: playlist.id,
                title: playlist.title,
                avatar: playlist.avatar || null,
                cover: playlist.cover || null,
                type: 'playlist',
                owner: 'Bạn',
                sourceProvider: playlist.source_provider,
                sourcePlaylistId: playlist.source_playlist_id,
                trackCount: songs.length,
                songs: songs.map(formatSong)
            }
        };
    } catch (error) {
        await transaction.rollback();
        throw error;
    }
};

const invalidatePlaylistCaches = async (playlistId, ownerId, additionalUserIds = []) => {
    const collaborators = await PlaylistCollaborator.findAll({
        where: { playlist_id: playlistId, status: 'active' },
        attributes: ['user_id'],
        raw: true
    });
    const userIds = [...new Set([ownerId, ...additionalUserIds, ...collaborators.map(row => row.user_id)].filter(Boolean))];
    await cache.del(playlistDetailKey(playlistId), ...userIds.map(libraryKey));
};
let libraryTableReady;

const ensureLibraryTable = async () => {
    if (!libraryTableReady) {
        libraryTableReady = LibraryItem.sync().catch(error => {
            libraryTableReady = null;
            throw error;
        });
    }
    return libraryTableReady;
};

exports.previewYouTubePlaylist = async (req, res) => {
    try {
        const playlist = await getYoutubePlaylist(req.body?.url);
        return res.json({ success: true, data: playlist });
    } catch (error) {
        if (error.response) {
            const status = error.response.status === 404 ? 404 : error.response.status === 403 ? 503 : 502;
            const message = status === 404 ? 'Không tìm thấy playlist công khai hoặc playlist không thể truy cập.'
                : status === 503 ? 'YouTube API từ chối yêu cầu. Kiểm tra API key, quyền YouTube Data API v3 và quota.'
                    : 'YouTube đang tạm thời không thể trả dữ liệu.';
            return res.status(status).json({ message });
        }
        return res.status(error.status || 500).json({ code: error.code, message: error.message || 'Không thể đọc playlist YouTube.' });
    }
};

exports.importYouTubePlaylist = async (req, res) => {
    try {
        const metadata = await getYoutubePlaylist(req.body?.url);
        if (!metadata.tracks.length) return res.status(422).json({ message: 'Playlist này không có video công khai nào có thể phát.' });
        const result = await createYouTubePlaylist(req.user.id, metadata, req.body || {});
        await cache.del(libraryKey(req.user.id));

        return res.status(201).json({
            success: true,
            alreadyImported: !result.created,
            message: result.created ? 'Đã nhập playlist YouTube vào thư viện.' : 'Playlist YouTube này đã có trong thư viện.',
            playlist: result.playlist,
            truncated: metadata.truncated
        });
    } catch (error) {
        if (error.response) {
            const status = error.response.status === 404 ? 404 : error.response.status === 403 ? 503 : 502;
            const message = status === 404 ? 'Không tìm thấy playlist công khai hoặc playlist không thể truy cập.'
                : status === 503 ? 'YouTube API từ chối yêu cầu. Kiểm tra API key, quyền YouTube Data API v3 và quota.'
                    : 'YouTube đang tạm thời không thể nhập playlist.';
            return res.status(status).json({ message });
        }
        return res.status(error.status || 500).json({ code: error.code, message: error.message || 'Không thể nhập playlist YouTube.' });
    }
};

const normalizeTrackText = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLocaleLowerCase('vi')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// SoundCloud metadata is used transiently to match tracks already in Musirist.
exports.matchSoundCloudTracks = async (req, res) => {
    try {
        const tracks = req.body?.tracks;
        if (!Array.isArray(tracks) || tracks.length === 0 || tracks.length > 150) {
            return res.status(400).json({ message: 'Danh sách bài hát phải có từ 1 đến 150 mục.' });
        }

        const safeTracks = tracks.map((track, sourceIndex) => ({
            sourceIndex,
            title: typeof track?.title === 'string' ? track.title.trim().slice(0, 300) : '',
            artist: typeof track?.artist === 'string' ? track.artist.trim().slice(0, 200) : ''
        })).filter(track => track.title && track.artist);

        if (!safeTracks.length) return res.status(422).json({ message: 'Không đọc được tên bài hát và nghệ sĩ từ playlist.' });

        const songs = await Song.findAll({
            where: {
                [Op.or]: [{ is_public: true }, { is_public: null }, { uploader_id: req.user.id }]
            },
            attributes: ['id', 'title', 'artist']
        });
        const songsByMetadata = new Map();
        for (const song of songs) {
            const key = `${normalizeTrackText(song.title)}|${normalizeTrackText(song.artist)}`;
            if (!songsByMetadata.has(key)) songsByMetadata.set(key, song);
        }

        const matchedRows = safeTracks.flatMap(track => {
            const song = songsByMetadata.get(`${normalizeTrackText(track.title)}|${normalizeTrackText(track.artist)}`);
            return song ? [{ sourceIndex: track.sourceIndex, songId: song.id }] : [];
        });
        const matchedSongIds = [...new Set(matchedRows.map(match => match.songId))];
        const matchedSongs = matchedSongIds.length ? await Song.findAll({
            where: {
                id: { [Op.in]: matchedSongIds },
                [Op.or]: [{ is_public: true }, { is_public: null }, { uploader_id: req.user.id }]
            },
            attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id']
        }) : [];
        const matchedSongsById = new Map(matchedSongs.map(song => [song.id, song]));
        const matches = matchedRows.flatMap(match => {
            const song = matchedSongsById.get(match.songId);
            return song ? [{ sourceIndex: match.sourceIndex, song: formatSong(song) }] : [];
        });

        return res.json({ success: true, totalTracks: tracks.length, matchedCount: matches.length, matches });
    } catch (error) {
        console.error('Error matching SoundCloud playlist:', error);
        return res.status(500).json({ message: 'Không thể tìm bài hát trong thư viện MUSI.' });
    }
};

exports.createPlaylist = async (req, res) => {
    try {
        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const youtubeUrl = typeof req.body?.youtubeUrl === 'string' ? req.body.youtubeUrl.trim() : '';
        const requestedSongIds = Array.isArray(req.body?.songIds) ? [...new Set(req.body.songIds)] : [];
        if (requestedSongIds.length > 150 || requestedSongIds.some(id => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))) {
            return res.status(400).json({ message: 'Danh sách bài hát không hợp lệ.' });
        }
        if (title && !isStringWithin(title, { min: 1, max: 100, trim: true })) {
            return res.status(400).json({ message: 'Tên playlist không được vượt quá 100 ký tự.' });
        }
        if (youtubeUrl && requestedSongIds.length) return res.status(400).json({ message: 'Mỗi playlist chỉ có thể nhập từ một nguồn.' });
        if (youtubeUrl && req.body?.soundCloudUrl) return res.status(400).json({ message: 'Mỗi playlist chỉ có thể nhập từ một nguồn.' });
        if (!title && !youtubeUrl) return res.status(400).json({ message: 'Nhập tên playlist hoặc link playlist YouTube.' });

        if (youtubeUrl) {
            const metadata = await getYoutubePlaylist(youtubeUrl);
            if (!metadata.tracks.length) return res.status(422).json({ message: 'Playlist này không có video công khai nào có thể phát.' });
            const result = await createYouTubePlaylist(req.user.id, metadata, { title, avatar: req.body?.avatar });
            await cache.del(libraryKey(req.user.id));
            return res.status(result.created ? 201 : 200).json({
                success: true,
                alreadyImported: !result.created,
                message: result.created ? 'Đã tạo playlist và lưu các bài hát từ YouTube.' : 'Playlist YouTube này đã có trong thư viện.',
                playlist: result.playlist,
                truncated: metadata.truncated
            });
        }

        if (requestedSongIds.length) {
            const transaction = await sequelize.transaction();
            try {
                const songs = await Song.findAll({
                    where: {
                        id: { [Op.in]: requestedSongIds },
                        [Op.or]: [{ is_public: true }, { is_public: null }, { uploader_id: req.user.id }]
                    },
                    attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id'],
                    transaction
                });
                if (songs.length !== requestedSongIds.length) {
                    await transaction.rollback();
                    return res.status(422).json({ message: 'Một số bài hát không còn khả dụng trong thư viện.' });
                }

                const playlist = await Playlist.create({
                    title: title.slice(0, 100), user_id: req.user.id,
                    cover: req.body?.cover || null, avatar: req.body?.avatar || null
                }, { transaction });
                const songsById = new Map(songs.map(song => [song.id, song]));
                const orderedSongs = requestedSongIds.map(id => songsById.get(id));
                await playlist.addSongs(orderedSongs, { transaction });
                await transaction.commit();
                await cache.del(libraryKey(req.user.id));

                return res.status(201).json({
                    success: true,
                    message: 'Đã tạo playlist từ các bài hát có trong thư viện MUSI.',
                    playlist: {
                        id: playlist.id, title: playlist.title, avatar: playlist.avatar || null,
                        cover: playlist.cover || null, type: 'playlist', owner: 'Bạn',
                        trackCount: orderedSongs.length, songs: orderedSongs.map(formatSong)
                    }
                });
            } catch (error) {
                await transaction.rollback();
                throw error;
            }
        }

        const newPlaylist = await Playlist.create({
            title: title,
            user_id: req.user.id,
            cover: req.body.cover,
            avatar: req.body.avatar
        });

        // Xóa cache library của user sau khi tạo playlist mới
        await cache.del(libraryKey(req.user.id));

        res.status(201).json({ message: 'Đã tạo danh sách phát!', playlist: newPlaylist });

    } catch (error) {
        console.error('Error creating playlist:', error);
        res.status(500).json({ message: 'Lỗi server! createPlaylist' });
    }
};

exports.getLibraryItem = async (req, res) => {
    try {
        const userId = req.user.id;
        const cacheKey = libraryKey(userId);

        // ── 1. Kiểm tra cache ────────────────────────────────────────────────
        const cached = await cache.get(cacheKey);
        if (cached) {
            return res.status(200).json({ success: true, data: cached, fromCache: true });
        }

        // Đảm bảo luôn có playlist "Yêu thích" mặc định của user
        await Playlist.findOrCreate({
            where: { user_id: userId, title: 'Yêu thích' },
            defaults: {
                title: 'Yêu thích',
                user_id: userId,
                cover: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=300&auto=format&fit=crop',
                is_public: false,
                is_pinned: true,
                pinned_at: new Date()
            }
        });

        // ── 2. Chạy song song 2 query ────────────────────────────────────────
        let libraryEntries = [];
        try {
            await ensureLibraryTable();
            libraryEntries = await LibraryItem.findAll({ where: { user_id: userId } });
        } catch (libraryError) {
            console.error('LibraryItem table unavailable, continuing with owned items:', libraryError);
        }
        const hiddenIds = new Set(libraryEntries.filter(entry => entry.is_hidden).map(entry => `${entry.item_type}:${entry.item_id}`));
        const accessedPlaylistIds = libraryEntries.filter(entry => (!entry.is_hidden || entry.is_saved) && entry.item_type === 'playlist').map(entry => entry.item_id);
        const accessedAlbumIds = libraryEntries.filter(entry => !entry.is_hidden && entry.item_type === 'album').map(entry => entry.item_id);
        const collaboratorPlaylistIds = accessedPlaylistIds.length ? [...new Set((await PlaylistCollaborator.findAll({
            where: { playlist_id: { [Op.in]: accessedPlaylistIds }, user_id: userId, status: 'active' },
            attributes: ['playlist_id'],
            raw: true
        })).map(entry => entry.playlist_id))] : [];

        const [playlists, albums, accessedPlaylists, accessedAlbums] = await Promise.all([
            Playlist.findAll({
                where: { user_id: userId },
                include: [{ model: Song, as: 'songs', attributes: ['id'] }],
                order: [['createdAt', 'DESC']]
            }),
            Album.findAll({
                where: { user_id: userId },
                include: [{ model: Song, as: 'songs', attributes: ['id'] }],
                order: [['createdAt', 'DESC']]
            }),
            accessedPlaylistIds.length ? Playlist.findAll({
                where: {
                    id: { [Op.in]: accessedPlaylistIds },
                    [Op.or]: [
                        { is_public: true },
                        { is_public: null },
                        { user_id: userId },
                        ...(collaboratorPlaylistIds.length ? [{ id: { [Op.in]: collaboratorPlaylistIds } }] : [])
                    ]
                },
                include: [{ model: Song, as: 'songs', attributes: ['id'] }]
            }) : [],
            accessedAlbumIds.length ? Album.findAll({
                where: {
                    id: { [Op.in]: accessedAlbumIds },
                    [Op.or]: [{ is_public: true }, { is_public: null }, { user_id: userId }]
                },
                include: [{ model: Song, as: 'songs', attributes: ['id'] }]
            }) : []
        ]);

        const formattedPlaylists = playlists.filter(item => !hiddenIds.has(`playlist:${item.id}`)).map(item => ({
            id: item.id,
            shareCode: getShareCode(item.id),
            title: item.title,
            avatar: item.avatar || null,
            type: 'playlist',
            cover: item.cover || null,
            owner: 'Bạn',
            trackCount: (item.songs ? item.songs.length : 0) + (Array.isArray(item.external_tracks) ? item.external_tracks.length : 0),
            sourceProvider: item.source_provider || null,
            isPinned: !!item.is_pinned,
            isPublic: item.is_public !== false,
            pinnedAt: item.pinned_at,
            lastAccessed: libraryEntries.find(entry => entry.item_type === 'playlist' && entry.item_id === item.id)?.last_accessed,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
        }));

        const formattedAlbums = albums.filter(item => !hiddenIds.has(`album:${item.id}`)).map(item => ({
            id: item.id,
            shareCode: getShareCode(item.id),
            title: item.title,
            avatar: item.avatar || null,
            type: 'album',
            cover: item.cover || null,
            owner: 'Bạn',
            trackCount: item.songs ? item.songs.length : 0,
            isPinned: !!item.is_pinned,
            isPublic: item.is_public !== false,
            pinnedAt: item.pinned_at,
            lastAccessed: libraryEntries.find(entry => entry.item_type === 'album' && entry.item_id === item.id)?.last_accessed,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
        }));

        const formattedAccessed = [
            ...accessedPlaylists.map(item => ({
                id: item.id, shareCode: getShareCode(item.id), title: item.title, avatar: item.avatar || null,
                type: 'playlist', cover: item.cover || null, owner: 'Đã truy cập', trackCount: (item.songs?.length || 0) + (Array.isArray(item.external_tracks) ? item.external_tracks.length : 0),
                sourceProvider: item.source_provider || null,
                isPinned: false, isPublic: item.is_public !== false, isSaved: !!libraryEntries.find(entry => entry.item_type === 'playlist' && entry.item_id === item.id)?.is_saved, createdAt: item.createdAt, updatedAt: item.updatedAt,
                lastAccessed: libraryEntries.find(entry => entry.item_type === 'playlist' && entry.item_id === item.id)?.last_accessed
            })),
            ...accessedAlbums.map(item => ({
                id: item.id, shareCode: getShareCode(item.id), title: item.title, avatar: item.avatar || null,
                type: 'album', cover: item.cover || null, owner: 'Đã truy cập', trackCount: item.songs?.length || 0,
                isPinned: false, isPublic: item.is_public !== false, createdAt: item.createdAt, updatedAt: item.updatedAt,
                lastAccessed: libraryEntries.find(entry => entry.item_type === 'album' && entry.item_id === item.id)?.last_accessed
            }))
        ];

        const deduped = [...formattedPlaylists, ...formattedAlbums, ...formattedAccessed]
            .filter((item, index, list) => list.findIndex(other => other.id === item.id && other.type === item.type) === index);

        const combinedData = deduped.sort((a, b) => {
            if (a.isPinned && b.isPinned) {
                return new Date(b.pinnedAt || b.createdAt) - new Date(a.pinnedAt || a.createdAt);
            }
            if (a.isPinned) return -1;
            if (b.isPinned) return 1;
            if (a.lastAccessed || b.lastAccessed) return new Date(b.lastAccessed || 0) - new Date(a.lastAccessed || 0);
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        // ── 3. Lưu cache ─────────────────────────────────────────────────────
        await cache.set(cacheKey, combinedData, LIBRARY_TTL);

        return res.status(200).json({ success: true, data: combinedData });

    } catch (error) {
        console.error('Error fetching playlist details:', error);
        res.status(500).json({ message: 'Lỗi server! getLibraryItem' });
    }
};

// Ghim / Bỏ ghim LibraryItem (Playlist hoặc Album)
exports.togglePin = async (req, res) => {
    try {
        const { id } = req.params;
        const { type } = req.body; // 'album' | 'playlist'
        const userId = req.user.id;

        let item;
        if (type === 'album') {
            item = await Album.findOne({ where: { id, user_id: userId } });
        } else {
            item = await Playlist.findOne({ where: { id, user_id: userId } });
        }

        if (!item) {
            return res.status(404).json({ message: 'Không tìm thấy mục trong thư viện!' });
        }

        const newPinnedState = !item.is_pinned;
        item.is_pinned = newPinnedState;
        item.pinned_at = newPinnedState ? new Date() : null;
        await item.save();

        // Xóa cache library và cache chi tiết item đó
        await cache.del(libraryKey(userId), playlistDetailKey(id));

        return res.status(200).json({
            success: true,
            message: newPinnedState ? 'Đã ghim!' : 'Đã bỏ ghim!',
            data: {
                id: item.id,
                type: type || 'playlist',
                isPinned: item.is_pinned,
                pinnedAt: item.pinned_at
            }
        });
    } catch (error) {
        console.error('Error toggling pin:', error);
        res.status(500).json({ message: 'Lỗi server! togglePin' });
    }
};

// Lấy chi tiết Playlist và danh sách bài hát
exports.getPlaylistDetails = async (req, res) => {
    try {
        const { id } = req.params;
        const accessRecord = await Playlist.findByPk(id, { attributes: ['id', 'user_id', 'is_public'] });
        if (!accessRecord) return res.status(404).json({ message: 'Không tìm thấy danh sách phát!' });
        const isOwner = accessRecord.user_id === req.user.id;
        const isCollaborator = !isOwner && await PlaylistCollaborator.findOne({
            where: { playlist_id: id, user_id: req.user.id, status: 'active' }, attributes: ['id']
        });
        if (accessRecord.is_public === false && !isOwner && !isCollaborator) {
            return res.status(404).json({ message: 'Không tìm thấy danh sách phát!' });
        }

        const savedEntry = await LibraryItem.findOne({ where: { user_id: req.user.id, item_id: id, item_type: 'playlist', is_saved: true }, attributes: ['id'] });

        const cacheKey = playlistDetailKey(id);
        const cached = await cache.get(cacheKey);
        if (cached) return res.status(200).json({ success: true, data: { ...cached, isSaved: !!savedEntry }, fromCache: true });

        const songInclude = {
            model: Song,
            as: 'songs',
            include: [
                { model: Album, as: 'album', attributes: ['id', 'title'] }
            ]
        };
        if (accessRecord.is_public !== false) {
            songInclude.where = { [Op.or]: [{ is_public: true }, { is_public: null }] };
            songInclude.required = false;
        }

        const playlist = await Playlist.findByPk(id, {
            include: [
                songInclude,
                {
                    model: User,
                    as: 'owner',
                    attributes: ['id', 'username']
                }
            ]
        });

        if (!playlist) {
            return res.status(404).json({ message: 'Không tìm thấy danh sách phát!' });
        }

        const result = {
            id: playlist.id,
            shareCode: getShareCode(playlist.id),
            title: playlist.title,
            avatar: playlist.avatar || null,
            type: 'playlist',
            cover: playlist.cover || null,
            owner: playlist.owner ? playlist.owner.username : 'Bạn',
            sourceProvider: playlist.source_provider || null,
            sourcePlaylistId: playlist.source_playlist_id || null,
            isPinned: !!playlist.is_pinned,
            isPublic: playlist.is_public !== false,
            isSaved: !!savedEntry,
            pinnedAt: playlist.pinned_at,
            songs: [
                ...(playlist.songs || []).map((s) => ({
                id: s.id,
                title: s.title,
                artist: s.artist || 'Chưa rõ nghệ sĩ',
                album: s.album ? s.album.title : playlist.title,
                cover: s.cover || playlist.cover || null,
                audio_url: s.audio_url,
                total_views: s.total_views,
                ...(s.source_provider ? { provider: s.source_provider, videoId: s.source_video_id } : {})
                })),
                ...(Array.isArray(playlist.external_tracks) ? playlist.external_tracks : [])
            ],
            trackCount: (playlist.songs?.length || 0) + (Array.isArray(playlist.external_tracks) ? playlist.external_tracks.length : 0)
        };

        // ── 2. Lưu cache ─────────────────────────────────────────────────────
        await cache.set(cacheKey, result, DETAILS_TTL);

        return res.status(200).json({ success: true, data: result });
    } catch (error) {
        console.error('Error getting playlist details:', error);
        res.status(500).json({ message: 'Lỗi server! getPlaylistDetails' });
    }
};

exports.updatePlaylist = async (req, res) => {
    try {
        const { id } = req.params;
        const playlist = await Playlist.findOne({ where: { id, user_id: req.user.id } });
        if (!playlist) return res.status(404).json({ message: 'Không tìm thấy danh sách phát!' });

        const { title, avatar, cover, isPublic } = req.body || {};
        if (title !== undefined) {
            if (!isStringWithin(title, { min: 1, max: 100, trim: true })) return res.status(400).json({ message: 'Tên playlist cần có từ 1 đến 100 ký tự.' });
            playlist.title = title.trim();
        }
        if (avatar !== undefined) playlist.avatar = avatar || null;
        if (cover !== undefined) playlist.cover = cover || null;
        if (isPublic !== undefined) playlist.is_public = Boolean(isPublic);
        await playlist.save();
        await invalidatePlaylistCaches(playlist.id, playlist.user_id);
        return res.json({ success: true, data: { id: playlist.id, title: playlist.title, avatar: playlist.avatar, cover: playlist.cover, isPublic: playlist.is_public } });
    } catch (error) {
        console.error('Error updating playlist:', error);
        return res.status(500).json({ message: 'Lỗi server! updatePlaylist' });
    }
};

exports.deletePlaylist = async (req, res) => {
    try {
        const playlist = await Playlist.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        if (!playlist) return res.status(404).json({ message: 'Không tìm thấy danh sách phát!' });
        await invalidatePlaylistCaches(playlist.id, playlist.user_id);
        await playlist.setSongs([]);
        await playlist.destroy();
        return res.json({ success: true });
    } catch (error) {
        console.error('Error deleting playlist:', error);
        return res.status(500).json({ message: 'Lỗi server! deletePlaylist' });
    }
};

exports.addSongToPlaylist = async (req, res) => {
    try {
        const playlist = await Playlist.findByPk(req.params.id);
        const isOwner = playlist?.user_id === req.user.id;
        const isCollaborator = playlist && !isOwner && await PlaylistCollaborator.findOne({ where: { playlist_id: playlist.id, user_id: req.user.id, status: 'active' }, attributes: ['id'] });
        const song = await Song.findByPk(req.body.songId);
        if (!playlist || (!isOwner && !isCollaborator) || !song) return res.status(404).json({ message: 'Không tìm thấy playlist hoặc bài hát!' });
        const mayAddPrivateSong = isOwner && !playlist.is_public && song.uploader_id === req.user.id;
        if (!song.is_public && !mayAddPrivateSong) return res.status(404).json({ message: 'Không tìm thấy bài hát!' });
        await playlist.addSong(song);
        await invalidatePlaylistCaches(playlist.id, playlist.user_id, [req.user.id]);
        return res.json({ success: true });
    } catch (error) {
        console.error('Error adding song to playlist:', error);
        return res.status(500).json({ message: 'Lỗi server! addSongToPlaylist' });
    }
};

exports.getPlaylistCollaborators = async (req, res) => {
    try {
        const playlist = await Playlist.findOne({ where: { id: req.params.id, user_id: req.user.id }, attributes: ['id'] });
        if (!playlist) return res.status(404).json({ message: 'Không tìm thấy playlist!' });
        const entries = await PlaylistCollaborator.findAll({ where: { playlist_id: playlist.id }, include: [{ model: User, as: 'collaborator', attributes: ['id', 'username', 'avatar', 'email'] }], order: [['createdAt', 'ASC']] });
        res.json({ success: true, data: entries.map(entry => ({ id: entry.id, user: { id: entry.collaborator.id, username: entry.collaborator.username, avatar: entry.collaborator.avatar }, createdAt: entry.createdAt })) });
    } catch (error) {
        console.error('Get playlist collaborators error:', error);
        res.status(500).json({ message: 'Không thể tải cộng tác viên.' });
    }
};

exports.invitePlaylistCollaborator = async (req, res) => {
    try {
        const playlist = await Playlist.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        if (!playlist) return res.status(404).json({ message: 'Không tìm thấy playlist!' });
        const identifier = String(req.body?.identifier || '').trim();
        if (!identifier || identifier.length > 254) return res.status(400).json({ message: 'Nhập email hoặc tên người dùng hợp lệ.' });
        const user = await User.findOne({ where: { [Op.or]: [{ email: { [Op.iLike]: identifier } }, { username: { [Op.iLike]: identifier } }] }, attributes: ['id', 'username', 'avatar'] });
        if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
        if (user.id === req.user.id) return res.status(400).json({ message: 'Bạn là chủ sở hữu playlist.' });
        const [collaboration, created] = await PlaylistCollaborator.findOrCreate({
            where: { playlist_id: playlist.id, user_id: user.id },
            defaults: { playlist_id: playlist.id, user_id: user.id, invited_by: req.user.id, status: 'active' }
        });
        if (created) {
            try {
                await UserNotification.create({ user_id: user.id, metric_key: 'playlist.invite', category: 'social', severity: 'info', title: 'Bạn được mời cộng tác playlist', message: `Bạn đã được thêm vào playlist “${playlist.title}”.`, url: `/?playlist=${playlist.id}` });
            } catch (notificationError) {
                console.warn('Could not notify playlist collaborator:', notificationError.message);
            }
        }
        await invalidatePlaylistCaches(playlist.id, playlist.user_id, [user.id]);
        const collaborator = await User.findByPk(collaboration.user_id, { attributes: ['id', 'username', 'avatar'] });
        res.status(created ? 201 : 200).json({ success: true, data: { id: collaboration.id, user: collaborator } });
    } catch (error) {
        console.error('Invite playlist collaborator error:', error);
        res.status(500).json({ message: 'Không thể thêm cộng tác viên.' });
    }
};

exports.removePlaylistCollaborator = async (req, res) => {
    try {
        const playlist = await Playlist.findOne({ where: { id: req.params.id, user_id: req.user.id }, attributes: ['id'] });
        if (!playlist) return res.status(404).json({ message: 'Không tìm thấy playlist!' });
        await PlaylistCollaborator.destroy({ where: { playlist_id: playlist.id, user_id: req.params.userId } });
        await invalidatePlaylistCaches(playlist.id, playlist.user_id, [req.params.userId]);
        res.json({ success: true });
    } catch (error) {
        console.error('Remove playlist collaborator error:', error);
        res.status(500).json({ message: 'Không thể xóa cộng tác viên.' });
    }
};

exports.removeSongFromPlaylist = async (req, res) => {
    try {
        const playlist = await Playlist.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        const song = await Song.findByPk(req.params.songId);
        if (!playlist || !song) return res.status(404).json({ message: 'Không tìm thấy playlist hoặc bài hát!' });
        await playlist.removeSong(song);
        await invalidatePlaylistCaches(playlist.id, playlist.user_id, [req.user.id]);
        return res.json({ success: true });
    } catch (error) {
        console.error('Error removing song from playlist:', error);
        return res.status(500).json({ message: 'Lỗi server! removeSongFromPlaylist' });
    }
};
