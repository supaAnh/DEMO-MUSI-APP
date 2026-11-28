const { Op } = require('sequelize');
const Song = require('../Song/song.model');
const Album = require('../Album/album.model');
const ArtistFollow = require('./artist-follow.model');
const { normalizeArtistName, getArtistKey } = require('./artist-utils');

exports.migrateArtistFollowKeys = async () => {
    const rows = await ArtistFollow.findAll({ order: [['createdAt', 'ASC']] });
    const seen = new Set();
    const transaction = await ArtistFollow.sequelize.transaction();
    try {
        for (const row of rows) {
            const artist_key = getArtistKey(row.artist_name || row.artist_key);
            const uniqueKey = `${row.user_id}:${artist_key}`;
            if (seen.has(uniqueKey)) {
                await row.destroy({ transaction });
                continue;
            }
            seen.add(uniqueKey);
            if (artist_key !== row.artist_key) await row.update({ artist_key }, { transaction });
        }
        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        throw error;
    }
};

exports.getArtist = async (req, res) => {
    try {
        const name = normalizeArtistName(req.params.name);
        if (!name) return res.status(400).json({ success: false, message: 'Tên nghệ sĩ không hợp lệ.' });
        const songs = await Song.findAll({
            where: { artist: { [Op.iLike]: name }, is_public: true },
            attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id', 'createdAt', 'album_id'],
            include: [{
                model: Album,
                as: 'album',
                attributes: ['id', 'title', 'cover'],
                where: { is_public: true },
                required: false
            }],
            order: [['total_views', 'DESC']], limit: 100
        });
        const [totalViews, followers, followed] = await Promise.all([
            Song.sum('total_views', { where: { artist: { [Op.iLike]: name }, is_public: true } }),
            ArtistFollow.count({ where: { artist_key: getArtistKey(name) } }),
            ArtistFollow.findOne({ where: { user_id: req.user.id, artist_key: getArtistKey(name) }, attributes: ['id'] })
        ]);
        const albums = [...new Map(songs.filter(song => song.album).map(song => [song.album.id, song.album])).values()];
        res.json({ success: true, data: {
            name, songs: songs.map(song => ({ ...song.toJSON(), coverImg: song.cover, provider: song.source_provider || null, videoId: song.source_video_id || null })), albums,
            totalViews: Number(totalViews || 0), followers, isFollowing: Boolean(followed)
        } });
    } catch (error) {
        console.error('Get artist profile error:', error);
        res.status(500).json({ success: false, message: 'Không thể tải trang nghệ sĩ.' });
    }
};

exports.getFollowing = async (req, res) => {
    try {
        const follows = await ArtistFollow.findAll({ where: { user_id: req.user.id }, order: [['createdAt', 'DESC']] });
        res.json({ success: true, data: follows.map(({ artist_key, artist_name, createdAt }) => ({ artistKey: artist_key, name: artist_name, followedAt: createdAt })) });
    } catch (error) {
        console.error('Get followed artists error:', error);
        res.status(500).json({ success: false, message: 'Không thể tải nghệ sĩ đang theo dõi.' });
    }
};

exports.followArtist = async (req, res) => {
    try {
        const name = normalizeArtistName(req.params.name);
        const key = getArtistKey(name);
        if (!key) return res.status(400).json({ success: false, message: 'Tên nghệ sĩ không hợp lệ.' });
        const exists = await Song.findOne({ where: { artist: { [Op.iLike]: name }, is_public: true }, attributes: ['id'] });
        if (!exists) return res.status(404).json({ success: false, message: 'Không tìm thấy nghệ sĩ.' });
        await ArtistFollow.findOrCreate({ where: { user_id: req.user.id, artist_key: key }, defaults: { user_id: req.user.id, artist_key: key, artist_name: name } });
        res.json({ success: true, data: { name, isFollowing: true } });
    } catch (error) {
        console.error('Follow artist error:', error);
        res.status(500).json({ success: false, message: 'Không thể theo dõi nghệ sĩ.' });
    }
};

exports.unfollowArtist = async (req, res) => {
    try {
        await ArtistFollow.destroy({ where: { user_id: req.user.id, artist_key: getArtistKey(req.params.name) } });
        res.json({ success: true, data: { isFollowing: false } });
    } catch (error) {
        console.error('Unfollow artist error:', error);
        res.status(500).json({ success: false, message: 'Không thể bỏ theo dõi nghệ sĩ.' });
    }
};
