const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('SystemMetric', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    cpu_percent: { type: DataTypes.FLOAT, allowNull: true },
    memory_used_bytes: { type: DataTypes.BIGINT, allowNull: false },
    memory_total_bytes: { type: DataTypes.BIGINT, allowNull: false },
    database_size_bytes: { type: DataTypes.BIGINT, allowNull: false },
    database_cache_hit_percent: { type: DataTypes.FLOAT, allowNull: true },
    database_commits: { type: DataTypes.BIGINT, allowNull: false }
}, { tableName: 'system_metric_snapshots', updatedAt: false });
