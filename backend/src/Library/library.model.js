const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const LibraryItem = sequelize.define('LibraryItem', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    user_id: {
        type: DataTypes.UUID,
        allowNull: false
    },
    item_id: {
        type: DataTypes.UUID,
        allowNull: false
    },
    item_type: {
        type: DataTypes.STRING(20),
        allowNull: false
    },
    is_hidden: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    is_saved: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    },
    last_accessed: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
    }
}, {
    tableName: 'user_library_items',
    timestamps: true,
    indexes: [{ unique: true, fields: ['user_id', 'item_id', 'item_type'] }]
});

module.exports = LibraryItem;
