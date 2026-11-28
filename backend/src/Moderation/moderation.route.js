const express = require('express');
const router = express.Router();
const controller = require('./moderation.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { requireAdmin } = require('../Admin/admin.middleware');
const User = require('../User/user.model');

router.get('/songs/:songId/comments', verifyToken, controller.listComments);
router.post('/songs/:songId/comments', verifyToken, controller.createComment);
router.delete('/comments/:commentId', verifyToken, controller.deleteComment);
router.post('/reports/:type/:id', verifyToken, controller.createReport);
router.use('/admin', verifyToken, async (req, res, next) => {
    try {
        const user = await User.findByPk(req.user.id, { attributes: ['id', 'role'] });
        if (!user || !['moderator', 'admin', 'super_admin'].includes(user.role)) return res.status(403).json({ message: 'Bạn không có quyền kiểm duyệt nội dung.' });
        req.admin = user;
        return next();
    } catch (error) { return res.status(500).json({ message: 'Không thể xác thực quyền kiểm duyệt.' }); }
});
router.get('/admin/reports', controller.listReports);
router.patch('/admin/reports/:id', controller.reviewReport);

module.exports = router;
