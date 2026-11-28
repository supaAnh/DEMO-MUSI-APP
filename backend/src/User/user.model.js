const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const User = sequelize.define('User', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },
    username: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true
    },
    display_name: {
        type: DataTypes.STRING(120),
        allowNull: true
    },
    bio: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    password: {
        type: DataTypes.STRING,
        allowNull: true
    },
    providers: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        defaultValue: ['local']
    },
    google_id: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true
    },
    avatar: {
        type: DataTypes.STRING,
        allowNull: true
    },
    banner_url: {
        type: DataTypes.STRING(2048),
        allowNull: true
    },
    banner_crop_x: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 50
    },
    banner_crop_y: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 50
    },
    banner_crop_zoom: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 1
    },
    role: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'user'
    },
    theme_mode: {
        type: DataTypes.STRING(10),
        allowNull: false,
        defaultValue: 'dark'
    },
    language: {
        type: DataTypes.STRING(5),
        allowNull: false,
        defaultValue: 'vi'
    },
}, {
    tableName: 'users',
    timestamps:true
});

module.exports = User;
