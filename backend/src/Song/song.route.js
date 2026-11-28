const express = require('express');
const router = express.Router();
const songController = require('./song.controller');

const { verifyToken } = require('../middleware/auth.middleware');
const { uploadSongWithCover, maxUploadFileSize } = require('../../config/cloudinary');
const { recordUploadFailure } = require('../Admin/operations.controller');
const { uploadRateLimit, youtubeImportRateLimit } = require('../middleware/rate-limit.middleware');

router.get('/recommendations', verifyToken, songController.getRecommendedSongs);
router.get('/artist/random', songController.getRandomSongsByArtist);
router.get('/creator/stats', verifyToken, songController.getCreatorStats);
router.get('/creator/content', verifyToken, songController.getCreatorContent);
router.get('/:id/radio', songController.getSongRadio);
router.get('/trending', songController.getTopHits);
router.post('/upload/complete', verifyToken, uploadRateLimit, songController.completeDirectSongUpload);
router.post('/youtube/import', verifyToken, youtubeImportRateLimit, songController.importYouTubeSong);
router.post('/:id/youtube-cover/refresh', verifyToken, songController.getYouTubeCover);
router.patch('/:id', verifyToken, songController.updateCreatorSong);
router.delete('/:id', verifyToken, songController.deleteCreatorSong);
router.put('/:id/lyrics', verifyToken, songController.uploadSongLyrics);
router.get('/:id', songController.getSongDetails);
router.post('/:id/view', verifyToken, songController.incrementSongViews);

const parseSongUpload = (req, res, next) => uploadSongWithCover.fields([
    { name: 'audio', maxCount: 1 },
    { name: 'cover', maxCount: 1 }
])(req, res, error => {
    if (!error) return next();
    recordUploadFailure(req, 'upload_failure', error.code || error.name, { stage: 'file_validation' });
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: `Kích thước mỗi file không được vượt quá ${Math.round(maxUploadFileSize / 1024 / 1024)} MB.` });
    return res.status(400).json({ message: 'File upload không đúng định dạng hoặc số lượng cho phép.' });
});

router.post('/upload', verifyToken, uploadRateLimit, parseSongUpload, songController.uploadSong);

module.exports = router;
