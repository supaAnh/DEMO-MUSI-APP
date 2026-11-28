const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const controller = require('./artist.controller');

router.use(verifyToken);
router.get('/following', controller.getFollowing);
router.get('/:name', controller.getArtist);
router.post('/:name/follow', controller.followArtist);
router.delete('/:name/follow', controller.unfollowArtist);

module.exports = router;
