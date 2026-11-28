const { Op } = require('sequelize');
const { randomUUID } = require('crypto');
const { sequelize } = require('../../config/database');
const Song = require('./song.model');
const SongStats = require('./songStats.model');
const ListeningHistory = require('../Listening/listening-history.model');
const SongComment = require('../Moderation/song-comment.model');
const Playlist = require('../Playlist/playlist.model');
const Album = require('../Album/album.model');
const cache = require('../../config/redis');
const ArtistFollow = require('../Artist/artist-follow.model');
const { normalizeArtistName, getArtistKey } = require('../Artist/artist-utils');
const AdminNotification = require('../Admin/admin-notification.model');
const { recordUploadFailure } = require('../Admin/operations.controller');
const { cloudinary, maxUploadFileSize } = require('../../config/cloudinary');
const { verifyDirectUploadAsset } = require('../Cloudinary/Cloudinary.controller');
const { extractYoutubeVideoId, getYoutubeVideo } = require('../Playlist/youtube-playlist.service');
const { isStringWithin, isUuid } = require('../utils/inputValidation');
const { getRecommendationsForUser } = require('./song-recommendation.service');

const getSongPlaylistReferences = async (songId, transaction) => Playlist.findAll({
    attributes: ['id', 'user_id'],
    include: [{
        model: Song,
        as: 'songs',
        attributes: ['id'],
        through: { attributes: [] },
        where: { id: songId },
        required: true
    }],
    transaction
});

const invalidateSongContentCaches = async (song, playlistReferences = []) => {
    const keys = [
        `library:${song.uploader_id}`,
        `my_albums:${song.uploader_id}`,
        ...[song.album_id].filter(Boolean).flatMap(albumId => [
            `album_detail:v2:${albumId}`,
            `album_detail:${albumId}`
        ]),
        ...playlistReferences.flatMap(playlist => [
            `playlist_detail:v2:${playlist.id}`,
            `library:${playlist.user_id}`
        ])
    ];
    await cache.del(...new Set(keys));
    await cache.invalidateByPrefix('search');
};

const getOwnedCloudinaryAudioId = audioUrl => {
    if (!audioUrl || !cloudinary.config().cloud_name) return null;
    try {
        const url = new URL(audioUrl);
        if (url.hostname !== 'res.cloudinary.com') return null;
        const parts = url.pathname.split('/').filter(Boolean);
        if (parts[0] !== cloudinary.config().cloud_name || parts[1] !== 'video' || parts[2] !== 'upload') return null;
        const assetParts = parts.slice(3).filter(part => !/^v\d+$/.test(part));
        if (assetParts[0] !== 'audio' || assetParts.length < 2) return null;
        assetParts[assetParts.length - 1] = assetParts.at(-1).replace(/\.[^.]+$/, '');
        return assetParts.join('/');
    } catch {
        return null;
    }
};

const removeUploadedAssets = async (files = {}) => {
    const assets = Object.values(files).flat().filter(file => file?.filename && !file.skipCleanup);
    const results = await Promise.allSettled(assets.map(file => cloudinary.uploader.destroy(file.filename, {
        invalidate: true,
        resource_type: file.fieldname === 'audio' ? 'video' : 'image'
    })));
    results.filter(result => result.status === 'rejected').forEach(result => {
        console.warn('Could not remove rejected upload asset:', result.reason?.message || 'Cloudinary cleanup failed');
    });
};

exports.getTopHits = async (req, res) => {
    try {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const formattedDate = sevenDaysAgo.toISOString().split('T')[0];

        const stats = await SongStats.findAll({
            attributes: ['song_id', [sequelize.fn('SUM', sequelize.col('daily_views')), 'period_views']],
            where: { date: { [Op.gte]: formattedDate } },
            group: ['song_id'],
            order: [[sequelize.fn('SUM', sequelize.col('daily_views')), 'DESC']],
            limit: 50,
            raw: true
        });
        const rankedIds = stats.map(row => row.song_id);
        const songs = rankedIds.length ? await Song.findAll({
            where: { id: { [Op.in]: rankedIds }, is_public: true },
            attributes: ['id', 'title', 'artist', 'cover', 'audio_url', 'total_views', 'source_provider', 'source_video_id']
        }) : [];
        const songById = new Map(songs.map(song => [song.id, song.toJSON()]));
        const topHits = stats
            .map(row => songById.has(row.song_id) ? { ...songById.get(row.song_id), period_views: Number(row.period_views) } : null)
            .filter(Boolean)
            .slice(0, 10);
        res.status(200).json({ topHits });
    } catch (error) {
        console.error('Error fetching top hits:', error);
        res.status(500).json({ message: 'Lỗi server! getTopHits' });
    }
};

