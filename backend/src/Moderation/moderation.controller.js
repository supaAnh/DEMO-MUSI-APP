const { Op } = require('sequelize');
const Song = require('../Song/song.model');
const Album = require('../Album/album.model');
const Playlist = require('../Playlist/playlist.model');
const SongComment = require('./song-comment.model');
const ContentReport = require('./content-report.model');
const User = require('../User/user.model');
const AdminLog = require('../Admin/admin-log.model');
const { sequelize } = require('../../config/database');
const cache = require('../../config/redis');

const CONTENT = { song: Song, album: Album, playlist: Playlist };
const canModerate = role => ['moderator', 'admin', 'super_admin'].includes(role);

exports.listComments = async (req, res) => {
    try {
        const song = await Song.findByPk(req.params.songId, { attributes: ['id', 'is_public', 'uploader_id'] });
        if (!song || (!song.is_public && song.uploader_id !== req.user?.id)) return res.status(404).json({ message: 'Không tìm thấy bài hát.' });
        const rows = await SongComment.findAll({
            where: { song_id: song.id, deleted_at: null },
            include: [{ model: User, as: 'commenter', attributes: ['id', 'username', 'avatar'] }],
            order: [['createdAt', 'ASC']], limit: 100
        });
        return res.json({ success: true, data: rows });
    } catch (error) {
        console.error('List comments error:', error);
        return res.status(500).json({ message: 'Không thể tải bình luận.' });
    }
};

exports.createComment = async (req, res) => {
    try {
        const body = String(req.body.body || '').trim();
        if (!body || body.length > 1200) return res.status(400).json({ message: 'Bình luận phải có từ 1 đến 1200 ký tự.' });
        const song = await Song.findByPk(req.params.songId, { attributes: ['id', 'is_public', 'uploader_id'] });
        if (!song || (!song.is_public && song.uploader_id !== req.user.id)) return res.status(404).json({ message: 'Không tìm thấy bài hát.' });
        const comment = await SongComment.create({ song_id: song.id, user_id: req.user.id, body });
        const complete = await SongComment.findByPk(comment.id, { include: [{ model: User, as: 'commenter', attributes: ['id', 'username', 'avatar'] }] });
        return res.status(201).json({ success: true, data: complete });
    } catch (error) {
        console.error('Create comment error:', error);
        return res.status(500).json({ message: 'Không thể gửi bình luận.' });
    }
};

exports.deleteComment = async (req, res) => {
    try {
        const comment = await SongComment.findByPk(req.params.commentId);
        if (!comment || comment.deleted_at) return res.status(404).json({ message: 'Không tìm thấy bình luận.' });
        const user = await User.findByPk(req.user.id, { attributes: ['id', 'role'] });
        if (comment.user_id !== req.user.id && !canModerate(user?.role)) return res.status(403).json({ message: 'Bạn không có quyền xóa bình luận này.' });
        comment.deleted_at = new Date();
        comment.body = '[Bình luận đã bị xóa]';
        await comment.save();
        return res.json({ success: true });
    } catch (error) {
        console.error('Delete comment error:', error);
        return res.status(500).json({ message: 'Không thể xóa bình luận.' });
    }
};

exports.createReport = async (req, res) => {
    try {
        const { type, id } = req.params;
        const category = String(req.body.category || 'other');
        const description = String(req.body.description || '').trim();
        if (!CONTENT[type] || !['copyright', 'inappropriate', 'spam', 'other'].includes(category) || description.length > 1200) return res.status(400).json({ message: 'Thông tin báo cáo không hợp lệ.' });
        const ownerField = type === 'song' ? 'uploader_id' : 'user_id';
        const item = await CONTENT[type].findByPk(id, { attributes: ['id', 'is_public', ownerField] });
        if (!item || (!item.is_public && item[ownerField] !== req.user.id)) {
            return res.status(404).json({ message: 'Không tìm thấy nội dung.' });
        }
        const existing = await ContentReport.findOne({ where: { reporter_id: req.user.id, target_type: type, target_id: id, status: 'open' } });
        if (existing) return res.status(409).json({ message: 'Bạn đã gửi báo cáo đang chờ xử lý cho nội dung này.' });
        const report = await ContentReport.create({ reporter_id: req.user.id, target_type: type, target_id: id, category, description: description || null, visibility_before_review: Boolean(item.is_public) });
        return res.status(201).json({ success: true, data: { id: report.id, status: report.status } });
    } catch (error) {
        console.error('Create report error:', error);
        return res.status(500).json({ message: 'Không thể gửi báo cáo.' });
    }
};

