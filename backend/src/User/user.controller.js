const { Sequelize } = require('sequelize');
const User = require('./user.model');
const UserFollow = require('./user-follow.model');
const Song = require('../Song/song.model');
const Playlist = require('../Playlist/playlist.model');
const cache = require('../../config/redis');
const { isStringWithin, isValidUsername, isUuid } = require('../utils/inputValidation');
const {
    verifyDirectUploadAsset,
    canUseAnimatedBanner,
    maxProfileImageSize,
    maxProfileAnimatedBannerSize
} = require('../Cloudinary/Cloudinary.controller');

// Bật / Tắt yêu thích bài hát và cập nhật trực tiếp vào playlist "Yêu thích"
exports.toggleLikeSong = async (req, res) => {
    try {
        const userId = req.user.id;
        const { songId } = req.body;

        if (!songId) {
            return res.status(400).json({ error: 'Thiếu songId!' });
        }

        const song = await Song.findByPk(songId);
        if (!song) {
            return res.status(404).json({ error: 'Bài hát không tồn tại!' });
        }

        // 1. Luôn đảm bảo playlist "Yêu thích" tồn tại
        const [favoritePlaylist] = await Playlist.findOrCreate({
            where: {
                user_id: userId,
                title: 'Yêu thích'
            },
            defaults: {
                title: 'Yêu thích',
                user_id: userId,
                cover: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=300&auto=format&fit=crop',
                is_public: false,
                is_pinned: true,
                pinned_at: new Date()
            }
        });

        // 2. Kiểm tra xem bài hát đã có trong playlist "Yêu thích" chưa
        const hasSong = await favoritePlaylist.hasSong(song);

        let isLiked = false;
        if (hasSong) {
            await favoritePlaylist.removeSong(song);
            if (song.total_likes > 0) {
                await song.decrement('total_likes');
            }
            isLiked = false;
        } else {
            await favoritePlaylist.addSong(song);
            await song.increment('total_likes');
            isLiked = true;
        }

        // 3. Xóa cache liên quan nếu có dùng Redis
        if (cache && cache.del) {
            await cache.del(`library:${userId}`, `playlist_detail:v2:${favoritePlaylist.id}`, `playlist_detail:${favoritePlaylist.id}`);
        }

        return res.status(200).json({
            success: true,
            isLiked,
            message: isLiked ? 'Đã thêm vào danh sách Yêu thích!' : 'Đã xóa khỏi danh sách Yêu thích!',
            songId
        });

    } catch (error) {
        console.error(`------ERROR toggleLikeSong: ${error}`);
        res.status(500).json({ error: 'Lỗi máy chủ khi cập nhật bài hát yêu thích' });
    }
};

// Lấy danh sách ID các bài hát đã yêu thích của user
exports.getLikedSongs = async (req, res) => {
    try {
        const userId = req.user.id;

        const favoritePlaylist = await Playlist.findOne({
            where: {
                user_id: userId,
                title: 'Yêu thích'
            },
            include: [{
                model: Song,
                as: 'songs',
                attributes: ['id']
            }]
        });

        const likedSongIds = (favoritePlaylist && favoritePlaylist.songs) 
            ? favoritePlaylist.songs.map(s => s.id) 
            : [];

        return res.status(200).json({
            success: true,
            likedSongIds
        });
    } catch (error) {
        console.error(`------ERROR getLikedSongs: ${error}`);
        res.status(500).json({ error: 'Lỗi máy chủ khi lấy danh sách yêu thích' });
    }
};

exports.getProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const user = await User.findByPk(userId, {
            attributes: { exclude: ['password'] }
        });

        if(!user) {
            return res.status(404).json({ error: 'Khong the tim thay user' });
        }

        const followCounts = await getFollowSummary(userId, userId);
        res.status(200).json({ ...user.toJSON(), ...followCounts });
    } catch (error) {
        console.error(`------ERRROR getProfile: ${error}`);
        res.status(500).json({error: 'Loi Server'});
    }
};

const getFollowSummary = async (viewerId, targetId) => {
    const [followerCount, followingCount, relationship] = await Promise.all([
        UserFollow.count({ where: { followed_id: targetId } }),
        UserFollow.count({ where: { follower_id: targetId } }),
        viewerId === targetId ? Promise.resolve(null) : UserFollow.findOne({ where: { follower_id: viewerId, followed_id: targetId }, attributes: ['id'] })
    ]);
    return { followerCount, followingCount, isFollowing: Boolean(relationship) };
};

