const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const adminController = require('../Admin/admin.controller');

router.use(verifyToken);
router.get('/', adminController.getNotifications);
router.patch('/read-all', adminController.markAllNotificationsRead);
router.patch('/:id/read', adminController.markNotificationRead);

module.exports = router;
