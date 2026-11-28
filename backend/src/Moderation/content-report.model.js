const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('ContentReport', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    reporter_id: { type: DataTypes.UUID, allowNull: false },
    target_type: { type: DataTypes.ENUM('song', 'album', 'playlist'), allowNull: false },
    target_id: { type: DataTypes.UUID, allowNull: false },
    category: { type: DataTypes.ENUM('copyright', 'inappropriate', 'spam', 'other'), allowNull: false },
    description: { type: DataTypes.STRING(1200), allowNull: true },
    visibility_before_review: { type: DataTypes.BOOLEAN, allowNull: true },
    status: { type: DataTypes.ENUM('open', 'resolved', 'dismissed'), allowNull: false, defaultValue: 'open' },
    resolution_reason: { type: DataTypes.STRING(1200), allowNull: true },
    reviewed_by: { type: DataTypes.UUID, allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true }
}, { tableName: 'content_reports', indexes: [{ fields: ['status', 'createdAt'] }, { fields: ['target_type', 'target_id'] }] });
