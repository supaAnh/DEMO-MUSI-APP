const getShareCode = (id) => String(id || '')
    .replace(/-/g, '')
    .slice(0, 8)
    .toUpperCase();

module.exports = { getShareCode };
