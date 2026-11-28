require('dotenv').config();
const { Sequelize } = require('sequelize');

const databaseUrl = process.env.POSTGRESQL_URL;
if (!databaseUrl) {
    throw new Error('POSTGRESQL_URL is required to start the API.');
}

const sequelize = new Sequelize(databaseUrl, {
    dialect: 'postgres',
    logging: false,
    dialectOptions: {
        ssl: {
            require: true,
            rejectUnauthorized: false
        }
    }
});

const connectDB = async () => {
    try {
        await sequelize.authenticate();
        console.log('---------Conected Database-----------');

        // sync() creates missing tables without altering existing production
        // schemas. Use explicit migrations for production schema changes.
        await sequelize.sync();
        console.log('---------Database schema synchronized-----------');
        return true;

    } catch (error) {
        console.error('Khong the ket noi den Database', error);
        return false;
    }
};

module.exports = { sequelize, connectDB };