exports.getRecommendedSongs = async (req, res) => {
    try {
        const excludeIds = typeof req.query.excludeIds === 'string'
            ? [...new Set(req.query.excludeIds.split(',').filter(isUuid))].slice(0, 180)
            : [];
        const allowRepeat = req.query.allowRepeat === 'true';
        const songs = await getRecommendationsForUser(req.user.id, req.query.limit, { excludeIds, allowRepeat });
        return res.status(200).json({ success: true, data: songs });
    } catch (error) {
        console.error('Get personalized song recommendations error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải bài hát đề xuất.' });
    }
};

exports.importYouTubeSong = async (req, res) => {
    const userId = req.user.id;
    try {
        const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
        if (!rawUrl) return res.status(400).json({ message: 'Hãy nhập link video YouTube.' });

        // Parse/validate the ID before spending a YouTube API quota unit.
        const videoId = extractYoutubeVideoId(rawUrl);
        const existing = await Song.findOne({
            where: { uploader_id: userId, source_provider: 'youtube', source_video_id: videoId }
        });
        if (existing) {
            return res.status(200).json({ success: true, alreadyImported: true, song: existing });
        }

        const quota = await cache.consumeFixedWindow(`youtube:song-import:${userId}`, 20, 3600);
        if (!quota.allowed) {
            return res.status(429).json({ message: 'Bạn đã nhập quá nhiều video YouTube trong giờ này. Vui lòng thử lại sau.' });
        }

        const metadata = await getYoutubeVideo(`https://www.youtube.com/watch?v=${videoId}`);
        let song;
        try {
            song = await Song.create({
                title: metadata.title,
                artist: metadata.artist,
                uploader_id: userId,
                cover: metadata.cover,
                audio_url: null,
                source_provider: 'youtube',
                source_video_id: metadata.videoId,
                duration_seconds: metadata.durationSeconds,
                is_public: true
            });
        } catch (createError) {
            // A concurrent request may have inserted the same video after the lookup.
            if (createError.name === 'SequelizeUniqueConstraintError') {
                const duplicate = await Song.findOne({ where: { uploader_id: userId, source_provider: 'youtube', source_video_id: metadata.videoId } });
                if (duplicate) return res.status(200).json({ success: true, alreadyImported: true, song: duplicate });
            }
            throw createError;
        }

        try {
            await AdminNotification.create({
                user_id: userId,
                metric_key: 'content.upload.complete',
                category: 'content',
                severity: 'info',
                title: 'Đã thêm bài hát YouTube',
                message: `“${song.title}” đã được thêm vào thư viện của bạn.`
            });
        } catch (notificationError) {
            console.warn('Could not create YouTube import notification:', notificationError.message);
        }

        try {
            await cache.del(`library:${userId}`);
            await cache.invalidateByPrefix('search');
        } catch (cacheError) {
            console.warn('Could not invalidate caches after YouTube song import:', cacheError.message);
        }

        return res.status(201).json({ success: true, alreadyImported: false, song });
    } catch (error) {
        if (error.response) {
            const status = error.response.status === 404 ? 404 : error.response.status === 403 ? 503 : 502;
            const message = status === 404 ? 'Không tìm thấy video công khai hoặc video không thể truy cập.'
                : status === 503 ? 'YouTube API từ chối yêu cầu. Kiểm tra API key, quyền YouTube Data API v3 và quota.'
                    : 'YouTube đang tạm thời không thể trả dữ liệu.';
            return res.status(status).json({ message });
        }
        return res.status(error.status || 500).json({ code: error.code, message: error.message || 'Không thể thêm video YouTube.' });
    }
};

