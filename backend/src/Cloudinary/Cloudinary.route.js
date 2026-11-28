const express = require('express');
const router = express.Router();

const cloudinaryController = require("./Cloudinary.controller");
const { verifyToken } = require('../middleware/auth.middleware');
const { uploadRateLimit } = require('../middleware/rate-limit.middleware');

router.get('/signature', verifyToken, uploadRateLimit, cloudinaryController.getUploadSignature);
router.post('/upload-signature', verifyToken, uploadRateLimit, cloudinaryController.createDirectUploadSignature);

module.exports = router;
