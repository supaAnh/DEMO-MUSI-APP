const { Op } = require('sequelize');
const Song = require('../Song/song.model');
const Album = require('../Album/album.model');
const Playlist = require('../Playlist/playlist.model');
const User = require('../User/user.model');
const cache = require('../../config/redis');
const { getShareCode } = require('../utils/shareCode');
const DiscoverySettings = require('../Admin/discovery-settings.model');
const { isStringWithin } = require('../utils/inputValidation');

const SEARCH_TTL = 120;
const SEARCH_PREFIX = 'search:v5';

const normalizeText = (value = '') => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const levenshtein = (left, right) => {
    const matrix = Array.from({ length: left.length + 1 }, (_, row) => [row]);
    for (let column = 0; column <= right.length; column += 1) matrix[0][column] = column;
    for (let row = 1; row <= left.length; row += 1) {
        for (let column = 1; column <= right.length; column += 1) {
            matrix[row][column] = left[row - 1] === right[column - 1]
                ? matrix[row - 1][column - 1]
                : Math.min(matrix[row - 1][column] + 1, matrix[row][column - 1] + 1, matrix[row - 1][column - 1] + 1);
        }
    }
    return matrix[left.length][right.length];
};

const scoreText = (value, query) => {
    const normalizedValue = normalizeText(value);
    const normalizedQuery = normalizeText(query);
    if (!normalizedValue || !normalizedQuery) return -1;
    if (normalizedValue === normalizedQuery) return 1000;
    if (normalizedValue.includes(normalizedQuery)) return 900;

    const queryTokens = normalizedQuery.split(' ');
    const valueTokens = normalizedValue.split(' ');
    if (queryTokens.every(queryToken => valueTokens.some(valueToken => valueToken.startsWith(queryToken)))) return 800;

    const closestDistance = Math.min(...valueTokens.map(token => levenshtein(normalizedQuery, token)));
    const allowedDistance = Math.max(1, Math.floor(normalizedQuery.length * 0.3));
    return closestDistance <= allowedDistance ? 500 - closestDistance : -1;
};

const ranked = (items, query, getText, limit) => items
    .map(item => ({ item, score: scoreText(getText(item), query) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item }) => item);

exports.searchAll = async (req, res) => {
    try {
        const rawQuery = req.query.q ?? '';
        if (!isStringWithin(rawQuery, { max: 100, trim: true })) {
            return res.status(400).json({ success: false, message: 'Từ khóa tìm kiếm phải là văn bản và không vượt quá 100 ký tự.' });
        }
        const trimmed = rawQuery.trim();
        if (!trimmed) {
            return res.status(200).json({ success: true, data: { songs: [], albums: [], playlists: [], artists: [], users: [] } });
        }

        const usernameSearch = trimmed.startsWith('@');
        const userQuery = usernameSearch ? trimmed.slice(1).trim() : trimmed;
        const normalizedQuery = normalizeText(trimmed);
        const normalizedUserQuery = normalizeText(userQuery);
        const cacheKey = `${SEARCH_PREFIX}:${usernameSearch ? 'username' : 'display-name'}:${normalizedQuery}`;
        const cached = await cache.get(cacheKey);
        if (cached) return res.status(200).json({ success: true, data: cached, fromCache: true });

        const [songRows, albumRows, playlistRows, userRows] = await Promise.all([
            Song.findAll({ where: { is_public: true }, attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id'], raw: true }),
            Album.findAll({ where: { [Op.or]: [{ is_public: true }, { is_public: null }] }, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }], attributes: ['id', 'title', 'cover', 'createdAt'] }),
            Playlist.findAll({ where: { [Op.or]: [{ is_public: true }, { is_public: null }] }, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }], attributes: ['id', 'title', 'cover', 'createdAt'] }),
            normalizedUserQuery.length >= 2
                ? User.findAll({ attributes: ['id', 'username', 'display_name', 'avatar'], raw: true })
                : []
        ]);

        const songs = ranked(songRows, normalizedQuery, song => `${song.title} ${song.artist || ''}`, 8)
            .map(song => ({ ...song, provider: song.source_provider || null, videoId: song.source_video_id || null }));
        const albums = ranked(albumRows, normalizedQuery, album => `${album.title} ${getShareCode(album.id)}`, 6)
            .map(album => ({ ...album.toJSON(), shareCode: getShareCode(album.id) }));
        const playlists = ranked(playlistRows, normalizedQuery, playlist => `${playlist.title} ${getShareCode(playlist.id)}`, 6)
            .map(playlist => ({ ...playlist.toJSON(), shareCode: getShareCode(playlist.id) }));
        const artists = [...new Set(ranked(songRows, normalizedQuery, song => song.artist || '', songRows.length).map(song => song.artist).filter(Boolean))].slice(0, 5);
        const users = normalizedUserQuery.length >= 2
            ? ranked(
                userRows.filter(user => usernameSearch ? user.username : user.username || user.display_name),
                normalizedUserQuery,
                user => usernameSearch ? user.username : `${user.display_name || ''} ${user.username || ''}`,
                8
            ).map(user => ({ id: user.id, username: user.username || '', displayName: user.display_name || '', avatar: user.avatar || null }))
            : [];
        const result = { songs, albums, playlists, artists, users };

        await cache.set(cacheKey, result, SEARCH_TTL);
        return res.status(200).json({ success: true, data: result });
    } catch (error) {
        console.error('Error during searchAll:', error);
        return res.status(500).json({ message: 'Lỗi server! searchAll' });
    }
};

