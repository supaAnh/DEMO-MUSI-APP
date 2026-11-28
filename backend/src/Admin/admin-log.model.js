const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('AdminLog', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    actor_id: { type: DataTypes.UUID, allowNull: false },
    action: { type: DataTypes.STRING(80), allowNull: false },
    target_type: { type: DataTypes.STRING(40), allowNull: true },
    target_id: { type: DataTypes.STRING(100), allowNull: true },
    details: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} }
}, { tableName: 'admin_audit_logs', timestamps: true, updatedAt: false });