exports.getYouTubeCover = async (req, res) => {
    try {
        const song = await Song.findByPk(req.params.id, {
            attributes: ['id', 'cover', 'source_provider', 'source_video_id', 'is_public', 'uploader_id']
        });
        if (!song || (song.is_public === false && song.uploader_id !== req.user.id)) {
            return res.status(404).json({ message: 'Không tìm thấy bài hát.' });
        }
        if (song.source_provider !== 'youtube' || !song.source_video_id) {
            return res.status(400).json({ message: 'Bài hát không đến từ YouTube.' });
        }

        const cacheKey = `youtube:cover:verified:${song.source_video_id}`;
        let coverResult = await cache.get(cacheKey);
        if (!coverResult) {
            const metadata = await getYoutubeVideo(`https://www.youtube.com/watch?v=${song.source_video_id}`);
            coverResult = { cover: metadata.cover, verified: metadata.coverVerified };
            if (coverResult.cover && coverResult.verified) await cache.set(cacheKey, coverResult, 24 * 60 * 60);
        }
        const cover = coverResult.cover || song.cover;
        if (coverResult.verified && cover && cover !== song.cover && song.uploader_id === req.user.id) {
            try {
                await song.update({ cover });
            } catch (updateError) {
                console.warn('Could not save refreshed YouTube cover:', updateError.message);
            }
        }
        return res.json({ cover: cover || song.cover || null });
    } catch (error) {
        console.warn('Could not refresh YouTube cover:', error.message);
        return res.status(error.status || 502).json({ message: 'Không thể lấy ảnh YouTube chất lượng cao.' });
    }
};

exports.uploadSong = async (req, res) => {
    let uploadedFiles = {};
    try {
        uploadedFiles = Array.isArray(req.files)
            ? req.files.reduce((groups, file) => {
                (groups[file.fieldname] ||= []).push(file);
                return groups;
            }, {})
            : { ...(req.files || {}) };
        if (req.file) {
            (uploadedFiles[req.file.fieldname] ||= []).push(req.file);
        }
        const audioFiles = uploadedFiles.audio || [];

        if(audioFiles.length === 0) {
            await removeUploadedAssets(uploadedFiles);
            return res.status(400).json({
                message: 'Không tìm thấy file âm thanh! Vui lòng chọn lại file rồi thử lại.'
            });
        }

        const { title, artist, album_id, album_name } = req.body || {};
        const parsedDuration = Number(req.body.duration_seconds);
        const uploader_id = req.user.id;
        const audioUrl = audioFiles[0].path;
        const coverUrl = uploadedFiles.cover?.[0]?.path || null;

        if (!isStringWithin(title, { min: 1, max: 200, trim: true }) ||
            (artist !== undefined && artist !== '' && !isStringWithin(artist, { max: 200, trim: true })) ||
            (album_name !== undefined && album_name !== '' && !isStringWithin(album_name, { max: 200, trim: true })) ||
            (album_id && album_id !== 'null' && album_id !== 'undefined' && !isUuid(album_id))) {
            await removeUploadedAssets(uploadedFiles);
            return res.status(400).json({ message: 'Tên bài hát, nghệ sĩ hoặc album không hợp lệ.' });
        }

        let finalAlbumId = (album_id && typeof album_id === 'string' && album_id.trim() !== '' && album_id !== 'null' && album_id !== 'undefined') 
            ? album_id.trim() 
            : null;
        let albumToUpdateCover = null;

        // Nếu người dùng nhập tên album mới khi upload
        const targetAlbumName = (album_name && typeof album_name === 'string' && album_name.trim() !== '') 
            ? album_name.trim() 
            : null;

        if (!finalAlbumId && targetAlbumName) {
            let album = await Album.findOne({
                where: {
                    title: targetAlbumName,
                    user_id: uploader_id
                }
            });

            if (!album) {
                album = await Album.create({
                    title: targetAlbumName,
                    user_id: uploader_id,
                    cover: null
                });
            }
            if (!album.cover && coverUrl) albumToUpdateCover = album;

            finalAlbumId = album.id;
        } else if (finalAlbumId) {
            const album = await Album.findOne({ where: { id: finalAlbumId, user_id: uploader_id }, attributes: ['id', 'cover'] });
            if (!album) {
                await removeUploadedAssets(uploadedFiles);
                return res.status(404).json({ message: 'Không tìm thấy album!' });
            }
            if (!album.cover && coverUrl) albumToUpdateCover = album;
        }

        const newSong = await Song.create({
            title: title || audioFiles[0].originalname,
            artist: artist || null,
            uploader_id: uploader_id,
            album_id: finalAlbumId,
            cover: coverUrl,
            audio_url: audioUrl,
            duration_seconds: Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : null
        });

        try {
            await AdminNotification.create({
                user_id: uploader_id,
                metric_key: 'content.upload.complete',
                category: 'content',
                severity: 'info',
                title: 'Tải lên thành công',
                message: 'Bài hát đã được tải lên thư viện của bạn.'
            });
        } catch (notificationError) {
            console.warn('Could not create song upload notification:', notificationError.message);
        }

        if (albumToUpdateCover) {
            try {
                albumToUpdateCover.cover = coverUrl;
                await albumToUpdateCover.save();
            } catch (albumCoverError) {
                console.warn('Song uploaded, but album cover update failed:', albumCoverError.message);
            }
        }

        if (artist && artist.trim()) {
            try {
                const artistName = normalizeArtistName(artist);
                const followers = await ArtistFollow.findAll({
                    where: {
                        artist_key: getArtistKey(artistName),
                        user_id: { [Op.ne]: uploader_id }
                    },
                    attributes: ['user_id']
                });
                if (followers.length) {
                    await AdminNotification.bulkCreate(followers.map(({ user_id }) => ({
                        user_id,
                        metric_key: 'creator.new_release',
                        category: 'social',
                        severity: 'info',
                        title: `Bài hát mới từ ${artistName}`,
                        message: `${artistName} vừa đăng bài hát “${newSong.title}”.`,
                        url: `/?artist=${encodeURIComponent(artistName)}`
                    })));
                }
            } catch (notificationError) {
                console.warn('Could not notify artist followers:', notificationError.message);
            }
        }

        // Xóa cache library và album cache sau khi upload bài hát mới
        const keysToDelete = [`library:${uploader_id}`];
        if (finalAlbumId) keysToDelete.push(`album_detail:v2:${finalAlbumId}`, `album_detail:${finalAlbumId}`, `my_albums:${uploader_id}`);
        try {
            await cache.del(...keysToDelete);
            await cache.invalidateByPrefix('search');
        } catch (cacheError) {
            console.warn('Could not invalidate caches after song upload:', cacheError.message);
        }

        res.status(201).json({ 
            message: 'Bài hát đã được tải lên thành công!', 
            song: newSong,
            album_id: finalAlbumId
        });

    } catch (error) {
        console.error('Error uploading song:', error);
        await removeUploadedAssets(uploadedFiles);
        await recordUploadFailure(req, 'upload_failure', error.code || error.name, { stage: 'cloud_upload_or_persist' });
        res.status(500).json({ message: 'Lỗi server! uploadSong' });
    }
};

