const User = require('../src/User/user.model');
const Song = require('../src/Song/song.model');
const SongStats = require('../src/Song/songStats.model');
const Playlist = require('../src/Playlist/playlist.model');
const Album = require('../src/Album/album.model');
const ListeningHistory = require('../src/Listening/listening-history.model');
const PlaylistCollaborator = require('../src/Playlist/playlist-collaborator.model');
const SongComment = require('../src/Moderation/song-comment.model');
const ContentReport = require('../src/Moderation/content-report.model');

const setupRelationships = () => {
    // 1. Quan hệ 1-N: Một User có thể tải lên nhiều Song
    User.hasMany(Song, { foreignKey: 'uploader_id', as: 'uploaded_songs' });
    Song.belongsTo(User, { foreignKey: 'uploader_id', as: 'uploader' });

    // 2. Quan hệ N-N: User yêu thích Song (Bảng trung gian: User_Favorites)
    User.belongsToMany(Song, { through: 'User_Favorites', as: 'favorite_songs', foreignKey: 'user_id' });
    Song.belongsToMany(User, { through: 'User_Favorites', as: 'favorited_by', foreignKey: 'song_id' });

    // 3. Quan hệ 1-N: User tạo ra nhiều Playlist
    User.hasMany(Playlist, { foreignKey: 'user_id', as: 'playlists' });
    Playlist.belongsTo(User, { foreignKey: 'user_id', as: 'owner' });

    // 4. Quan hệ N-N: Playlist chứa nhiều Song (Bảng trung gian: Playlist_Songs)
    Playlist.belongsToMany(Song, { through: 'Playlist_Songs', as: 'songs', foreignKey: 'playlist_id' });
    Song.belongsToMany(Playlist, { through: 'Playlist_Songs', as: 'in_playlists', foreignKey: 'song_id' });

    // 5. Quan hệ 1-N: Một Song có thể có nhiều SongStats (thống kê lượt xem hàng ngày)
    Song.hasMany(SongStats, { foreignKey: 'song_id', as: 'daily_stats' });
    SongStats.belongsTo(Song, { foreignKey: 'song_id', as: 'song' });

    // 6. Quan hệ 1-N: Một User có thể tạo nhiều Album
    User.hasMany(Album, { foreignKey: 'user_id', as: 'albums' });
    Album.belongsTo(User, { foreignKey: 'user_id', as: 'owner' });

    // 7. Quan hệ 1-N: Một Album chứa nhiều Song
    Album.hasMany(Song, { foreignKey: 'album_id', as: 'songs' });
    Song.belongsTo(Album, { foreignKey: 'album_id', as: 'album' });

    User.hasMany(ListeningHistory, { foreignKey: 'user_id', as: 'listening_history' });
    ListeningHistory.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
    Song.hasMany(ListeningHistory, { foreignKey: 'song_id', as: 'listened_by' });
    ListeningHistory.belongsTo(Song, { foreignKey: 'song_id', as: 'song' });

    Playlist.hasMany(PlaylistCollaborator, { foreignKey: 'playlist_id', as: 'collaborators' });
    PlaylistCollaborator.belongsTo(Playlist, { foreignKey: 'playlist_id', as: 'playlist' });
    User.hasMany(PlaylistCollaborator, { foreignKey: 'user_id', as: 'playlist_collaborations' });
    PlaylistCollaborator.belongsTo(User, { foreignKey: 'user_id', as: 'collaborator' });

    Song.hasMany(SongComment, { foreignKey: 'song_id', as: 'comments' });
    SongComment.belongsTo(Song, { foreignKey: 'song_id', as: 'song' });
    User.hasMany(SongComment, { foreignKey: 'user_id', as: 'song_comments' });
    SongComment.belongsTo(User, { foreignKey: 'user_id', as: 'commenter' });
    User.hasMany(ContentReport, { foreignKey: 'reporter_id', as: 'content_reports' });
    ContentReport.belongsTo(User, { foreignKey: 'reporter_id', as: 'reporter' });
};

module.exports = setupRelationships;
