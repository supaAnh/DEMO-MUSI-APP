const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const ListeningActivity = sequelize.define('ListeningActivity', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: false },
    activity_date: { type: DataTypes.DATEONLY, allowNull: false },
    listened_seconds: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, {
    tableName: 'listening_activity',
    indexes: [
        { unique: true, fields: ['user_id', 'activity_date'] },
        { fields: ['user_id', 'activity_date'] }
    ]
});

module.exports = ListeningActivity;
