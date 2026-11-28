const { Op } = require('sequelize');
const os = require('os');
const User = require('../User/user.model');
const Song = require('../Song/song.model');
const Album = require('../Album/album.model');
const Playlist = require('../Playlist/playlist.model');
const LibraryItem = require('../Library/library.model');
const AdminLog = require('./admin-log.model');
const SystemMetric = require('./system-metric.model');
const { sequelize } = require('../../config/database');
const DiscoverySettings = require('./discovery-settings.model');
const AdminNotification = require('./admin-notification.model');
const OperationalEvent = require('./operational-event.model');
const cache = require('../../config/redis');
const recordAdminAction = (actorId, action, targetType, targetId, details = {}) => AdminLog.create({ actor_id: actorId, action, target_type: targetType, target_id: String(targetId || ''), details });
const readCpuTimes = () => os.cpus().reduce((result, cpu) => {
    for (const [key, value] of Object.entries(cpu.times)) result[key] = (result[key] || 0) + value;
    return result;
}, {});
const sampleCpuLoad = async () => {
    const before = readCpuTimes();
    await new Promise(resolve => setTimeout(resolve, 120));
    const after = readCpuTimes();
    const total = Object.keys(after).reduce((sum, key) => sum + after[key] - before[key], 0);
    const idle = after.idle - before.idle;
    return total > 0 ? Number(((1 - idle / total) * 100).toFixed(1)) : null;
};

