const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');

const User = require('../User/user.model');
const { verifyGoogleAccessToken } = require('./google.service');
const { verifyFacebookToken } = require('./facebook.service');
const sendEmail = require('../Email/sendEmail');
const otpService = require('../OTP/otp.service');
const { isStringWithin, normalizeEmail, isValidEmail, isValidUsername, isValidPassword } = require('../utils/inputValidation');
const passwordResetCooldowns = new Map();
const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;

const setAuthCookie = (res, user) => {
    const token = jwt.sign(
        { id: user.id },
        process.env.JWT_ACCESS_SECRET, 
        { expiresIn: '7d' }
    );

    res.cookie('access_token', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
};

exports.checkAndSendOTP = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);
        const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
        if (!isValidEmail(email) || !isValidUsername(username)) {
            return res.status(400).json({ error: 'Email hoặc tên tài khoản không hợp lệ.' });
        }

        const existingEmail = await User.findOne({ where: { email: email } });
        if (existingEmail) 
            return res.status(400).json({ error: 'Email đã được sử dụng!' });

        const existingUsername = await User.findOne({ where: { username: username } });
        if (existingUsername) 
            return res.status(400).json({ error: 'Tên tài khoản đã được sử dụng!' });

        const otpCode = otpService.generateOtp(email);
        
        const htmlTemplate = `<h2>Mã OTP của bạn là: ${otpCode}</h2>`;
        await sendEmail(email, `Mã xác thực email từ MUSI`, htmlTemplate);
        res.status(200).json({ message: 'Đã gửi mã OTP tới email!' });
        
    } catch (error) {
        console.error("Lỗi đăng nhập:", error);
        res.status(500).json({ error: 'Lỗi server!' });
    }
};

exports.requestPasswordReset = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
    }

    try {
        const cooldownUntil = passwordResetCooldowns.get(email) || 0;
        if (cooldownUntil <= Date.now()) {
            passwordResetCooldowns.set(email, Date.now() + PASSWORD_RESET_COOLDOWN_MS);
            setTimeout(() => {
                if ((passwordResetCooldowns.get(email) || 0) <= Date.now()) passwordResetCooldowns.delete(email);
            }, PASSWORD_RESET_COOLDOWN_MS + 100).unref?.();

            const user = await User.findOne({ where: { email: { [Op.iLike]: email } } });
            if (user) {
            const otpCode = otpService.generateOtp(email, 'password-reset');
            const htmlTemplate = `<h2>Mã xác nhận đặt lại mật khẩu MUSI</h2><p>Mã OTP của bạn là: <strong>${otpCode}</strong></p><p>Mã có hiệu lực trong 5 phút.</p>`;
            try {
                await sendEmail(email, 'Mã đặt lại mật khẩu từ MUSI', htmlTemplate);
            } catch (emailError) {
                otpService.clearOtp(email, 'password-reset');
                console.error('Không thể gửi email đặt lại mật khẩu:', emailError.message);
            }
            }
        }

        // Keep the response identical whether or not the address belongs to an account.
        return res.status(200).json({ message: 'Nếu email thuộc một tài khoản, mã xác nhận sẽ được gửi đến hộp thư của bạn.' });
    } catch (error) {
        console.error('Không thể xử lý yêu cầu đặt lại mật khẩu:', error);
        return res.status(500).json({ error: 'Không thể xử lý yêu cầu lúc này.' });
    }
};

exports.resetPassword = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!isValidEmail(email) || !/^\d{6}$/.test(otp) || !isValidPassword(password)) {
        return res.status(400).json({ error: 'Thông tin đặt lại mật khẩu không hợp lệ. Mật khẩu cần có ít nhất 8 ký tự.' });
    }

    const otpCheck = otpService.verifyOtp(email, otp, 'password-reset');
    if (!otpCheck.isValid) return res.status(400).json({ error: otpCheck.message });

    try {
        const user = await User.findOne({ where: { email: { [Op.iLike]: email } } });
        if (!user) return res.status(400).json({ error: 'Không thể xác minh yêu cầu đặt lại mật khẩu.' });

        user.password = await bcrypt.hash(password, 12);
        await user.save();
        return res.status(200).json({ message: 'Đặt lại mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.' });
    } catch (error) {
        console.error('Không thể đặt lại mật khẩu:', error);
        return res.status(500).json({ error: 'Không thể cập nhật mật khẩu lúc này.' });
    }
};

exports.localRegister = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);
        const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
        const password = req.body?.password;
        const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
        if (!isValidEmail(email) || !isValidUsername(username) || !isValidPassword(password) || !/^\d{6}$/.test(otp)) {
            return res.status(400).json({ error: 'Thông tin đăng ký không hợp lệ. Mật khẩu cần có từ 8 đến 128 ký tự.' });
        }
        
        const otpCheck = otpService.verifyOtp(email, otp);

        if(!otpCheck.isValid) {
            return res.status(400).json({ error: otpCheck.message });
        }

        const salt = 10;
        const hashedPassword = await bcrypt.hash(password, salt);

        await User.create({
            email,
            username,
            password: hashedPassword,
            providers: ['local']
        });

        res.status(200).json({ message: 'Đăng ký tài khoản thành công!' });
    } catch (error) {
        console.error("Lỗi đăng ký:", error);
        res.status(500).json({ error: 'Lỗi server!' });
    }
};


exports.localLogin = async (req, res) => {
    try {
        const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
        const password = req.body?.password;
        const identifierIsEmail = identifier.includes('@');
        if (!isStringWithin(identifier, { min: 2, max: 254, trim: true }) ||
            (identifierIsEmail ? !isValidEmail(identifier) : !isValidUsername(identifier)) ||
            !isValidPassword(password, { min: 1 })) {
            return res.status(400).json({ error: 'Thông tin đăng nhập không hợp lệ.' });
        }

        const user = await User.findOne({
            where: {
                [Op.or]: [{ email: identifier }, { username: identifier }]
            }
        })

        if(!user || !user.password) {
            return res.status(401).json({ error: 'Tài khoản không tồn tại hoặc được tạo bằng Mạng xã hội' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if(!isMatch) {
            return res.status(401).json({ error: 'Mật khẩu không chính xác' });
        }

        setAuthCookie(res, user);
        res.status(200).json({ message: 'Đăng nhập thành công', user: { id: user.id, email: user.email } });
    } catch (error) {
        console.error("Lỗi đăng nhập:", error);
        res.status(500).json({ error: 'Lỗi server!' });
    }
};

//login-google
exports.googleLogin = async (req, res) => {
    try {
        const { token } = req.body; 
        
        const user = await verifyGoogleAccessToken(token);
        setAuthCookie(res, user);
        res.status(200).json({ message: 'Đăng nhập Google thành công', user: { id: user.id, email: user.email } });

    } catch (error) {
        console.error("Lỗi xác thực Google:", error.message); 
        res.status(401).json({ error: 'Xác thực Google thất bại' });
    }
};

//login-facebook
exports.facebookLogin = async(req, res) => {
    try {
        const { access_token } = req.body;
        const user = await verifyFacebookToken(access_token);
        setAuthCookie(res, user);
        res.status(200).json({ message: 'Đăng nhập Facebook thành công', user: { id: user.id, email: user.email } });
    } catch (error) {
        console.error("Lỗi xác thực Facebook:", error.message || error);
        res.status(401).json({ error: 'Xác thực Facebook thất bại' });
    }
};



//logout
exports.logout = (req, res) => {
    res.clearCookie('access_token', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/'
    });
    res.status(200).json({ message: 'Đã đăng xuất' });
};