exports.completeDirectSongUpload = async (req, res) => {
    const verified = [];
    let reservationKey = null;
    let reserved = false;
    try {
        if (!(await cache.consumeFixedWindow(`upload:complete:${req.user.id}`, 120, 600)).allowed) {
            return res.status(429).json({ message: 'Bạn đã tải lên quá nhiều file. Vui lòng thử lại sau ít phút.' });
        }
        const audio = verifyDirectUploadAsset(req.body?.audio, { userId: req.user.id, assetType: 'audio' });
        verified.push({ ...audio, resourceType: 'video' });

        let cover = null;
        if (req.body?.cover) {
            cover = verifyDirectUploadAsset(req.body.cover, { userId: req.user.id, assetType: 'image' });
            verified.push({ ...cover, resourceType: 'image' });
        }
        if (verified.some(asset => asset.bytes > maxUploadFileSize)) {
            throw new Error(`Kích thước file không được vượt quá ${Math.round(maxUploadFileSize / 1024 / 1024)} MB.`);
        }

        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : '';
        const albumName = typeof req.body?.album_name === 'string' ? req.body.album_name.trim() : '';
        const albumId = req.body?.album_id;
        const coverShared = req.body?.coverShared === true;
        const duration = Number(req.body?.duration_seconds);
        if (!isStringWithin(title, { min: 1, max: 200, trim: true }) ||
            !isStringWithin(artist, { max: 200, trim: true }) ||
            (albumName && !isStringWithin(albumName, { max: 200, trim: true })) ||
            (albumId && !isUuid(albumId)) ||
            (req.body?.duration_seconds != null && (!Number.isFinite(duration) || duration < 0 || duration > 86400))) {
            throw new Error('Thông tin bài hát không hợp lệ.');
        }

        reservationKey = `upload:asset-used:${audio.publicId}`;
        reserved = await cache.setIfAbsent(reservationKey, { userId: req.user.id }, 3600);
        if (!reserved) return res.status(409).json({ message: 'File này đã được thêm vào thư viện.' });

        req.body = {
            title,
            artist,
            album_id: typeof albumId === 'string' ? albumId : undefined,
            album_name: albumName || undefined,
            duration_seconds: duration
        };
        req.files = {
            audio: [{ fieldname: 'audio', filename: audio.publicId, path: audio.url, originalname: `${title}.${audio.format}` }],
            cover: cover ? [{
                fieldname: 'cover',
                filename: cover.publicId,
                path: cover.url,
                originalname: `cover.${cover.format}`,
                skipCleanup: coverShared
            }] : []
        };

        await exports.uploadSong(req, res);
        if (res.statusCode >= 400 && reservationKey) await cache.del(reservationKey);
        return;
    } catch (error) {
        if (reserved && reservationKey) await cache.del(reservationKey);
        await Promise.allSettled(verified.map(asset => cloudinary.uploader.destroy(asset.publicId, {
            invalidate: true,
            resource_type: asset.resourceType
        })));
        console.warn('Direct upload verification failed:', error.message);
        return res.status(400).json({ message: error.message || 'Không thể xác minh file tải lên.' });
    }
};