exports.getExploreContent = async (req, res) => {
    try {
        const [settings] = await DiscoverySettings.findOrCreate({ where: { id: 1 }, defaults: { id: 1 } });
        const itemLimit = 10;
        const FeaturedModel = settings.featured_type === 'album' ? Album : Playlist;
        const featuredQuery = settings.featured_id && settings.featured_type
            ? FeaturedModel.findOne({ where: { id: settings.featured_id, [Op.or]: [{ is_public: true }, { is_public: null }] }, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }] })
            : Promise.resolve(null);
        const [songs, newSongs, albums, playlists, featuredRecord] = await Promise.all([
            settings.show_popular_songs ? Song.findAll({ where: { is_public: true }, attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id'], order: [['total_views', 'DESC']], limit: itemLimit, raw: true }) : [],
            settings.show_popular_songs ? Song.findAll({ where: { is_public: true }, attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id', 'createdAt'], order: [['createdAt', 'DESC']], limit: itemLimit, raw: true }) : [],
            settings.show_libraries ? Album.findAll({ where: { [Op.or]: [{ is_public: true }, { is_public: null }] }, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }], attributes: ['id', 'title', 'avatar', 'cover', 'createdAt'], order: [['createdAt', 'DESC']], limit: itemLimit }) : [],
            settings.show_libraries ? Playlist.findAll({ where: { [Op.or]: [{ is_public: true }, { is_public: null }] }, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }], attributes: ['id', 'title', 'avatar', 'cover', 'createdAt'], order: [['createdAt', 'DESC']], limit: itemLimit }) : [],
            featuredQuery
        ]);
        const featuredItem = featuredRecord
            ? { ...featuredRecord.toJSON(), type: settings.featured_type }
            : null;
        const formatSong = song => ({ ...song, provider: song.source_provider || null, videoId: song.source_video_id || null });
        return res.json({ success: true, data: { songs: songs.map(formatSong), newSongs: newSongs.map(formatSong), albums, playlists, featuredItem, settings: { showLibraries: settings.show_libraries, showPopularSongs: settings.show_popular_songs, itemLimit } } });
    } catch (error) {
        console.error('Error loading explore content:', error);
        return res.status(500).json({ message: 'Lỗi server! getExploreContent' });
    }
};

exports.getExploreItems = async (req, res) => {
    try {
        const type = ['trending', 'releases'].includes(req.query.type) ? req.query.type : null;
        if (!type) return res.status(400).json({ success: false, message: 'Loại nội dung không hợp lệ.' });
        const offset = Math.max(0, Math.min(10000, Number.parseInt(req.query.offset, 10) || 0));
        const limit = Math.max(1, Math.min(10, Number.parseInt(req.query.limit, 10) || 10));
        const order = type === 'trending' ? [['total_views', 'DESC'], ['id', 'ASC']] : [['createdAt', 'DESC'], ['id', 'ASC']];
        const where = { is_public: true };
        const [rows, total] = await Promise.all([
            Song.findAll({ where, attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id', 'createdAt'], order, offset, limit }),
            Song.count({ where }),
        ]);
        const items = rows.map(song => ({ ...song.toJSON(), provider: song.source_provider || null, videoId: song.source_video_id || null }));
        return res.json({ success: true, data: { items, hasMore: offset + items.length < total, total } });
    } catch (error) {
        console.error('Error loading explore items:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải thêm nội dung khám phá.' });
    }
};

exports.getExploreLibraries = async (req, res) => {
    try {
        const [settings] = await DiscoverySettings.findOrCreate({ where: { id: 1 }, defaults: { id: 1 } });
        if (!settings.show_libraries) {
            return res.json({ success: true, data: { items: [], hasMore: false, total: 0 } });
        }

        const offset = Math.max(0, Math.min(10000, Number.parseInt(req.query.offset, 10) || 0));
        const limit = Math.max(1, Math.min(10, Number.parseInt(req.query.limit, 10) || 10));
        const requestedType = ['album', 'playlist'].includes(req.query.type) ? req.query.type : 'all';
        const publicWhere = { [Op.or]: [{ is_public: true }, { is_public: null }] };
        const attributes = ['id', 'title', 'avatar', 'cover', 'createdAt'];
        const order = [['createdAt', 'DESC']];

        if (requestedType === 'album' || requestedType === 'playlist') {
            const Model = requestedType === 'album' ? Album : Playlist;
            const [records, total] = await Promise.all([
                Model.findAll({ where: publicWhere, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }], attributes, order, offset, limit }),
                Model.count({ where: publicWhere }),
            ]);
            const items = records.map(record => ({ ...record.toJSON(), type: requestedType }));
            return res.json({ success: true, data: { items, hasMore: offset + items.length < total, total } });
        }

        const [albums, playlists, albumCount, playlistCount] = await Promise.all([
            Album.findAll({ where: publicWhere, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }], attributes, order, limit: offset + limit }),
            Playlist.findAll({ where: publicWhere, include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'avatar'] }], attributes, order, limit: offset + limit }),
            Album.count({ where: publicWhere }),
            Playlist.count({ where: publicWhere }),
        ]);
        const merged = [
            ...albums.map(record => ({ ...record.toJSON(), type: 'album' })),
            ...playlists.map(record => ({ ...record.toJSON(), type: 'playlist' })),
        ].sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0));
        const items = merged.slice(offset, offset + limit);
        const total = albumCount + playlistCount;
        return res.json({ success: true, data: { items, hasMore: offset + items.length < total, total } });
    } catch (error) {
        console.error('Error loading more explore libraries:', error);
        return res.status(500).json({ message: 'Lỗi server! getExploreLibraries' });
    }
};
