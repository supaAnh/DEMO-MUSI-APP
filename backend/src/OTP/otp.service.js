const { randomInt } = require('crypto');

const otpMap = new Map();
const OTP_TTL_MS = 5 * 60 * 1000;
const otpKey = (email, purpose) => `${purpose}:${String(email).trim().toLowerCase()}`;

const generateOtp = (email, purpose = 'registration') => {
    const key = otpKey(email, purpose);
    const otpCode = String(randomInt(100000, 1000000));
    const expiresAt = Date.now() + OTP_TTL_MS;
    otpMap.set(key, { code: otpCode, expiresAt, attempts: 0 });

    setTimeout(() => {
        if (otpMap.get(key)?.code === otpCode) otpMap.delete(key);
    }, OTP_TTL_MS).unref?.();
    return otpCode;
};

const verifyOtp = (email, inputOtp, purpose = 'registration') => {
    const key = otpKey(email, purpose);
    const savedOtp = otpMap.get(key);
    
    if (!savedOtp || savedOtp.expiresAt <= Date.now()) {
        otpMap.delete(key);
        return { isValid: false, message: 'Mã OTP đã hết hạn hoặc không tồn tại!' };
    }

    if (savedOtp.code !== String(inputOtp)) {
        savedOtp.attempts += 1;
        if (savedOtp.attempts >= 5) otpMap.delete(key);
        return { isValid: false, message: 'Mã OTP không chính xác!' };
    }

    otpMap.delete(key);
    return { isValid: true, message: 'Xác thực OTP thành công!' };
};

const clearOtp = (email, purpose = 'registration') => {
    otpMap.delete(otpKey(email, purpose));
};

module.exports = {
    generateOtp,
    verifyOtp,
    clearOtp
};
