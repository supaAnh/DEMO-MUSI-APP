const OperationalEvent = require('./operational-event.model');
const Song = require('../Song/song.model');
const { Op } = require('sequelize');

exports.recordEvent = async (req, res) => {
    try {
        const { eventType, targetId, errorCode } = req.body;
        if (!['playback_failure'].includes(eventType)) return res.status(400).json({ message: 'Loại sự kiện không hợp lệ.' });
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(targetId || ''))) {
            return res.status(400).json({ message: 'Mã bài hát không hợp lệ.' });
        }
        const song = await Song.findByPk(targetId, { attributes: ['id', 'uploader_id', 'is_public'] });
        if (!song || (!song.is_public && song.uploader_id !== req.user.id)) return res.status(404).json({ message: 'Không tìm thấy bài hát.' });
        const cooldownStart = new Date(Date.now() - 60_000);
        const existing = await OperationalEvent.findOne({
            where: { user_id: req.user.id, event_type: eventType, target_id: targetId, createdAt: { [Op.gte]: cooldownStart } },
            attributes: ['id']
        });
        if (existing) return res.status(202).json({ success: true, deduplicated: true });
        await OperationalEvent.create({ user_id: req.user.id, event_type: eventType, target_id: targetId, error_code: String(errorCode || 'unknown').slice(0, 80) });
        return res.status(202).json({ success: true });
    } catch (error) {
        console.error('Record operational event error:', error);
        return res.status(500).json({ message: 'Không thể ghi nhận sự kiện.' });
    }
};

exports.recordUploadFailure = async (req, eventType, errorCode, details = {}) => {
    try {
        await OperationalEvent.create({ user_id: req.user?.id || null, event_type: eventType, error_code: String(errorCode || 'unknown').slice(0, 80), details });
    } catch (error) { console.error('Record upload failure metric error:', error); }
};
