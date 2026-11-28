const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('AdminNotification', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: false },
    metric_key: { type: DataTypes.STRING(40), allowNull: false },
    category: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'system' },
    url: { type: DataTypes.STRING(512), allowNull: true },
    severity: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'warning' },
    title: { type: DataTypes.STRING(160), allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    value: { type: DataTypes.FLOAT, allowNull: true },
    threshold: { type: DataTypes.FLOAT, allowNull: true },
    read_at: { type: DataTypes.DATE, allowNull: true }
}, { tableName: 'admin_notifications', timestamps: true, updatedAt: false, indexes: [{ fields: ['user_id', 'createdAt'] }, { fields: ['user_id', 'metric_key', 'createdAt'] }] });