exports.getOverview = async (req, res) => {
    try {
        const to = req.query.to ? new Date(req.query.to) : new Date();
        const from = req.query.from ? new Date(req.query.from) : new Date(to.getTime() - 29 * 86400000);
        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return res.status(400).json({ message: 'Khoảng ngày không hợp lệ.' });
        const dateWhere = { createdAt: { [Op.gte]: from, [Op.lte]: to } };
        const [users, songs, albums, playlists, newUsers, newSongs, newAlbums, newPlaylists, privateSongs, privateAlbums, privatePlaylists, latestUsers, latestSongs, activityRows] = await Promise.all([
            User.count(), Song.count(), Album.count(), Playlist.count(),
            User.count({ where: dateWhere }), Song.count({ where: dateWhere }), Album.count({ where: dateWhere }), Playlist.count({ where: dateWhere }),
            Song.count({ where: { is_public: false } }), Album.count({ where: { is_public: false } }), Playlist.count({ where: { is_public: false } }),
            User.findAll({ where: dateWhere, attributes: ['id', 'username', 'email', 'role', 'createdAt'], order: [['createdAt', 'DESC']], limit: 8 }),
            Song.findAll({ where: dateWhere, attributes: ['id', 'title', 'artist', 'is_public', 'total_views', 'createdAt'], order: [['createdAt', 'DESC']], limit: 8 }),
            sequelize.query('SELECT date_trunc(:bucket, "createdAt") AS day, count(*)::int AS count FROM users WHERE "createdAt" BETWEEN :from AND :to GROUP BY day ORDER BY day', { replacements: { from, to, bucket: to - from <= 48 * 3600000 ? 'hour' : 'day' }, type: sequelize.QueryTypes.SELECT })
        ]);
        const [totalViews, operationalRows] = await Promise.all([
            Song.sum('total_views'),
            OperationalEvent.findAll({ attributes: ['event_type', [sequelize.fn('COUNT', sequelize.col('id')), 'count']], where: dateWhere, group: ['event_type'], raw: true })
        ]);
        const operationalEvents = { uploadFailures: 0, playbackFailures: 0 };
        operationalRows.forEach(row => {
            if (row.event_type === 'upload_failure') operationalEvents.uploadFailures = Number(row.count);
            if (row.event_type === 'playback_failure') operationalEvents.playbackFailures = Number(row.count);
        });
        const dbMetrics = await sequelize.query('SELECT pg_database_size(current_database())::bigint AS size_bytes, (SELECT xact_commit FROM pg_stat_database WHERE datname = current_database())::bigint AS commits, (SELECT blks_hit FROM pg_stat_database WHERE datname = current_database())::bigint AS cache_hits, (SELECT blks_read FROM pg_stat_database WHERE datname = current_database())::bigint AS disk_reads', { type: sequelize.QueryTypes.SELECT, plain: true });
        const cacheTotal = Number(dbMetrics.cache_hits || 0) + Number(dbMetrics.disk_reads || 0);
        const database = { sizeBytes: Number(dbMetrics.size_bytes), commits: Number(dbMetrics.commits), cacheHitPercent: cacheTotal ? Number((Number(dbMetrics.cache_hits) * 100 / cacheTotal).toFixed(2)) : null };
        const cpuLoadPercent = await sampleCpuLoad();
        const server = { cpuCores: os.cpus().length, cpuLoadPercent, memoryTotalBytes: os.totalmem(), memoryUsedBytes: os.totalmem() - os.freemem(), uptimeSeconds: os.uptime(), processUptimeSeconds: process.uptime(), platform: `${os.type()} ${os.release()}` };
        const snapshot = await SystemMetric.create({ cpu_percent: server.cpuLoadPercent, memory_used_bytes: server.memoryUsedBytes, memory_total_bytes: server.memoryTotalBytes, database_size_bytes: database.sizeBytes, database_cache_hit_percent: database.cacheHitPercent, database_commits: database.commits });
        const metricBucket = to - from > 24 * 60 * 60 * 1000 ? 'hour' : 'minute';
        const performanceHistory = await sequelize.query('SELECT MIN(id::text) AS id, date_trunc(:bucket, "createdAt") AS "createdAt", AVG(cpu_percent)::float AS cpu_percent, AVG(memory_used_bytes)::bigint AS memory_used_bytes, AVG(memory_total_bytes)::bigint AS memory_total_bytes, AVG(database_size_bytes)::bigint AS database_size_bytes, AVG(database_cache_hit_percent)::float AS database_cache_hit_percent, AVG(database_commits)::bigint AS database_commits FROM system_metric_snapshots WHERE "createdAt" BETWEEN :from AND :to GROUP BY 2 ORDER BY 2', { replacements: { from, to, bucket: metricBucket }, type: sequelize.QueryTypes.SELECT });
        const auditLogs = await AdminLog.findAll({ where: dateWhere, order: [['createdAt', 'DESC']], limit: 100 });
        const integrations = [
            { name: 'PostgreSQL', configured: Boolean(process.env.POSTGRESQL_URL) },
            { name: 'Redis', configured: Boolean(process.env.REDIS_URL || process.env.REDIS_HOST) },
            { name: 'Cloudinary', configured: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY) },
            { name: 'Google OAuth', configured: Boolean(process.env.GOOGLE_CLIENT_ID) },
            { name: 'Facebook OAuth', configured: Boolean(process.env.FACEBOOK_APP_ID) },
            { name: 'Email', configured: Boolean(process.env.EMAIL_USER || process.env.EMAIL) }
        ].map(service => ({ ...service, status: service.configured ? 'configured' : 'missing' }));
        return res.json({ success: true, data: { period: { from, to }, totals: { users, songs, albums, playlists, totalViews, newUsers, newSongs, newAlbums, newPlaylists, privateContent: privateSongs + privateAlbums + privatePlaylists, ...operationalEvents }, latestUsers, latestSongs, activity: activityRows, database, server, performanceHistory, auditLogs, integrations, generatedAt: snapshot.createdAt } });
    } catch (error) {
        console.error('Admin overview error:', error);
        return res.status(500).json({ message: 'Không thể tải dashboard quản trị.' });
    }
};

exports.getNotifications = async (req, res) => {
    try {
        const notifications = await AdminNotification.findAll({ where: { user_id: req.user.id }, order: [['createdAt', 'DESC']], limit: 50 });
        res.json({ success: true, data: notifications });
    } catch (error) {
        console.error('Admin notifications error:', error);
        res.status(500).json({ message: 'Không thể tải thông báo.' });
    }
};

