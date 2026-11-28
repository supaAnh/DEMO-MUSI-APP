const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const libraryController = require('./library.controller');

router.use(verifyToken);
router.post('/access', libraryController.recordAccess);
router.post('/playlists/:id/save', libraryController.savePublicPlaylist);
router.delete('/playlists/:id/save', libraryController.unsavePublicPlaylist);
router.delete('/:type/:id', libraryController.removeFromLibrary);

module.exports = router;
