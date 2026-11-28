const { createHash } = require('crypto');
const cache = require('../../config/redis');

const hashRateLimitIdentity = value => createHash('sha256').update(String(value || 'unknown')).digest('hex');

const getClientIp = req => req.ip || req.socket?.remoteAddress || 'unknown';

const createRateLimiter = ({
    limit,
    windowSeconds,
    keyPrefix,
    keyGenerator = getClientIp,
    store = cache,
    message = 'Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau.',
    skipOptions = true
}) => {
    if (!Number.isInteger(limit) || limit < 1) throw new TypeError('Rate limit must be a positive integer.');
    if (!Number.isInteger(windowSeconds) || windowSeconds < 1) throw new TypeError('Rate limit window must be a positive integer.');
    if (!keyPrefix) throw new TypeError('Rate limit key prefix is required.');

    return async (req, res, next) => {
        if (skipOptions && req.method === 'OPTIONS') return next();

        try {
            const identity = keyGenerator(req) || getClientIp(req);
            const key = `rl:v1:${keyPrefix}:${hashRateLimitIdentity(identity)}`;
            const result = await store.consumeFixedWindow(key, limit, windowSeconds);
            const retryAfter = Math.max(1, Number(result.retryAfter) || windowSeconds);
            const remaining = Math.max(0, limit - Number(result.count || 0));

            res.setHeader('RateLimit-Policy', `${limit};w=${windowSeconds}`);
            res.setHeader('RateLimit-Limit', String(limit));
            res.setHeader('RateLimit-Remaining', String(remaining));
            res.setHeader('RateLimit-Reset', String(retryAfter));

            if (!result.allowed) {
                res.setHeader('Retry-After', String(retryAfter));
                return res.status(429).json({
                    success: false,
                    code: 'RATE_LIMITED',
                    error: message,
                    message,
                    retryAfter
                });
            }

            return next();
        } catch (error) {
            // Keep the API available if a cache adapter unexpectedly fails. The cache
            // adapter itself falls back to memory when Redis is unavailable.
            console.error('Rate limit check failed:', error.message);
            return next();
        }
    };
};

const positiveInteger = (name, fallback, maximum) => {
    const value = Number.parseInt(process.env[name], 10);
    return Number.isInteger(value) && value > 0 ? Math.min(value, maximum) : fallback;
};

const userOrIp = req => req.user?.id ? `user:${req.user.id}` : `ip:${getClientIp(req)}`;
const authIdentity = req => {
    const body = req.body || {};
    const identifier = body.identifier || body.email || body.username;
    return identifier ? `account:${String(identifier).trim().toLowerCase()}` : userOrIp(req);
};

const apiRateLimit = createRateLimiter({
    limit: positiveInteger('API_RATE_LIMIT_MAX', 900, 100000),
    windowSeconds: positiveInteger('API_RATE_LIMIT_WINDOW_SECONDS', 900, 86400),
    keyPrefix: 'api'
});

const authIpRateLimit = createRateLimiter({
    limit: positiveInteger('AUTH_RATE_LIMIT_IP_MAX', 30, 10000),
    windowSeconds: positiveInteger('AUTH_RATE_LIMIT_WINDOW_SECONDS', 900, 86400),
    keyPrefix: 'auth:ip',
    message: 'Bạn đã thử xác thực quá nhiều lần. Vui lòng đợi trước khi thử lại.'
});

const authIdentityRateLimit = createRateLimiter({
    limit: positiveInteger('AUTH_RATE_LIMIT_ACCOUNT_MAX', 10, 1000),
    windowSeconds: positiveInteger('AUTH_RATE_LIMIT_WINDOW_SECONDS', 900, 86400),
    keyPrefix: 'auth:account',
    keyGenerator: authIdentity,
    message: 'Tài khoản này đã có quá nhiều lần thử xác thực. Vui lòng đợi trước khi thử lại.'
});

const otpIpRateLimit = createRateLimiter({
    limit: positiveInteger('OTP_RATE_LIMIT_IP_MAX', 20, 10000),
    windowSeconds: positiveInteger('OTP_RATE_LIMIT_WINDOW_SECONDS', 3600, 86400),
    keyPrefix: 'otp:ip',
    message: 'Bạn đã yêu cầu quá nhiều mã xác nhận. Vui lòng thử lại sau.'
});

const otpIdentityRateLimit = createRateLimiter({
    limit: positiveInteger('OTP_RATE_LIMIT_ACCOUNT_MAX', 5, 1000),
    windowSeconds: positiveInteger('OTP_RATE_LIMIT_WINDOW_SECONDS', 3600, 86400),
    keyPrefix: 'otp:account',
    keyGenerator: authIdentity,
    message: 'Email này đã yêu cầu quá nhiều mã xác nhận. Vui lòng thử lại sau.'
});

const searchRateLimit = createRateLimiter({
    limit: positiveInteger('SEARCH_RATE_LIMIT_MAX', 120, 10000),
    windowSeconds: positiveInteger('SEARCH_RATE_LIMIT_WINDOW_SECONDS', 60, 3600),
    keyPrefix: 'search',
    keyGenerator: userOrIp,
    message: 'Bạn đang tìm kiếm quá nhanh. Vui lòng chờ một chút rồi thử lại.'
});

const uploadRateLimit = createRateLimiter({
    limit: positiveInteger('UPLOAD_RATE_LIMIT_MAX', 30, 1000),
    windowSeconds: positiveInteger('UPLOAD_RATE_LIMIT_WINDOW_SECONDS', 3600, 86400),
    keyPrefix: 'upload:user',
    keyGenerator: userOrIp,
    message: 'Bạn đã tải lên quá nhiều lần. Vui lòng thử lại sau.'
});

const youtubeImportRateLimit = createRateLimiter({
    limit: positiveInteger('YOUTUBE_IMPORT_RATE_LIMIT_MAX', 20, 1000),
    windowSeconds: positiveInteger('YOUTUBE_IMPORT_RATE_LIMIT_WINDOW_SECONDS', 3600, 86400),
    keyPrefix: 'youtube:import:user',
    keyGenerator: userOrIp,
    message: 'Bạn đã nhập quá nhiều nội dung YouTube. Vui lòng thử lại sau.'
});

module.exports = {
    createRateLimiter,
    hashRateLimitIdentity,
    getClientIp,
    userOrIp,
    apiRateLimit,
    authIpRateLimit,
    authIdentityRateLimit,
    otpIpRateLimit,
    otpIdentityRateLimit,
    searchRateLimit,
    uploadRateLimit,
    youtubeImportRateLimit
};
