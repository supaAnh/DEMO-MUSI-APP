const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const PlaybackState = sequelize.define('PlaybackState', {
    user_id: { type: DataTypes.UUID, primaryKey: true },
    current_song: { type: DataTypes.JSONB, allowNull: true },
    current_time: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    queue: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] }
}, { tableName: 'playback_states', timestamps: true });

module.exports = PlaybackState;