exports.markNotificationRead = async (req, res) => {
    try {
        const where = { id: req.params.id, user_id: req.user.id };
        const [updated] = await AdminNotification.update({ read_at: new Date() }, { where });
        if (!updated) return res.status(404).json({ message: 'Không tìm thấy thông báo.' });
        res.json({ success: true });
    } catch (error) {
        console.error('Mark notification read error:', error);
        res.status(500).json({ message: 'Không thể cập nhật thông báo.' });
    }
};

exports.markAllNotificationsRead = async (req, res) => {
    try {
        await AdminNotification.update({ read_at: new Date() }, { where: { user_id: req.user.id, read_at: null } });
        res.json({ success: true });
    } catch (error) {
        console.error('Mark all notifications read error:', error);
        res.status(500).json({ message: 'Không thể cập nhật thông báo.' });
    }
};

exports.getUsers = async (req, res) => {
    try {
        const q = (req.query.q || '').trim();
        const where = q ? { [Op.or]: [{ username: { [Op.iLike]: `%${q}%` } }, { email: { [Op.iLike]: `%${q}%` } }] } : {};
        const users = await User.findAll({ where, attributes: ['id', 'username', 'email', 'role', 'createdAt'], order: [['createdAt', 'DESC']], limit: 100 });
        res.json({ success: true, data: users });
    } catch (error) {
        console.error('Admin user list error:', error);
        res.status(500).json({ message: 'Không thể tải danh sách user.' });
    }
};

exports.updateUserRole = async (req, res) => {
    try {
        if (req.admin.role !== 'super_admin') return res.status(403).json({ message: 'Chỉ super admin được thay đổi role.' });
        const { role } = req.body;
        if (!['user', 'member', 'moderator', 'admin', 'super_admin'].includes(role)) return res.status(400).json({ message: 'Role không hợp lệ.' });
        if (req.params.id === req.admin.id && role !== 'super_admin') return res.status(400).json({ message: 'Không thể tự hạ quyền của chính mình.' });
        const user = await User.findByPk(req.params.id);
        if (!user) return res.status(404).json({ message: 'Không tìm thấy user.' });
        user.role = role;
        await user.save();
        await recordAdminAction(req.admin.id, 'user.role.update', 'user', user.id, { role });
        res.json({ success: true, data: { id: user.id, role: user.role } });
    } catch (error) {
        console.error('Admin role update error:', error);
        res.status(500).json({ message: 'Không thể cập nhật role.' });
    }
};

exports.getContent = async (req, res) => {
    try {
        const { q = '', artist = '', minDuration, maxDuration, minViews, from, sort = 'newest' } = req.query;
        const songWhere = {};
        if (String(q).trim()) songWhere.title = { [Op.iLike]: `%${String(q).trim().slice(0, 100)}%` };
        if (String(artist).trim()) songWhere.artist = { [Op.iLike]: `%${String(artist).trim().slice(0, 100)}%` };
        const duration = {};
        if (Number.isFinite(Number(minDuration)) && String(minDuration) !== '') duration[Op.gte] = Number(minDuration);
        if (Number.isFinite(Number(maxDuration)) && String(maxDuration) !== '') duration[Op.lte] = Number(maxDuration);
        if (Object.keys(duration).length) songWhere.duration_seconds = duration;
        if (Number.isFinite(Number(minViews)) && String(minViews) !== '') songWhere.total_views = { [Op.gte]: Number(minViews) };
        if (from && !Number.isNaN(new Date(from).getTime())) songWhere.createdAt = { [Op.gte]: new Date(from) };
        const order = sort === 'views' ? [['total_views', 'DESC']] : sort === 'duration' ? [['duration_seconds', 'DESC']] : [['createdAt', 'DESC']];
        const [songs, albums, playlists] = await Promise.all([
            Song.findAll({ where: songWhere, attributes: ['id', 'title', 'artist', 'duration_seconds', 'is_public', 'total_views', 'createdAt'], order, limit: 200 }),
            Album.findAll({ attributes: ['id', 'title', 'user_id', 'is_public', 'createdAt'], order: [['createdAt', 'DESC']], limit: 100 }),
            Playlist.findAll({ attributes: ['id', 'title', 'user_id', 'is_public', 'createdAt'], order: [['createdAt', 'DESC']], limit: 100 })
        ]);
        res.json({ success: true, data: { songs, albums, playlists } });
    } catch (error) {
        console.error('Admin content list error:', error);
        res.status(500).json({ message: 'Không thể tải danh sách nội dung.' });
    }
};

