const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

// Do not blacklist SQL punctuation: it is valid in passwords and user text.
export const checkInputValue = (value, { maxLength = Infinity } = {}) => (
    typeof value === 'string' && value.length <= maxLength && !CONTROL_CHARACTERS.test(value)
);

export const isValidUsername = value => typeof value === 'string' &&
    value.trim().length >= 2 && value.trim().length <= 50 && /^[A-Za-z0-9._-]+$/.test(value.trim());

export const isValidEmail = value => typeof value === 'string' && value.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const isValidPassword = value => typeof value === 'string' && value.length >= 8 && value.length <= 128;