exports.getPublicProfile = async (req, res) => {
    try {
        const userId = String(req.params.userId || '').toLowerCase();
        if (!isUuid(userId)) return res.status(400).json({ error: 'Mã người dùng không hợp lệ.' });

        const user = await User.findByPk(userId, {
            attributes: ['id', 'username', 'display_name', 'bio', 'avatar', 'banner_url', 'banner_crop_x', 'banner_crop_y', 'banner_crop_zoom', 'createdAt']
        });
        if (!user) return res.status(404).json({ error: 'Không tìm thấy hồ sơ người dùng.' });

        const [follows, publicPlaylists] = await Promise.all([
            getFollowSummary(req.user.id, user.id),
            Playlist.findAll({
                where: { user_id: user.id, is_public: true },
                attributes: ['id', 'title', 'cover', 'avatar', 'createdAt', 'updatedAt'],
                include: [{
                    model: Song,
                    as: 'songs',
                    attributes: ['artist', 'cover'],
                    where: { is_public: true },
                    required: false
                }],
                order: [['updatedAt', 'DESC']]
            })
        ]);

        const suggestedArtists = new Map();
        const playlists = publicPlaylists.map(playlist => {
            const songs = playlist.songs || [];
            songs.forEach(song => {
                const name = String(song.artist || '').trim();
                const key = name.toLocaleLowerCase();
                if (!key || key === 'unknown artist' || key === 'chưa rõ nghệ sĩ' || suggestedArtists.has(key)) return;
                suggestedArtists.set(key, { name, avatar: song.cover || '' });
            });

            return {
                id: playlist.id,
                title: playlist.title,
                cover: playlist.cover,
                avatar: playlist.avatar,
                type: 'playlist',
                owner: user.display_name || user.username,
                isOwner: false,
                isPublic: true,
                trackCount: songs.length,
                updatedAt: playlist.updatedAt
            };
        });

        return res.json({ success: true, data: {
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            bio: user.bio,
            avatar: user.avatar,
            bannerUrl: user.banner_url,
            bannerCrop: { x: user.banner_crop_x, y: user.banner_crop_y, zoom: user.banner_crop_zoom },
            createdAt: user.createdAt,
            publicPlaylists: playlists,
            suggestedArtists: [...suggestedArtists.values()].slice(0, 8),
            ...follows,
            isSelf: req.user.id === user.id
        } });
    } catch (error) {
        console.error('Get public user profile error:', error);
        return res.status(500).json({ error: 'Không thể tải hồ sơ người dùng.' });
    }
};

const updateUserFollow = async (req, res, shouldFollow) => {
    const followerId = String(req.user.id || '').toLowerCase();
    const followedId = String(req.params.userId || '').toLowerCase();
    if (!isUuid(followedId)) return res.status(400).json({ error: 'Mã người dùng không hợp lệ.' });
    if (followerId === followedId) return res.status(400).json({ error: 'Bạn không thể theo dõi chính mình.' });

    try {
        const target = await User.findByPk(followedId, { attributes: ['id'] });
        if (!target) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

        if (shouldFollow) {
            await UserFollow.findOrCreate({ where: { follower_id: followerId, followed_id: followedId } });
        } else {
            await UserFollow.destroy({ where: { follower_id: followerId, followed_id: followedId } });
        }

        const summary = await getFollowSummary(followerId, followedId);
        return res.json({ success: true, data: summary });
    } catch (error) {
        console.error(`${shouldFollow ? 'Follow' : 'Unfollow'} user error:`, error);
        return res.status(500).json({ error: 'Không thể cập nhật trạng thái theo dõi.' });
    }
};

exports.followUser = (req, res) => updateUserFollow(req, res, true);
exports.unfollowUser = (req, res) => updateUserFollow(req, res, false);