exports.getCreatorContent = async (req, res) => {
    try {
        const songs = await Song.findAll({
            where: { uploader_id: req.user.id },
            attributes: ['id', 'title', 'artist', 'cover', 'album_id', 'is_public', 'total_views', 'duration_seconds', 'createdAt', 'source_provider', 'source_video_id'],
            include: [{ model: Album, as: 'album', attributes: ['id', 'title'], required: false }],
            order: [['createdAt', 'DESC']]
        });
        return res.json({ success: true, data: songs.map(song => ({
            ...song.toJSON(),
            isPublic: song.is_public !== false
        })) });
    } catch (error) {
        console.error('Get creator content error:', error);
        return res.status(500).json({ message: 'Không thể tải nội dung của bạn.' });
    }
};

exports.updateCreatorSong = async (req, res) => {
    try {
        const song = await Song.findOne({ where: { id: req.params.id, uploader_id: req.user.id } });
        if (!song) return res.status(404).json({ message: 'Không tìm thấy bài hát.' });

        const previousAlbumId = song.album_id;
        const body = req.body || {};
        const allowedFields = ['title', 'artist', 'album_id', 'cover', 'isPublic'];
        if (!allowedFields.some(field => Object.prototype.hasOwnProperty.call(body, field))) {
            return res.status(400).json({ message: 'Không có thông tin cần cập nhật.' });
        }
        if (Object.prototype.hasOwnProperty.call(body, 'title')) {
            if (!isStringWithin(body.title, { min: 1, max: 200, trim: true })) {
                return res.status(400).json({ message: 'Tên bài hát cần có từ 1 đến 200 ký tự.' });
            }
            song.title = body.title.trim();
        }
        if (Object.prototype.hasOwnProperty.call(body, 'artist')) {
            if (body.artist !== null && !isStringWithin(body.artist, { max: 200, trim: true })) {
                return res.status(400).json({ message: 'Tên nghệ sĩ không được vượt quá 200 ký tự.' });
            }
            song.artist = typeof body.artist === 'string' ? body.artist.trim() || null : null;
        }
        if (Object.prototype.hasOwnProperty.call(body, 'album_id')) {
            if (body.album_id === null || body.album_id === '') {
                song.album_id = null;
            } else {
                if (!isUuid(body.album_id)) return res.status(400).json({ message: 'Album không hợp lệ.' });
                const album = await Album.findOne({ where: { id: body.album_id, user_id: req.user.id }, attributes: ['id'] });
                if (!album) return res.status(400).json({ message: 'Chỉ có thể thêm bài hát vào album của bạn.' });
                song.album_id = album.id;
            }
        }
        if (Object.prototype.hasOwnProperty.call(body, 'cover')) {
            if (body.cover !== null && (typeof body.cover !== 'string' || body.cover.length > 2000)) {
                return res.status(400).json({ message: 'Ảnh bìa không hợp lệ.' });
            }
            song.cover = body.cover || null;
        }
        if (Object.prototype.hasOwnProperty.call(body, 'isPublic')) {
            if (typeof body.isPublic !== 'boolean') return res.status(400).json({ message: 'Trạng thái công khai không hợp lệ.' });
            song.is_public = body.isPublic;
        }

        await song.save();
        const playlists = await getSongPlaylistReferences(song.id);
        await invalidateSongContentCaches({ ...song.toJSON(), album_id: previousAlbumId }, playlists)
            .catch(error => console.warn('Could not invalidate creator song caches:', error.message));
        if (song.album_id && song.album_id !== previousAlbumId) {
            await cache.del(`album_detail:v2:${song.album_id}`, `album_detail:${song.album_id}`)
                .catch(error => console.warn('Could not invalidate updated song album cache:', error.message));
        }
        return res.json({ success: true, data: { ...song.toJSON(), isPublic: song.is_public !== false } });
    } catch (error) {
        console.error('Update creator song error:', error);
        return res.status(500).json({ message: 'Không thể cập nhật bài hát.' });
    }
};

