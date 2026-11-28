const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const UserFollow = sequelize.define('UserFollow', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    follower_id: {
        type: DataTypes.UUID,
        allowNull: false
    },
    followed_id: {
        type: DataTypes.UUID,
        allowNull: false
    }
}, {
    tableName: 'user_follows',
    timestamps: true,
    indexes: [{ unique: true, fields: ['follower_id', 'followed_id'] }]
});

module.exports = UserFollow;
