const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const Album = sequelize.define('Album', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    title: {
        type: DataTypes.STRING,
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
    user_id: {
        type: DataTypes.UUID,
        allowNull: false
    },
    is_pinned: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    pinned_at: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    tableName: 'albums',
    timestamps: true
});

module.exports = Album;
