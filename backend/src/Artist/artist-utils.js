const normalizeArtistName = value => String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 140);

const getArtistKey = value => normalizeArtistName(value)
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

module.exports = { normalizeArtistName, getArtistKey };
