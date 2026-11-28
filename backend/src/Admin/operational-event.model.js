const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('OperationalEvent', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: true },
    event_type: { type: DataTypes.ENUM('upload_failure', 'playback_failure'), allowNull: false },
    target_id: { type: DataTypes.UUID, allowNull: true },
    error_code: { type: DataTypes.STRING(80), allowNull: true },
    details: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} }
}, { tableName: 'operational_events', updatedAt: false, indexes: [{ fields: ['event_type', 'createdAt'] }] });
