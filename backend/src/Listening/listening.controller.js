const Song = require('../Song/song.model');
const ListeningHistory = require('./listening-history.model');
const ListeningActivity = require('./listening-activity.model');
const PlaybackState = require('./playback-state.model');
const { Op } = require('sequelize');
const { QueryTypes } = require('sequelize');
const { randomUUID } = require('crypto');
const { sequelize } = require('../../config/database');

const SONG_FIELDS = ['id', 'title', 'artist', 'cover', 'audio_url', 'album_id', 'source_provider', 'source_video_id'];
const safeSong = (song) => {
    if (!song || typeof song !== 'object' || !song.id || !song.title) return null;
    const provider = song.provider || song.source_provider;
    const videoId = song.videoId || song.source_video_id;
    if (!song.audio_url && !(provider === 'youtube' && videoId)) return null;
    const safeData = Object.fromEntries([...SONG_FIELDS, 'total_views']
        .filter(key => key !== 'source_provider' && key !== 'source_video_id' && song[key] !== undefined)
        .map(key => [key, song[key]]));
    if (provider === 'youtube' && videoId) {
        safeData.provider = provider;
        safeData.videoId = videoId;
    }
    if (typeof song.queueEntryId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(song.queueEntryId)) {
        safeData.queueEntryId = song.queueEntryId;
    }
    return safeData;
};
const getVisibleSongs = async (ids, userId) => {
    if (!ids.length) return new Map();
    const songs = await Song.findAll({
        where: {
            id: { [Op.in]: ids },
            [Op.or]: [{ is_public: true }, { uploader_id: userId }]
        },
        attributes: [...SONG_FIELDS, 'is_public', 'uploader_id']
    });
    return new Map(songs.map(row => [row.id, safeSong(row.toJSON())]));
};

exports.getHistory = async (req, res) => {
    try {
        const rows = await ListeningHistory.findAll({
            where: { user_id: req.user.id },
            include: [{
                model: Song,
                as: 'song',
                attributes: [...SONG_FIELDS, 'total_views'],
                where: { [Op.or]: [{ is_public: true }, { uploader_id: req.user.id }] },
                required: true
            }],
            order: [['last_played_at', 'DESC']],
            limit: 100
        });
        res.json({ success: true, data: rows.map(row => ({
            ...safeSong(row.song.toJSON()), playCount: row.play_count, lastPlayedAt: row.last_played_at
        })) });
    } catch (error) {
        console.error('Get listening history error:', error);
        res.status(500).json({ success: false, message: 'Không thể tải lịch sử nghe.' });
    }
};

exports.getActivity = async (req, res) => {
    try {
        const year = Number(req.query.year);
        const month = Number(req.query.month);
        if (!Number.isInteger(year) || year < 2000 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) {
            return res.status(400).json({ success: false, message: 'Tháng thống kê không hợp lệ.' });
        }

        const monthText = String(month).padStart(2, '0');
        const startDate = `${year}-${monthText}-01`;
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const endDate = `${year}-${monthText}-${String(lastDay).padStart(2, '0')}`;
        const rows = await ListeningActivity.findAll({
            where: { user_id: req.user.id, activity_date: { [Op.between]: [startDate, endDate] } },
            attributes: ['activity_date', 'listened_seconds'],
            order: [['activity_date', 'ASC']]
        });

        res.json({ success: true, data: rows.map(row => ({ date: row.activity_date, listenedSeconds: row.listened_seconds })) });
    } catch (error) {
        console.error('Get listening activity error:', error);
        res.status(500).json({ success: false, message: 'Không thể tải lịch hoạt động.' });
    }
};

exports.recordActivity = async (req, res) => {
    try {
        const seconds = Number(req.body?.seconds);
        const activityDate = String(req.body?.date || '');
        if (!Number.isInteger(seconds) || seconds < 1 || seconds > 60) {
            return res.status(400).json({ success: false, message: 'Thời lượng nghe không hợp lệ.' });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(activityDate) || Number.isNaN(Date.parse(`${activityDate}T00:00:00Z`)) || new Date(`${activityDate}T00:00:00Z`).toISOString().slice(0, 10) !== activityDate) {
            return res.status(400).json({ success: false, message: 'Ngày hoạt động không hợp lệ.' });
        }

        await sequelize.query(
            'INSERT INTO "listening_activity" ("id", "user_id", "activity_date", "listened_seconds", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW()) ON CONFLICT ("user_id", "activity_date") DO UPDATE SET "listened_seconds" = "listening_activity"."listened_seconds" + EXCLUDED."listened_seconds", "updatedAt" = NOW()',
            { bind: [randomUUID(), req.user.id, activityDate, seconds], type: QueryTypes.INSERT }
        );
        res.json({ success: true });
    } catch (error) {
        console.error('Record listening activity error:', error);
        res.status(500).json({ success: false, message: 'Không thể lưu hoạt động nghe.' });
    }
};

