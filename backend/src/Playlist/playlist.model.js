const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const Playlist = sequelize.define('Playlist', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    title: {
        type: DataTypes.STRING,
        allowNull: false
    },
    user_id: {
        type: DataTypes.UUID,
        allowNull: false
    },
    cover: {
        type: DataTypes.STRING,
        allowNull: true
    },
    avatar: {
        type: DataTypes.STRING,
        allowNull: true
    },
    is_public: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
    },
    is_pinned: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    pinned_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    source_provider: {
        type: DataTypes.STRING(24),
        allowNull: true
    },
    source_playlist_id: {
        type: DataTypes.STRING(128),
        allowNull: true
    },
    external_tracks: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: []
    }
}, {
    tableName: 'playlists',
    timestamps: true
});

module.exports = Playlist;
