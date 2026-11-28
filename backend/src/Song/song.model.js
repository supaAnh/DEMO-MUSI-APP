const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const Song = sequelize.define('Song', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    title: {
        type: DataTypes.STRING,
        allowNull: false
    },
    artist: {
        type: DataTypes.STRING,
        allowNull: true
    },
    uploader_id: {
        type: DataTypes.UUID,
        allowNull: false
    },
    album_id: {
        type: DataTypes.UUID,
        allowNull: true
    },
    cover: {
        type: DataTypes.STRING,
        allowNull: true
    },
    audio_url: {
        type: DataTypes.STRING,
        allowNull: true
    },
    lyrics: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    source_provider: {
        type: DataTypes.STRING(24),
        allowNull: true
    },
    source_video_id: {
        type: DataTypes.STRING(32),
        allowNull: true
    },
    duration_seconds: {
        type: DataTypes.FLOAT,
        allowNull: true,
        validate: { min: 0 }
    },
    total_views: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    total_likes: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    is_public: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
    }

}, {
        tableName: 'Songs',
        timestamps: true,
        indexes: [{
            unique: true,
            fields: ['uploader_id', 'source_provider', 'source_video_id'],
            name: 'songs_external_source_per_uploader_unique'
        }]
    }
);
module.exports = Song;
