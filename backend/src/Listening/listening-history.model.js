const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const ListeningHistory = sequelize.define('ListeningHistory', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: false },
    song_id: { type: DataTypes.UUID, allowNull: false },
    play_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    last_played_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
    tableName: 'listening_history',
    indexes: [
        { unique: true, fields: ['user_id', 'song_id'] },
        { fields: ['user_id', 'last_played_at'] }
    ]
});

module.exports = ListeningHistory;
