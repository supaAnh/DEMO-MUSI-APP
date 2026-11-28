const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

module.exports = sequelize.define('ArtistFollow', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: false },
    artist_key: { type: DataTypes.STRING(140), allowNull: false },
    artist_name: { type: DataTypes.STRING(140), allowNull: false }
}, {
    tableName: 'artist_follows',
    indexes: [
        { unique: true, fields: ['user_id', 'artist_key'] },
        { fields: ['artist_key'] }
    ]
});
