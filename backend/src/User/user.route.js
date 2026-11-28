const express = require('express');
const router = express.Router();
const userController = require('./user.controller');

const { verifyToken } = require('../middleware/auth.middleware');
const  { uploadImage } = require('../../config/cloudinary');
const { uploadRateLimit } = require('../middleware/rate-limit.middleware');

router.use(verifyToken);

router.get('/public/:userId', userController.getPublicProfile);
router.get('/username-availability', userController.checkUsernameAvailability);
router.post('/:userId/follow', userController.followUser);
router.delete('/:userId/follow', userController.unfollowUser);
router.get('/profile', userController.getProfile);
router.patch('/profile', userController.updateProfile);
router.get('/preferences', userController.getPreferences);
router.patch('/preferences', userController.updatePreferences);
router.put('/avatar', uploadRateLimit, uploadImage.single('avatar'), userController.updateAvatar);
router.post('/liked-song', userController.toggleLikeSong);
router.get('/liked-songs', userController.getLikedSongs);

module.exports = router;
