const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const controller = require('./listening.controller');

router.use(verifyToken);
router.get('/activity', controller.getActivity);
router.post('/activity', controller.recordActivity);
router.get('/history', controller.getHistory);
router.post('/history', controller.recordPlay);
router.delete('/history', controller.clearHistory);
router.delete('/history/:songId', controller.clearHistory);
router.get('/playback-state', controller.getPlaybackState);
router.put('/playback-state', controller.savePlaybackState);

module.exports = router;
