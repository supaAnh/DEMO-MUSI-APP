const express = require('express');
const router = express.Router();

const albumController = require('./album.controller');
const { verifyToken } = require('../middleware/auth.middleware');

router.use(verifyToken);
router.get('/', albumController.getMyAlbums);
router.post('/create', albumController.createAlbum);
router.patch('/:id', albumController.updateAlbum);
router.delete('/:id', albumController.deleteAlbum);
router.get('/:id', albumController.getAlbumDetails);

module.exports = router;
