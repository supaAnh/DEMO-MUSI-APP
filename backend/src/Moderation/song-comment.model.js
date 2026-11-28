const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('SongComment', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    song_id: { type: DataTypes.UUID, allowNull: false },
    user_id: { type: DataTypes.UUID, allowNull: false },
    body: { type: DataTypes.STRING(1200), allowNull: false },
    deleted_at: { type: DataTypes.DATE, allowNull: true }
}, { tableName: 'song_comments', indexes: [{ fields: ['song_id', 'createdAt'] }, { fields: ['user_id'] }] });