exports.recordPlay = async (req, res) => {
    try {
        const songId = req.body?.songId;
        if (!songId) return res.status(400).json({ success: false, message: 'Thiếu mã bài hát.' });
        const song = await Song.findByPk(songId, { attributes: ['id', 'uploader_id', 'is_public'] });
        if (!song) return res.status(404).json({ success: false, message: 'Không tìm thấy bài hát.' });
        if (!song.is_public && song.uploader_id !== req.user.id) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy bài hát.' });
        }

        const [entry, created] = await ListeningHistory.findOrCreate({
            where: { user_id: req.user.id, song_id: songId },
            defaults: { user_id: req.user.id, song_id: songId, play_count: 1, last_played_at: new Date() }
        });
        if (!created) {
            await entry.increment('play_count');
            await entry.update({ last_played_at: new Date() });
        }
        res.status(200).json({ success: true });
    } catch (error) {
        console.error('Record listening history error:', error);
        res.status(500).json({ success: false, message: 'Không thể lưu lượt nghe.' });
    }
};

exports.getPlaybackState = async (req, res) => {
    try {
        const state = await PlaybackState.findByPk(req.user.id);
        if (!state) return res.json({ success: true, data: null });
        const storedSong = safeSong(state.current_song);
        if (!storedSong) return res.json({ success: true, data: null });
        const storedQueue = Array.isArray(state.queue) ? state.queue.map(safeSong).filter(Boolean) : [];
        const songById = await getVisibleSongs(
            [...new Set([storedSong.id, ...storedQueue.map(song => song.id)])],
            req.user.id
        );
        const song = songById.get(storedSong.id);
        if (!song) return res.json({ success: true, data: null });
        return res.json({ success: true, data: {
            song: { ...song, ...(storedSong.queueEntryId ? { queueEntryId: storedSong.queueEntryId } : {}) },
            time: state.current_time,
            queue: storedQueue.map(item => {
                const visible = songById.get(item.id);
                return visible ? { ...visible, ...(item.queueEntryId ? { queueEntryId: item.queueEntryId } : {}) } : null;
            }).filter(Boolean),
            updatedAt: state.updatedAt
        } });
    } catch (error) {
        console.error('Get playback state error:', error);
        res.status(500).json({ success: false, message: 'Không thể khôi phục tiến trình nghe.' });
    }
};

exports.savePlaybackState = async (req, res) => {
    try {
        const requestedSong = safeSong(req.body?.song);
        const currentTime = Number(req.body?.time);
        const queueInput = Array.isArray(req.body?.queue) ? req.body.queue.slice(0, 500) : [];
        const requestedQueue = queueInput.map(safeSong).filter(Boolean);
        if (!requestedSong) return res.status(400).json({ success: false, message: 'Thông tin bài hát không hợp lệ.' });
        if (!Number.isFinite(currentTime) || currentTime < 0 || currentTime > 24 * 60 * 60) {
            return res.status(400).json({ success: false, message: 'Thời gian phát không hợp lệ.' });
        }
        const ids = [...new Set([requestedSong.id, ...requestedQueue.map(item => item.id)])];
        const songById = await getVisibleSongs(ids, req.user.id);
        const song = songById.get(requestedSong.id);
        if (!song) return res.status(404).json({ success: false, message: 'Không tìm thấy bài hát.' });
        const queue = requestedQueue.map(item => {
            const visible = songById.get(item.id);
            return visible ? { ...visible, ...(item.queueEntryId ? { queueEntryId: item.queueEntryId } : {}) } : null;
        }).filter(Boolean);
        const currentSong = { ...song, ...(requestedSong.queueEntryId ? { queueEntryId: requestedSong.queueEntryId } : {}) };
        await PlaybackState.upsert({ user_id: req.user.id, current_song: currentSong, current_time: currentTime, queue });
        res.json({ success: true });
    } catch (error) {
        console.error('Save playback state error:', error);
        res.status(500).json({ success: false, message: 'Không thể lưu tiến trình nghe.' });
    }
};

exports.clearHistory = async (req, res) => {
    try {
        const songId = req.params.songId;
        await ListeningHistory.destroy({ where: { user_id: req.user.id, ...(songId ? { song_id: songId } : {}) } });
        res.json({ success: true });
    } catch (error) {
        console.error('Clear listening history error:', error);
        res.status(500).json({ success: false, message: 'Không thể xóa lịch sử nghe.' });
    }
};