exports.deleteCreatorSong = async (req, res) => {
    let transaction;
    let song;
    let playlists = [];
    try {
        transaction = await sequelize.transaction();
        song = await Song.findOne({
            where: { id: req.params.id, uploader_id: req.user.id },
            transaction,
            lock: transaction.LOCK.UPDATE
        });
        if (!song) {
            await transaction.rollback();
            return res.status(404).json({ message: 'Không tìm thấy bài hát.' });
        }

        playlists = await getSongPlaylistReferences(song.id, transaction);
        await song.setIn_playlists([], { transaction });
        await song.setFavorited_by([], { transaction });
        await SongStats.destroy({ where: { song_id: song.id }, transaction });
        await ListeningHistory.destroy({ where: { song_id: song.id }, transaction });
        await SongComment.destroy({ where: { song_id: song.id }, transaction });
        await song.destroy({ transaction });
        await transaction.commit();

        await invalidateSongContentCaches(song.toJSON(), playlists)
            .catch(error => console.warn('Could not invalidate deleted song caches:', error.message));
        const audioPublicId = getOwnedCloudinaryAudioId(song.audio_url);
        if (audioPublicId) {
            await cloudinary.uploader.destroy(audioPublicId, { invalidate: true, resource_type: 'video' })
                .catch(error => console.warn('Could not remove deleted song audio:', error.message));
        }
        return res.json({ success: true, message: 'Đã xóa bài hát.' });
    } catch (error) {
        if (transaction && !transaction.finished) await transaction.rollback();
        console.error('Delete creator song error:', error);
        return res.status(500).json({ message: 'Không thể xóa bài hát.' });
    }
};

