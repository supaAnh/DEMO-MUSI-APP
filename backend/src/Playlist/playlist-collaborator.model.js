const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('PlaylistCollaborator', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    playlist_id: { type: DataTypes.UUID, allowNull: false },
    user_id: { type: DataTypes.UUID, allowNull: false },
    invited_by: { type: DataTypes.UUID, allowNull: false },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'active' }
}, {
    tableName: 'playlist_collaborators',
    indexes: [
        { unique: true, fields: ['playlist_id', 'user_id'] },
        { fields: ['user_id', 'status'] }
    ]
});
