const Album = require('./album.model');
const Song = require('../Song/song.model');
const User = require('../User/user.model');
const cache = require('../../config/redis');
const { getShareCode } = require('../utils/shareCode');
const { isStringWithin } = require('../utils/inputValidation');

const ALBUMS_TTL = 60;           // 60 giây cho list album
const DETAIL_TTL = 300;          // 5 phút cho chi tiết album
const myAlbumsKey = (userId) => `my_albums:${userId}`;
const albumDetailKey = (id) => `album_detail:v2:${id}`;
const legacyAlbumDetailKey = (id) => `album_detail:${id}`;

// Lấy danh sách album của user đang đăng nhập
exports.getMyAlbums = async (req, res) => {
    try {
        const userId = req.user.id;
        const cacheKey = myAlbumsKey(userId);

        const cached = await cache.get(cacheKey);
        if (cached) {
            return res.status(200).json({ success: true, data: cached, fromCache: true });
        }

        const albums = await Album.findAll({
            where: { user_id: userId },
            attributes: ['id', 'title', 'avatar', 'cover', 'is_public', 'createdAt'],
            order: [['createdAt', 'DESC']],
            raw: true
        });

        const formattedAlbums = albums.map(album => ({
            ...album,
            isPublic: album.is_public !== false
        }));

        await cache.set(cacheKey, formattedAlbums, ALBUMS_TTL);

        return res.status(200).json({ success: true, data: formattedAlbums });
    } catch (error) {
        console.error('Error fetching albums:', error);
        res.status(500).json({ message: 'Lỗi server! getMyAlbums' });
    }
};

// Tạo album mới
exports.createAlbum = async (req, res) => {
    try {
        const { title, cover } = req.body || {};
        const userId = req.user.id;

        if (!isStringWithin(title, { min: 1, max: 200, trim: true })) {
            return res.status(400).json({ message: 'Tên album cần có từ 1 đến 200 ký tự.' });
        }

        const trimmedTitle = title.trim();

        const existingAlbum = await Album.findOne({
            where: { title: trimmedTitle, user_id: userId }
        });

        if (existingAlbum) {
            if (cover && !existingAlbum.cover) {
                existingAlbum.cover = cover;
                await existingAlbum.save();
            }
            // Xóa cache khi cập nhật album
            await cache.del(myAlbumsKey(userId), albumDetailKey(existingAlbum.id));
            return res.status(200).json({
                success: true,
                message: 'Album đã tồn tại!',
                data: existingAlbum
            });
        }

        const newAlbum = await Album.create({
            title: trimmedTitle,
            user_id: userId,
            cover: cover || null
        });

        // Xóa cache list album sau khi tạo mới
        await cache.del(myAlbumsKey(userId));

        return res.status(201).json({
            success: true,
            message: 'Tạo album thành công!',
            data: newAlbum
        });
    } catch (error) {
        console.error('Error creating album:', error);
        res.status(500).json({ message: 'Lỗi server! createAlbum' });
    }
};

// Lấy chi tiết album và danh sách bài hát trong album
exports.getAlbumDetails = async (req, res) => {
    try {
        const { id } = req.params;
        const accessAlbum = await Album.findByPk(id, { attributes: ['id', 'user_id', 'is_public'] });
        if (!accessAlbum || (accessAlbum.is_public === false && accessAlbum.user_id !== req.user.id)) {
            return res.status(404).json({ message: 'Không tìm thấy album!' });
        }

        const cacheKey = albumDetailKey(id);
        await cache.del(legacyAlbumDetailKey(id));

        // ── Cache hit ──────────────────────────────────────────────────────────
        const cached = await cache.get(cacheKey);
        if (cached) {
            return res.status(200).json({ success: true, data: cached, fromCache: true });
        }

        const songInclude = {
            model: Song,
            as: 'songs',
            attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id']
        };
        if (accessAlbum.is_public !== false) {
            songInclude.where = { is_public: true };
            songInclude.required = false;
        }

        const album = await Album.findByPk(id, {
            include: [
                songInclude,
                {
                    model: User,
                    as: 'owner',
                    attributes: ['id', 'username']
                }
            ]
        });

        if (!album) {
            return res.status(404).json({ message: 'Không tìm thấy album!' });
        }

        const result = {
            id: album.id,
            shareCode: getShareCode(album.id),
            title: album.title,
            avatar: album.avatar || null,
            type: 'album',
            cover: album.cover || null,
            owner: album.owner ? album.owner.username : 'Bạn',
            trackCount: album.songs ? album.songs.length : 0,
            isPinned: !!album.is_pinned,
            isPublic: album.is_public !== false,
            pinnedAt: album.pinned_at,
            songs: (album.songs || []).map((s) => ({
                id: s.id,
                title: s.title,
                artist: s.artist || 'Chưa rõ nghệ sĩ',
                album: album.title,
                cover: s.cover || album.cover || null,
                audio_url: s.audio_url,
                total_views: s.total_views,
                provider: s.source_provider || null,
                videoId: s.source_video_id || null
            }))
        };

        await cache.set(cacheKey, result, DETAIL_TTL);

        return res.status(200).json({ success: true, data: result });
    } catch (error) {
        console.error('Error getting album details:', error);
        res.status(500).json({ message: 'Lỗi server! getAlbumDetails' });
    }
};

exports.updateAlbum = async (req, res) => {
    try {
        const album = await Album.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        if (!album) return res.status(404).json({ message: 'Không tìm thấy album!' });
        const { title, avatar, cover, isPublic } = req.body;
        if (typeof title === 'string' && title.trim()) album.title = title.trim();
        if (avatar !== undefined) album.avatar = avatar || null;
        if (cover !== undefined) album.cover = cover || null;
        if (isPublic !== undefined) album.is_public = Boolean(isPublic);
        await album.save();
        await cache.del(myAlbumsKey(req.user.id), albumDetailKey(album.id), `library:${req.user.id}`);
        return res.json({ success: true, data: { id: album.id, title: album.title, avatar: album.avatar, cover: album.cover, isPublic: album.is_public } });
    } catch (error) {
        console.error('Error updating album:', error);
        return res.status(500).json({ message: 'Lỗi server! updateAlbum' });
    }
};

exports.deleteAlbum = async (req, res) => {
    try {
        const album = await Album.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        if (!album) return res.status(404).json({ message: 'Không tìm thấy album!' });
        await Song.update({ album_id: null }, { where: { album_id: album.id } });
        await album.destroy();
        await cache.del(myAlbumsKey(req.user.id), albumDetailKey(req.params.id), `library:${req.user.id}`);
        return res.json({ success: true });
    } catch (error) {
        console.error('Error deleting album:', error);
        return res.status(500).json({ message: 'Lỗi server! deleteAlbum' });
    }
};
