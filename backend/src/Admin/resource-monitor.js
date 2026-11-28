const os = require('os');
const { Op } = require('sequelize');
const { sequelize } = require('../../config/database');
const User = require('../User/user.model');
const AdminNotification = require('./admin-notification.model');
const SystemMetric = require('./system-metric.model');

let previousCpu = null;
const CPU_LIMIT = 85;
const MEMORY_LIMIT = 90;
const NOTIFICATION_COOLDOWN_MS = 30 * 60 * 1000;

const readCpuTimes = () => os.cpus().reduce((result, cpu) => {
    for (const [key, value] of Object.entries(cpu.times)) result[key] = (result[key] || 0) + value;
    return result;
}, {});

const sampleCpu = () => {
    const current = readCpuTimes();
    if (!previousCpu) { previousCpu = current; return null; }
    const total = Object.keys(current).reduce((sum, key) => sum + current[key] - previousCpu[key], 0);
    const idle = current.idle - previousCpu.idle;
    previousCpu = current;
    return total > 0 ? Number(((1 - idle / total) * 100).toFixed(1)) : null;
};

const createAlerts = async (alerts) => {
    if (!alerts.length) return;
    const admins = await User.findAll({ where: { role: { [Op.in]: ['admin', 'super_admin'] } }, attributes: ['id'] });
    const since = new Date(Date.now() - NOTIFICATION_COOLDOWN_MS);
    for (const admin of admins) {
        for (const alert of alerts) {
            const recent = await AdminNotification.findOne({ where: { user_id: admin.id, metric_key: alert.metric_key, createdAt: { [Op.gte]: since } }, attributes: ['id'] });
            if (!recent) await AdminNotification.create({ user_id: admin.id, ...alert });
        }
    }
};

const sampleResources = async () => {
    try {
        const cpuPercent = sampleCpu();
        const totalMemory = os.totalmem();
        const usedMemory = totalMemory - os.freemem();
        const memoryPercent = totalMemory ? Number((usedMemory * 100 / totalMemory).toFixed(1)) : 0;
        const db = await sequelize.query('SELECT pg_database_size(current_database())::bigint AS size_bytes, (SELECT xact_commit FROM pg_stat_database WHERE datname = current_database())::bigint AS commits, (SELECT blks_hit FROM pg_stat_database WHERE datname = current_database())::bigint AS cache_hits, (SELECT blks_read FROM pg_stat_database WHERE datname = current_database())::bigint AS disk_reads', { type: sequelize.QueryTypes.SELECT, plain: true });
        const cacheTotal = Number(db.cache_hits || 0) + Number(db.disk_reads || 0);
        const cacheHitPercent = cacheTotal ? Number((Number(db.cache_hits) * 100 / cacheTotal).toFixed(1)) : null;
        await SystemMetric.create({ cpu_percent: cpuPercent, memory_used_bytes: usedMemory, memory_total_bytes: totalMemory, database_size_bytes: Number(db.size_bytes), database_cache_hit_percent: cacheHitPercent, database_commits: Number(db.commits || 0) });
        const alerts = [];
        if (cpuPercent !== null && cpuPercent >= CPU_LIMIT) alerts.push({ metric_key: 'cpu', severity: 'critical', title: 'CPU máy chủ đang quá tải', message: `CPU đạt ${cpuPercent}%, vượt ngưỡng cảnh báo ${CPU_LIMIT}%.`, value: cpuPercent, threshold: CPU_LIMIT });
        if (memoryPercent >= MEMORY_LIMIT) alerts.push({ metric_key: 'memory', severity: 'critical', title: 'RAM máy chủ đang gần đầy', message: `RAM đã sử dụng ${memoryPercent}%, vượt ngưỡng cảnh báo ${MEMORY_LIMIT}%.`, value: memoryPercent, threshold: MEMORY_LIMIT });
        if (cacheHitPercent !== null && cacheHitPercent < 80) alerts.push({ metric_key: 'database_cache', severity: 'warning', title: 'Cache database giảm', message: `Tỷ lệ cache hit PostgreSQL còn ${cacheHitPercent}%, thấp hơn ngưỡng 80%.`, value: cacheHitPercent, threshold: 80 });
        await createAlerts(alerts);
    } catch (error) {
        console.error('Resource monitor error:', error);
    }
};

exports.startResourceMonitor = () => {
    sampleResources();
    const timer = setInterval(sampleResources, 60 * 1000);
    timer.unref?.();
};
