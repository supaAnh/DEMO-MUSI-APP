const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isStringWithin = (value, { min = 0, max = Infinity, trim = false } = {}) => {
    if (typeof value !== 'string') return false;
    const candidate = trim ? value.trim() : value;
    return candidate.length >= min && candidate.length <= max && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(candidate);
};

const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const isValidEmail = value => isStringWithin(value, { min: 3, max: 254, trim: true }) && EMAIL_PATTERN.test(value.trim());
const isValidUsername = value => isStringWithin(value, { min: 2, max: 50, trim: true }) && USERNAME_PATTERN.test(value.trim());
const isValidPassword = (value, { min = 8, max = 128 } = {}) => isStringWithin(value, { min, max });
const isUuid = value => typeof value === 'string' && UUID_PATTERN.test(value);

module.exports = { isStringWithin, normalizeEmail, isValidEmail, isValidUsername, isValidPassword, isUuid };
