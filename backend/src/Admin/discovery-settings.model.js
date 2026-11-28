const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('DiscoverySettings', {
    id: { type: DataTypes.INTEGER, primaryKey: true, defaultValue: 1 },
    featured_type: { type: DataTypes.STRING(20), allowNull: true },
    featured_id: { type: DataTypes.UUID, allowNull: true },
    show_libraries: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    show_popular_songs: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    item_limit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 12 }
}, { tableName: 'discovery_settings', timestamps: true });
