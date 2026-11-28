const express = require('express');
const router = express.Router();

const playlistController = require('./playlist.controller');
const {verifyToken} = require('../middleware/auth.middleware');
const { youtubeImportRateLimit } = require('../middleware/rate-limit.middleware');

router.use(verifyToken);
router.get('/', playlistController.getLibraryItem);
router.post('/youtube/preview', youtubeImportRateLimit, playlistController.previewYouTubePlaylist);
router.post('/youtube/import', youtubeImportRateLimit, playlistController.importYouTubePlaylist);
router.post('/soundcloud/match', playlistController.matchSoundCloudTracks);
router.post('/create-playlist', playlistController.createPlaylist);
router.get('/:id/collaborators', playlistController.getPlaylistCollaborators);
router.post('/:id/collaborators', playlistController.invitePlaylistCollaborator);
router.delete('/:id/collaborators/:userId', playlistController.removePlaylistCollaborator);
router.patch('/pin/:id', playlistController.togglePin);
router.patch('/:id', playlistController.updatePlaylist);
router.delete('/:id', playlistController.deletePlaylist);
router.post('/:id/songs', playlistController.addSongToPlaylist);
router.delete('/:id/songs/:songId', playlistController.removeSongFromPlaylist);
router.get('/:id', playlistController.getPlaylistDetails);

module.exports = router;
