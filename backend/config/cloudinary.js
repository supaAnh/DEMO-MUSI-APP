const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');
require('dotenv').config();

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const audioStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'audio',
        resource_type: 'auto',
        allowed_formats: ['mp3', 'wav', 'flac']
    }
});

const imageStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'images',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        transformation: [{ width: 500, height: 500, crop: 'limit' }]
    }
});

// Storage động: tự chọn folder + resource_type theo fieldname
const songStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: async (req, file) => {
        if (file.fieldname === 'audio') {
            return {
                folder: 'audio',
                resource_type: 'auto',
                allowed_formats: ['mp3', 'wav', 'flac']
            };
        }
        if (file.fieldname === 'cover') {
            return {
                folder: 'images',
                resource_type: 'image',
                allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
                transformation: [{ width: 500, height: 500, crop: 'limit' }]
            };
        }
    }
});

const configuredMaxUploadSizeMb = Number(process.env.MAX_UPLOAD_FILE_MB);
const maxUploadFileSize = Math.max(
    1,
    Number.isFinite(configuredMaxUploadSizeMb) ? configuredMaxUploadSizeMb : 50
) * 1024 * 1024;
const uploadLimits = { fileSize: maxUploadFileSize, files: 2 };
const uploadFileFilter = (req, file, callback) => {
    const extension = require('path').extname(file.originalname || '').toLowerCase();
    const audioTypes = {
        '.mp3': ['audio/mpeg', 'audio/mp3'],
        '.wav': ['audio/wav', 'audio/x-wav', 'audio/wave'],
        '.flac': ['audio/flac', 'audio/x-flac']
    };
    const imageTypes = {
        '.jpg': ['image/jpeg'],
        '.jpeg': ['image/jpeg'],
        '.png': ['image/png'],
        '.webp': ['image/webp']
    };
    const isAudio = file.fieldname === 'audio';
    const acceptedMimeTypes = isAudio ? audioTypes[extension] : imageTypes[extension];
    const isKnownField = isAudio || ['cover', 'image', 'avatar'].includes(file.fieldname);
    // Check both client-supplied MIME type and filename extension before Multer
    // hands the stream to Cloudinary storage.
    const allowed = isKnownField && acceptedMimeTypes?.includes(file.mimetype);
    if (!allowed) return callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
    callback(null, true);
};

const uploadAudio = multer({ storage: audioStorage, limits: uploadLimits, fileFilter: uploadFileFilter });
const uploadImage = multer({ storage: imageStorage, limits: uploadLimits, fileFilter: uploadFileFilter });
const uploadSongWithCover = multer({ storage: songStorage, limits: uploadLimits, fileFilter: uploadFileFilter });

module.exports = { cloudinary, uploadAudio, uploadImage, uploadSongWithCover, maxUploadFileSize };
