require('dotenv').config();

if (process.env.NODE_ENV === 'production') {
    const missing = ['POSTGRESQL_URL', 'JWT_ACCESS_SECRET', 'LinkFrontEnd']
        .filter(name => !process.env[name]);
    if (missing.length) {
        throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
    }
}

const express = require('express');
const { connectDB } = require('./config/database');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const setupRelationships = require('./config/relationships');

const app = express();

const trustProxySetting = String(process.env.TRUST_PROXY || '').trim();
if (trustProxySetting && trustProxySetting.toLowerCase() !== 'false') {
    const parsedHops = Number.parseInt(trustProxySetting, 10);
    app.set('trust proxy', Number.isInteger(parsedHops) && String(parsedHops) === trustProxySetting ? parsedHops : trustProxySetting === 'true' ? 1 : trustProxySetting);
}

app.use(cors({
    origin : process.env.LinkFrontEnd,
    credentials : true,
    exposedHeaders: ['Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'RateLimit-Policy'],
}));

// Apply the system-wide API budget before parsing request bodies.
app.use('/api', require('./src/middleware/rate-limit.middleware').apiRateLimit);

app.use(express.json({ limit: '2mb' }));

app.use(cookieParser());

const authRoute = require('./src/Auth/auth.route');
const userRoute = require('./src/User/user.route');
const songRoute = require('./src/Song/song.route');
const playlistRoute = require('./src/Playlist/playlist.route');
const cloudinaryRoute = require('./src/Cloudinary/Cloudinary.route');
const albumRoute = require('./src/Album/album.route');
const searchRoute = require('./src/Search/search.route');
const libraryRoute = require('./src/Library/library.route');
const adminRoute = require('./src/Admin/admin.route');
const notificationRoute = require('./src/Notification/notification.route');
const listeningRoute = require('./src/Listening/listening.route');
const artistRoute = require('./src/Artist/artist.route');
const moderationRoute = require('./src/Moderation/moderation.route');
const operationsRoute = require('./src/Admin/operations.route');

app.use('/api/auth', authRoute);
app.use('/api/users', userRoute);
app.use('/api/songs', songRoute);
app.use('/api/playlist', playlistRoute);
app.use('/api/cloudinary', cloudinaryRoute);
app.use('/api/albums', albumRoute);
app.use('/api/search', searchRoute);
app.use('/api/library', libraryRoute);
app.use('/api/admin', adminRoute);
app.use('/api/notifications', notificationRoute);
app.use('/api/listening', listeningRoute);
app.use('/api/artists', artistRoute);
app.use('/api/moderation', moderationRoute);
app.use('/api/operations', operationsRoute);

setupRelationships();

app.get(['/health', '/api/health'], (req, res) => {
    res.status(200).json({ status: 'ok' });
});

const startServer = async () => {
    const connected = await connectDB();
    if (!connected) throw new Error('Database connection or schema initialization failed.');

    try {
        await require('./src/Artist/artist.controller').migrateArtistFollowKeys();
    } catch (error) {
        throw new Error(`Could not migrate artist follow keys: ${error.message}`);
    }

    require('./src/Admin/resource-monitor').startResourceMonitor();

    const PORT = process.env.PORT || 5000;
    app.listen(PORT, '0.0.0.0', () => console.log(`SERVER is running on port: ${PORT}`));
};

startServer().catch(error => {
    console.error('Server startup failed:', error.message);
    process.exit(1);
});
