const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const SongStats = sequelize.define('SongStats', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    song_id: {
        type: DataTypes.UUID,
        allowNull: false,
    },
    date: {
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    daily_views: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    }
}, {
    tableName: 'song_stats',
    timestamps: false,
    indexes: [
        { unique: true, fields: ['song_id', 'date'] }
    ]
}

);

module.exports = SongStats;