exports.checkUsernameAvailability = async (req, res) => {
    const username = typeof req.query.username === 'string' ? req.query.username.trim() : '';
    if (!isValidUsername(username)) return res.status(400).json({ error: 'Username không hợp lệ.' });
    try {
        const existing = await User.findOne({
            where: { username: { [Sequelize.Op.iLike]: username }, id: { [Sequelize.Op.ne]: req.user.id } },
            attributes: ['id']
        });
        return res.json({ available: !existing });
    } catch (error) {
        console.error('Check username availability error:', error);
        return res.status(500).json({ error: 'Không thể kiểm tra username.' });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const user = await User.findByPk(req.user.id);
        if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });

        const updates = {};
        const body = req.body || {};
        if (body.username !== undefined) {
            const username = typeof body.username === 'string' ? body.username.trim() : '';
            if (!isValidUsername(username)) {
                return res.status(400).json({ error: 'Username cần dài 2–50 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.' });
            }
            const existing = await User.findOne({
                where: { username: { [Sequelize.Op.iLike]: username }, id: { [Sequelize.Op.ne]: user.id } },
                attributes: ['id']
            });
            if (existing) return res.status(409).json({ error: 'Username này đã được sử dụng.' });
            updates.username = username;
        }
        if (body.displayName !== undefined) {
            const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
            if (!isStringWithin(displayName, { min: 1, max: 120 })) return res.status(400).json({ error: 'Tên hiển thị phải có từ 1 đến 120 ký tự.' });
            updates.display_name = displayName;
        }
        if (body.bio !== undefined) {
            if (!isStringWithin(body.bio, { max: 300 })) return res.status(400).json({ error: 'Tiểu sử không được vượt quá 300 ký tự.' });
            updates.bio = body.bio.trim();
        }
        if (body.bannerCrop !== undefined) {
            const { x, y, zoom } = body.bannerCrop || {};
            if (![x, y, zoom].every(Number.isFinite) || x < 0 || x > 100 || y < 0 || y > 100 || zoom < 1 || zoom > 3) {
                return res.status(400).json({ error: 'Thông số căn chỉnh banner không hợp lệ.' });
            }
            updates.banner_crop_x = x;
            updates.banner_crop_y = y;
            updates.banner_crop_zoom = zoom;
        }
        for (const field of ['avatar', 'banner']) {
            if (body[field] === undefined) continue;
            if (body[field] === null) {
                updates[field === 'banner' ? 'banner_url' : 'avatar'] = null;
                if (field === 'banner') {
                    updates.banner_crop_x = 50;
                    updates.banner_crop_y = 50;
                    updates.banner_crop_zoom = 1;
                }
                continue;
            }
            const isVideoBanner = field === 'banner' && String(body[field]?.format || '').toLowerCase() === 'mp4';
            const image = verifyDirectUploadAsset(body[field], { userId: req.user.id, assetType: isVideoBanner ? 'bannerVideo' : 'image' });
            if (image.format === 'gif' || image.format === 'mp4') {
                if (field !== 'banner') return res.status(415).json({ error: 'GIF và MP4 chỉ được dùng làm banner.' });
                if (!canUseAnimatedBanner(user.role)) return res.status(403).json({ error: 'Banner động chỉ dành cho hội viên và quản trị viên.' });
                if (image.bytes > maxProfileAnimatedBannerSize) return res.status(413).json({ error: 'Banner động không được vượt quá 100 MB.' });
            } else if (image.bytes > maxProfileImageSize) {
                return res.status(413).json({ error: 'Ảnh hồ sơ không được vượt quá 8 MB.' });
            }
            updates[field === 'banner' ? 'banner_url' : 'avatar'] = image.url;
            if (field === 'banner' && String(image.format).toLowerCase() !== 'gif' && String(image.format).toLowerCase() !== 'mp4') {
                updates.banner_crop_x = 50;
                updates.banner_crop_y = 50;
                updates.banner_crop_zoom = 1;
            }
        }
        if (!Object.keys(updates).length) return res.status(400).json({ error: 'Không có thông tin hồ sơ hợp lệ để cập nhật.' });

        await user.update(updates);
        return res.json({ success: true, data: {
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            bio: user.bio,
            avatar: user.avatar,
            bannerUrl: user.banner_url,
            bannerCrop: {
                x: user.banner_crop_x,
                y: user.banner_crop_y,
                zoom: user.banner_crop_zoom
            }
        } });
    } catch (error) {
        console.error('Update user profile error:', error.message);
        if (error.name === 'SequelizeUniqueConstraintError') return res.status(409).json({ error: 'Username này đã được sử dụng.' });
        return res.status(400).json({ error: error.message || 'Không thể cập nhật hồ sơ.' });
    }
};

exports.getPreferences = async (req, res) => {
    try {
        const user = await User.findByPk(req.user.id, { attributes: ['id', 'theme_mode', 'language'] });
        if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
        return res.json({
            success: true,
            data: { userId: user.id, themeMode: user.theme_mode, language: user.language }
        });
    } catch (error) {
        console.error('Get user preferences error:', error);
        return res.status(500).json({ error: 'Không thể tải tùy chọn tài khoản.' });
    }
};

exports.updatePreferences = async (req, res) => {
    try {
        const { themeMode, language } = req.body || {};
        const updates = {};
        if (themeMode !== undefined) {
            if (!['dark', 'light'].includes(themeMode)) return res.status(400).json({ error: 'Chế độ giao diện không hợp lệ.' });
            updates.theme_mode = themeMode;
        }
        if (language !== undefined) {
            if (!['vi', 'en'].includes(language)) return res.status(400).json({ error: 'Ngôn ngữ không hợp lệ.' });
            updates.language = language;
        }
        if (!Object.keys(updates).length) return res.status(400).json({ error: 'Không có tùy chọn hợp lệ để cập nhật.' });
        const user = await User.findByPk(req.user.id);
        if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
        await user.update(updates);
        return res.json({
            success: true,
            data: { userId: user.id, themeMode: user.theme_mode, language: user.language }
        });
    } catch (error) {
        console.error('Update user preferences error:', error);
        return res.status(500).json({ error: 'Không thể lưu tùy chọn tài khoản.' });
    }
};

exports.updateAvatar = async (req, res) => {
    try {
        const userId = req.user.id;

        if(!req.file) {
            return res.status(400).json({ error: 'Hay chon anh de tai len' });
        }

        const avatarUrl = req.file.path;

        await User.update(
            { avatar: avatarUrl },
            { where: { id: userId } }
        );

        res.status(200).json({
            message: 'Cap nhat anh dai dien thanh cong',
            avatar: avatarUrl
        });

    } catch (error) {
        console.error(`------ERRROR updateAvatar: ${error}`);
    }
};