exports.getSongDetails = async (req, res) => {
    try {
        const { id } = req.params;
        const songInDatabase = await Song.findOne({ where: { id, is_public: true } });
        
        if(!songInDatabase) {
            return res.status(404).json({ message: 'Không tìm thấy bài hát!' });
        }

        res.status(200).json({
            id: songInDatabase.id,
            title: songInDatabase.title,
            artist: songInDatabase.artist,
            lyrics: songInDatabase.lyrics || '',
            uploader_id: songInDatabase.uploader_id,
            audio_url: songInDatabase.audio_url,
            total_views: Number(songInDatabase.total_views || 0),
            provider: songInDatabase.source_provider || null,
            videoId: songInDatabase.source_video_id || null
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Lỗi server! getSongById' });
    }
};

const parseSubtitleText = (rawText) => {
    const lines = rawText.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n');
    const content = lines.filter(line => {
        const trimmed = line.trim();
        return trimmed
            && trimmed !== 'WEBVTT'
            && !/^(NOTE|STYLE|REGION)(\s|$)/i.test(trimmed)
            && !/^\d+$/.test(trimmed)
            && !/^\d{1,2}:\d{2}(?::\d{2})?[,.]\d{3}\s*-->/.test(trimmed);
    }).map(line => line.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').trim()).filter(Boolean);
    return content.join('\n').trim();
};

exports.uploadSongLyrics = async (req, res) => {
    try {
        const song = await Song.findByPk(req.params.id, { attributes: ['id', 'uploader_id'] });
        if (!song) return res.status(404).json({ message: 'Không tìm thấy bài hát.' });
        if (String(song.uploader_id) !== String(req.user.id)) {
            return res.status(403).json({ message: 'Chỉ chủ sở hữu bài hát mới có thể tải phụ đề lên.' });
        }

        const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle : '';
        const format = String(req.body?.format || '').toLowerCase();
        if (!['srt', 'vtt'].includes(format)) return res.status(400).json({ message: 'Chỉ hỗ trợ tệp phụ đề SRT hoặc VTT.' });
        if (!subtitle.trim()) return res.status(400).json({ message: 'Tệp phụ đề đang trống.' });
        if (Buffer.byteLength(subtitle, 'utf8') > 1024 * 1024) return res.status(413).json({ message: 'Phụ đề không được vượt quá 1 MB.' });

        const lyrics = parseSubtitleText(subtitle);
        if (!lyrics) return res.status(400).json({ message: 'Không tìm thấy nội dung lời trong tệp phụ đề.' });

        await song.update({ lyrics });
        return res.json({ data: { lyrics, overwritten: true }, message: 'Đã cập nhật lời bài hát.' });
    } catch (error) {
        console.error('Could not upload song lyrics:', error);
        return res.status(500).json({ message: 'Không thể lưu phụ đề cho bài hát.' });
    }
};

exports.incrementSongViews = async (req, res) => {
    const { id } = req.params;
    const viewerId = req.user?.id;
    if (!viewerId) return res.status(401).json({ message: 'Vui lòng đăng nhập để ghi nhận lượt nghe.' });

    const dedupeKey = `song-view:${viewerId}:${id}`;
    let reserved = false;
    try {
        reserved = await cache.setIfAbsent(dedupeKey, { countedAt: Date.now() }, 30);
        if (!reserved) return res.status(200).json({ success: true, counted: false, message: 'Lượt nghe gần đây đã được ghi nhận.' });

        await sequelize.transaction(async transaction => {
            const song = await Song.findOne({
                where: { id, is_public: true },
                attributes: ['id'],
                transaction,
                lock: transaction.LOCK.UPDATE
            });
            if (!song) {
                const error = new Error('Không tìm thấy bài hát công khai!');
                error.statusCode = 404;
                throw error;
            }

            await Song.increment('total_views', { by: 1, where: { id, is_public: true }, transaction });
            await sequelize.query(
                `INSERT INTO "song_stats" ("id", "song_id", "date", "daily_views")
                 VALUES (:id, :songId, :date, 1)
                 ON CONFLICT ("song_id", "date")
                 DO UPDATE SET "daily_views" = "song_stats"."daily_views" + 1`,
                {
                    replacements: { id: randomUUID(), songId: id, date: new Date().toISOString().slice(0, 10) },
                    transaction
                }
            );
        });
        return res.status(200).json({ success: true, counted: true, message: 'Đã ghi nhận lượt nghe.' });
    } catch (error) {
        if (reserved) await cache.del(dedupeKey);
        if (error.statusCode === 404) return res.status(404).json({ message: error.message });
        console.error(error);
        res.status(500).json({ message: 'Lỗi server! incrementSongViews' });
    }
};

// Bốc ngẫu nhiên các bài hát của cùng 1 nghệ sĩ (cho LoadingNext khi phát từ Search)
exports.getRandomSongsByArtist = async (req, res) => {
    try {
        const { artist, excludeId } = req.query;
        let whereCondition = { is_public: true };
        
        if (excludeId) {
            whereCondition.id = { [Op.ne]: excludeId };
        }

        let songs = [];
        if (artist && artist.trim() && artist.trim().toLowerCase() !== 'chưa rõ nghệ sĩ') {
            songs = await Song.findAll({
                where: {
                    ...whereCondition,
                    artist: { [Op.iLike]: `%${artist.trim()}%` }
                },
                order: sequelize.random(),
                limit: 10
            });
        }

        // Nếu số bài của nghệ sĩ này ít hơn 10, bổ sung ngẫu nhiên các bài hát khác vào danh sách chờ
        if (songs.length < 10) {
            const existingIds = [excludeId, ...songs.map(s => s.id)].filter(Boolean);
            const extraSongs = await Song.findAll({
                where: {
                    is_public: true,
                    id: { [Op.notIn]: existingIds }
                },
                order: sequelize.random(),
                limit: 10 - songs.length
            });
            songs = [...songs, ...extraSongs];
        }

        return res.status(200).json({
            success: true,
            songs: songs.map(s => ({
                id: s.id,
                title: s.title,
                artist: s.artist || 'Chưa rõ nghệ sĩ',
                cover: s.cover,
                coverImg: s.cover || 'https://placehold.co/150x150/1e90ff/ffffff?text=Music',
                audio_url: s.audio_url,
                total_views: s.total_views,
                provider: s.source_provider || null,
                videoId: s.source_video_id || null
            }))
        });
    } catch (error) {
        console.error('Error in getRandomSongsByArtist:', error);
        res.status(500).json({ message: 'Lỗi server! getRandomSongsByArtist' });
    }
};

exports.getSongRadio = async (req, res) => {
    try {
        const seed = await Song.findOne({ where: { id: req.params.id, is_public: true } });
        if (!seed) return res.status(404).json({ message: 'Không tìm thấy bài hát công khai.' });
        const limit = Math.max(1, Math.min(40, Number.parseInt(req.query.limit, 10) || 25));
        const sameArtist = seed.artist?.trim() && seed.artist.trim() !== 'Chưa rõ nghệ sĩ';
        const where = { is_public: true, id: { [Op.ne]: seed.id } };
        if (sameArtist) where.artist = { [Op.iLike]: `%${seed.artist.trim()}%` };
        let songs = await Song.findAll({ where, order: [['total_views', 'DESC'], ['createdAt', 'DESC']], limit });
        if (songs.length < limit) {
            const usedIds = [seed.id, ...songs.map(song => song.id)];
            const fallback = await Song.findAll({
                where: { is_public: true, id: { [Op.notIn]: usedIds } },
                order: sequelize.random(), limit: limit - songs.length
            });
            songs = [...songs, ...fallback];
        }
        return res.json({ success: true, data: songs.map(song => ({
            id: song.id, title: song.title, artist: song.artist || 'Chưa rõ nghệ sĩ', cover: song.cover,
            audio_url: song.audio_url, total_views: song.total_views,
            provider: song.source_provider || null, videoId: song.source_video_id || null
        })) });
    } catch (error) {
        console.error('Get song radio error:', error);
        return res.status(500).json({ message: 'Không thể tạo danh sách phát radio.' });
    }
};

exports.getCreatorStats = async (req, res) => {
    try {
        const uploaderId = req.user.id;
        const songs = await Song.findAll({
            where: { uploader_id: uploaderId },
            attributes: ['id', 'title', 'artist', 'cover', 'total_views', 'createdAt'],
            order: [['total_views', 'DESC']], limit: 8
        });
        const allSongIds = await Song.findAll({ where: { uploader_id: uploaderId }, attributes: ['id'], raw: true });
        const songIds = allSongIds.map(song => song.id);
        const totalSongs = await Song.count({ where: { uploader_id: uploaderId } });
        const totalViews = await Song.sum('total_views', { where: { uploader_id: uploaderId } }) || 0;
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
        const since = sevenDaysAgo.toISOString().slice(0, 10);
        const daily = songIds.length ? await SongStats.findAll({
            attributes: ['date', [sequelize.fn('SUM', sequelize.col('daily_views')), 'views']],
            where: { song_id: { [Op.in]: songIds }, date: { [Op.gte]: since } },
            group: ['date'], order: [['date', 'ASC']], raw: true
        }) : [];
        return res.json({ success: true, data: {
            totalSongs, totalViews: Number(totalViews), periodDays: 7,
            daily: daily.map(row => ({ date: row.date, views: Number(row.views || 0) })),
            topSongs: songs.map(song => ({ ...song.toJSON(), total_views: Number(song.total_views || 0) }))
        } });
    } catch (error) {
        console.error('Get creator stats error:', error);
        return res.status(500).json({ message: 'Không thể tải thống kê nhà sáng tạo.' });
    }
};