exports.listReports = async (req, res) => {
    try {
        if (!canModerate(req.admin.role)) return res.status(403).json({ message: 'Bạn không có quyền kiểm duyệt nội dung.' });
        const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
        const reports = await ContentReport.findAll({
            where: { status }, order: [['createdAt', 'ASC']], limit: 200,
            include: [{ model: User, as: 'reporter', attributes: ['id', 'username', 'email'] }]
        });
        const targetRows = await Promise.all(Object.entries(CONTENT).map(async ([type, Model]) => {
            const ids = [...new Set(reports.filter(report => report.target_type === type).map(report => report.target_id))];
            if (!ids.length) return [];
            return (await Model.findAll({ where: { id: { [Op.in]: ids } }, attributes: ['id', 'title', 'is_public'] }))
                .map(item => [`${type}:${item.id}`, item]);
        }));
        const targetsByKey = new Map(targetRows.flat());
        const data = reports.map(report => ({
            ...report.toJSON(),
            target: targetsByKey.get(`${report.target_type}:${report.target_id}`) || null
        }));
        return res.json({ success: true, data });
    } catch (error) {
        console.error('List reports error:', error);
        return res.status(500).json({ message: 'Không thể tải hàng đợi kiểm duyệt.' });
    }
};

exports.reviewReport = async (req, res) => {
    try {
        if (!canModerate(req.admin.role)) return res.status(403).json({ message: 'Bạn không có quyền kiểm duyệt nội dung.' });
        const { decision, reason } = req.body;
        const normalizedReason = String(reason || '').trim();
        if (!['hide', 'restore', 'dismiss'].includes(decision) || normalizedReason.length < 5 || normalizedReason.length > 1200) return res.status(400).json({ message: 'Chọn quyết định và ghi lý do từ 5 đến 1200 ký tự.' });
        let reviewedReport;
        await sequelize.transaction(async transaction => {
            const report = await ContentReport.findByPk(req.params.id, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });
            if (!report || report.status !== 'open') {
                const error = new Error('Báo cáo không tồn tại hoặc đã được xử lý.');
                error.statusCode = 404;
                throw error;
            }
            const Model = CONTENT[report.target_type];
            const target = await Model.findByPk(report.target_id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!target) {
                const error = new Error('Nội dung đã bị xóa.');
                error.statusCode = 404;
                throw error;
            }
            if (decision === 'hide') target.is_public = false;
            // Restore to the visibility the owner had before the report, never
            // publish a private item as a side effect of resolving its report.
            if (decision === 'restore') target.is_public = report.visibility_before_review === true;
            if (decision !== 'dismiss') await target.save({ transaction });
            report.status = decision === 'dismiss' ? 'dismissed' : 'resolved';
            report.resolution_reason = normalizedReason;
            report.reviewed_by = req.admin.id;
            report.reviewed_at = new Date();
            await report.save({ transaction });
            await AdminLog.create({ actor_id: req.admin.id, action: `moderation.${decision}`, target_type: report.target_type, target_id: report.target_id, details: { reportId: report.id, reason: normalizedReason, category: report.category, visibilityBeforeReview: report.visibility_before_review } }, { transaction });
            reviewedReport = report;
        });
        if (decision !== 'dismiss') {
            await Promise.all(['search', 'library', 'playlist_detail', 'album_detail', 'my_albums'].map(prefix => cache.invalidateByPrefix(prefix)));
        }
        return res.json({ success: true, data: reviewedReport });
    } catch (error) {
        console.error('Review report error:', error);
        return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Không thể xử lý báo cáo.' });
    }
};