exports.setContentVisibility = async (req, res) => {
    try {
        const { type, id } = req.params;
        const Model = type === 'song' ? Song : type === 'album' ? Album : type === 'playlist' ? Playlist : null;
        if (!Model) return res.status(400).json({ message: 'Loại nội dung không hợp lệ.' });
        const item = await Model.findByPk(id);
        if (!item) return res.status(404).json({ message: 'Không tìm thấy nội dung.' });
        item.is_public = Boolean(req.body.isPublic);
        await item.save();
        await Promise.all(['search', 'library', 'playlist_detail', 'album_detail', 'my_albums'].map(prefix => cache.invalidateByPrefix(prefix)));
        await recordAdminAction(req.admin.id, `content.${item.is_public ? 'publish' : 'hide'}`, type, id, { title: item.title });
        res.json({ success: true, data: { id, type, isPublic: item.is_public } });
    } catch (error) {
        console.error('Admin content visibility error:', error);
        res.status(500).json({ message: 'Không thể cập nhật trạng thái nội dung.' });
    }
};

exports.getDiscoverySettings = async (req, res) => {
    try {
        const [settings] = await DiscoverySettings.findOrCreate({ where: { id: 1 }, defaults: { id: 1 } });
        return res.json({ success: true, data: settings });
    } catch (error) {
        console.error('Get discovery settings error:', error);
        return res.status(500).json({ message: 'Không thể tải cấu hình Khám phá.' });
    }
};

exports.updateDiscoverySettings = async (req, res) => {
    try {
        const { featuredType = null, featuredId = null, showLibraries = true, showPopularSongs = true, itemLimit = 12 } = req.body;
        if (featuredType && !['album', 'playlist'].includes(featuredType)) return res.status(400).json({ message: 'Loại nội dung nổi bật không hợp lệ.' });
        if (!Number.isInteger(Number(itemLimit)) || Number(itemLimit) < 4 || Number(itemLimit) > 30) return res.status(400).json({ message: 'Số lượng mục hiển thị phải từ 4 đến 30.' });
        if ((featuredType && !featuredId) || (!featuredType && featuredId)) return res.status(400).json({ message: 'Vui lòng chọn đồng thời loại và nội dung nổi bật.' });
        if (featuredId) {
            const Model = featuredType === 'album' ? Album : Playlist;
            const item = await Model.findOne({ where: { id: featuredId, [Op.or]: [{ is_public: true }, { is_public: null }] } });
            if (!item) return res.status(404).json({ message: 'Nội dung nổi bật không tồn tại hoặc không công khai.' });
        }
        const [settings] = await DiscoverySettings.findOrCreate({ where: { id: 1 }, defaults: { id: 1 } });
        settings.featured_type = featuredType;
        settings.featured_id = featuredId;
        settings.show_libraries = Boolean(showLibraries);
        settings.show_popular_songs = Boolean(showPopularSongs);
        settings.item_limit = Number(itemLimit);
        await settings.save();
        await recordAdminAction(req.admin.id, 'discovery.settings.update', 'discovery', 1, { featuredType, featuredId, showLibraries, showPopularSongs, itemLimit: Number(itemLimit) });
        return res.json({ success: true, data: settings });
    } catch (error) {
        console.error('Update discovery settings error:', error);
        return res.status(500).json({ message: 'Không thể lưu cấu hình Khám phá.' });
    }
};
