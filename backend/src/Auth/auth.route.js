const express = require('express');
const router = express.Router();

const authController = require('./auth.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { authIpRateLimit, authIdentityRateLimit, otpIpRateLimit, otpIdentityRateLimit } = require('../middleware/rate-limit.middleware');


router.post('/check-user', otpIpRateLimit, otpIdentityRateLimit, authController.checkAndSendOTP);
router.post('/register', authIpRateLimit, authIdentityRateLimit, authController.localRegister);
router.post('/forgot-password', authIpRateLimit, authIdentityRateLimit, otpIpRateLimit, otpIdentityRateLimit, authController.requestPasswordReset);
router.post('/reset-password', authIpRateLimit, authIdentityRateLimit, authController.resetPassword);

router.post('/login', authIpRateLimit, authIdentityRateLimit, authController.localLogin);
router.post('/login-google', authIpRateLimit, authController.googleLogin);
router.post('/login-facebook', authIpRateLimit, authController.facebookLogin);

router.post('/logout', authController.logout);

//Kiểm tra token khi vừa mở web
router.get('/verify', verifyToken ,async (req, res) => {
    try {
        const User = require('../User/user.model');
        const user = await User.findByPk(req.user.id, { attributes: ['id', 'email', 'role', 'theme_mode', 'language', 'avatar'] });
        if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });

        const bootstrapEmail = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
        if (bootstrapEmail && user.email?.toLowerCase() === bootstrapEmail && user.role !== 'super_admin') {
            user.role = 'super_admin';
            await user.save();
        }

        return res.status(200).json({
            message: 'Token hợp lệ',
            user: { id: user.id, role: user.role, themeMode: user.theme_mode, language: user.language, avatar: user.avatar }
        });
    } catch (error) {
        console.error('Auth verification failed:', error);
        return res.status(500).json({ error: 'Không thể xác thực tài khoản.' });
    }
});

module.exports = router;
