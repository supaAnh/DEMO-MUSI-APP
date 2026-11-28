const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const { requireAdmin } = require('./admin.middleware');
const controller = require('./admin.controller');

router.use(verifyToken, requireAdmin);
router.get('/overview', controller.getOverview);
router.get('/logs', async (req, res) => {
    try {
        const AdminLog = require('./admin-log.model');
        const logs = await AdminLog.findAll({ order: [['createdAt', 'DESC']], limit: Math.min(Number(req.query.limit) || 50, 200) });
        res.json({ success: true, data: logs });
    } catch (error) {
        console.error('Admin logs error:', error);
        res.status(500).json({ message: 'Không thể tải nhật ký quản trị.' });
    }
});
router.get('/users', controller.getUsers);
router.patch('/users/:id/role', controller.updateUserRole);
router.get('/content', controller.getContent);
router.patch('/content/:type/:id/visibility', controller.setContentVisibility);
router.get('/discovery', controller.getDiscoverySettings);
router.put('/discovery', controller.updateDiscoverySettings);

module.exports = router;
