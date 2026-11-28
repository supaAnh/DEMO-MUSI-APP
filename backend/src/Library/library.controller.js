const { Op } = require('sequelize');
const LibraryItem = require('./library.model');
const Playlist = require('../Playlist/playlist.model');
const Album = require('../Album/album.model');
const PlaylistCollaborator = require('../Playlist/playlist-collaborator.model');
const cache = require('../../config/redis');

const libraryKey = (userId) => `library:${userId}`;
let libraryTableReady;

const ensureLibraryTable = async () => {
    if (!libraryTableReady) {
        libraryTableReady = LibraryItem.sync().catch(error => {
            libraryTableReady = null;
            throw error;
        });
    }
    return libraryTableReady;
};

exports.recordAccess = async (req, res) => {
    try {
        await ensureLibraryTable();
        const { type, id } = req.body;
        if (!['playlist', 'album'].includes(type) || !id) {
            return res.status(400).json({ message: 'Thông tin Playlist/Album không hợp lệ!' });
        }

        const Model = type === 'album' ? Album : Playlist;
        const item = await Model.findByPk(id);
        if (!item) return res.status(404).json({ message: 'Không tìm thấy Playlist/Album!' });

        const isCollaborator = type === 'playlist' && item.user_id !== req.user.id && await PlaylistCollaborator.findOne({
            where: { playlist_id: item.id, user_id: req.user.id, status: 'active' },
            attributes: ['id']
        });
        if (item.user_id !== req.user.id && item.is_public === false && !isCollaborator) {
            return res.status(403).json({ message: 'Playlist/Album này đang ở chế độ riêng tư!' });
        }

        const [entry] = await LibraryItem.findOrCreate({
            where: { user_id: req.user.id, item_id: id, item_type: type },
            defaults: { is_hidden: false, last_accessed: new Date() }
        });
        entry.is_hidden = false;
        entry.last_accessed = new Date();
        await entry.save();
        await cache.del(libraryKey(req.user.id));

        return res.json({ success: true });
    } catch (error) {
        console.error('Error recording library access:', error);
        return res.status(500).json({ message: 'Lỗi server! recordAccess' });
    }
};

exports.removeFromLibrary = async (req, res) => {
    try {
        await ensureLibraryTable();
        const { type, id } = req.params;
        if (!['playlist', 'album'].includes(type) || !id) {
            return res.status(400).json({ message: 'Thông tin Playlist/Album không hợp lệ!' });
        }

        const [entry] = await LibraryItem.findOrCreate({
            where: { user_id: req.user.id, item_id: id, item_type: type },
            defaults: { is_hidden: true, last_accessed: new Date() }
        });
        entry.is_hidden = true;
        entry.is_saved = false;
        await entry.save();
        await cache.del(libraryKey(req.user.id));

        return res.json({ success: true, message: 'Đã xóa khỏi thư viện hiển thị' });
    } catch (error) {
        console.error('Error removing library item:', error);
        return res.status(500).json({ message: 'Lỗi server! removeFromLibrary' });
    }
};

exports.savePublicPlaylist = async (req, res) => {
    try {
        await ensureLibraryTable();
        const playlist = await Playlist.findByPk(req.params.id, { attributes: ['id', 'is_public'] });
        if (!playlist || playlist.is_public === false) {
            return res.status(404).json({ message: 'Không tìm thấy playlist công khai.' });
        }

        const [entry] = await LibraryItem.findOrCreate({
            where: { user_id: req.user.id, item_id: playlist.id, item_type: 'playlist' },
            defaults: { is_hidden: false, is_saved: true, last_accessed: new Date() }
        });
        entry.is_saved = true;
        entry.is_hidden = false;
        entry.last_accessed = new Date();
        await entry.save();
        await cache.del(libraryKey(req.user.id));
        return res.json({ success: true, data: { playlistId: playlist.id, isSaved: true } });
    } catch (error) {
        console.error('Error saving playlist:', error);
        return res.status(500).json({ message: 'Không thể lưu playlist.' });
    }
};

exports.unsavePublicPlaylist = async (req, res) => {
    try {
        await ensureLibraryTable();
        const entry = await LibraryItem.findOne({ where: { user_id: req.user.id, item_id: req.params.id, item_type: 'playlist' } });
        if (entry) {
            entry.is_saved = false;
            if (entry.is_hidden) await entry.destroy();
            else await entry.save();
        }
        await cache.del(libraryKey(req.user.id));
        return res.json({ success: true, data: { playlistId: req.params.id, isSaved: false } });
    } catch (error) {
        console.error('Error removing saved playlist:', error);
        return res.status(500).json({ message: 'Không thể bỏ lưu playlist.' });
    }
};
