const cloudinary = require('cloudinary').v2;
const crypto = require('crypto');
const cache = require('../../config/redis');
const { maxUploadFileSize } = require('../../config/cloudinary');
const User = require('../User/user.model');

const maxProfileImageSize = 8 * 1024 * 1024;
const maxProfileAnimatedBannerSize = 100 * 1024 * 1024;
const animatedBannerRoles = new Set(['member', 'admin', 'super_admin']);

exports.canUseAnimatedBanner = role => animatedBannerRoles.has(role);

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

exports.getUploadSignature = async (req, res) => {
    try {
        if (!process.env.CLOUDINARY_API_SECRET || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_CLOUD_NAME) {
            return res.status(503).json({ message: 'Cloudinary chưa được cấu hình.' });
        }
        if (!(await consumeUploadQuota(req, res, 'signature'))) return;
        const timestamp = Math.round(new Date().getTime() / 1000);
        const folder = 'songs';

        const paramsToSign = {
            timestamp: timestamp,
            folder: folder,
        };

        // Sinh chữ ký bảo mật từ Backend
        const signature = cloudinary.utils.api_sign_request(
            paramsToSign,
            process.env.CLOUDINARY_API_SECRET
        );

        res.status(200).json({
            signature,
            timestamp,
            apiKey: process.env.CLOUDINARY_API_KEY,
            cloudName: process.env.CLOUDINARY_CLOUD_NAME,
            folder,
        });
    } catch (error) {
        res.status(500).json({ error: 'Không thể tạo chữ ký upload' });
    }
};

const allowedTypes = {
    audio: {
        resourceType: 'video',
        formats: ['mp3', 'wav', 'flac'],
        mimeByFormat: {
            mp3: ['audio/mpeg', 'audio/mp3'],
            wav: ['audio/wav', 'audio/x-wav', 'audio/wave'],
            flac: ['audio/flac', 'audio/x-flac']
        },
        folder: 'audio'
    },
    image: {
        resourceType: 'image',
        formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
        mimeByFormat: {
            jpg: ['image/jpeg'], jpeg: ['image/jpeg'], png: ['image/png'], webp: ['image/webp'], gif: ['image/gif']
        },
        folder: 'images'
    },
    bannerVideo: {
        resourceType: 'video',
        formats: ['mp4'],
        mimeByFormat: { mp4: ['video/mp4'] },
        folder: 'profile-banners'
    }
};

const consumeUploadQuota = async (req, res, action) => {
    const userId = req.user?.id;
    if (!userId) return false;
    const result = await cache.consumeFixedWindow(`upload:${action}:${userId}`, 120, 600);
    if (result.allowed) return true;
    res.set('Retry-After', String(result.retryAfter));
    res.status(429).json({ message: 'Bạn đã gửi quá nhiều yêu cầu tải lên. Vui lòng thử lại sau ít phút.' });
    return false;
};

exports.createDirectUploadSignature = async (req, res) => {
    try {
        if (!process.env.CLOUDINARY_API_SECRET || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_CLOUD_NAME) {
            return res.status(503).json({ message: 'Cloudinary chưa được cấu hình.' });
        }
        if (!(await consumeUploadQuota(req, res, 'signature'))) return;

        const type = allowedTypes[req.body?.assetType];
        if (!type) return res.status(400).json({ message: 'Loại file không được hỗ trợ.' });

        const extension = String(req.body?.extension || '').toLowerCase().replace(/^\./, '');
        const mimeType = String(req.body?.mimeType || '').toLowerCase();
        const fileSize = Number(req.body?.fileSize);
        const purpose = String(req.body?.purpose || '');
        if (!type.formats.includes(extension) || !type.mimeByFormat[extension]?.includes(mimeType)) {
            return res.status(415).json({ message: 'Định dạng file không được hỗ trợ.' });
        }

        const isVideoBanner = req.body?.assetType === 'bannerVideo' && purpose === 'profile-banner';
        const isProfileBanner = type === allowedTypes.image && purpose === 'profile-banner';
        const isProfileAvatar = type === allowedTypes.image && purpose === 'profile-avatar';
        if (extension === 'gif' && !isProfileBanner) {
            return res.status(415).json({ message: 'GIF chỉ được hỗ trợ làm banner hồ sơ.' });
        }
        if (req.body?.assetType === 'bannerVideo' && !isVideoBanner) {
            return res.status(415).json({ message: 'MP4 chỉ được hỗ trợ làm banner hồ sơ.' });
        }

        let maxFileSize = maxUploadFileSize;
        if ((isProfileBanner && extension !== 'gif') || isProfileAvatar) maxFileSize = maxProfileImageSize;
        if ((isProfileBanner && extension === 'gif') || isVideoBanner) {
            const user = await User.findByPk(req.user.id, { attributes: ['id', 'role'] });
            if (!exports.canUseAnimatedBanner(user?.role)) {
                return res.status(403).json({ message: 'Banner động chỉ dành cho hội viên và quản trị viên.' });
            }
            maxFileSize = maxProfileAnimatedBannerSize;
        }

        if (!Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > maxFileSize) {
            return res.status(413).json({ message: `Kích thước file tối đa là ${Math.round(maxFileSize / 1024 / 1024)} MB.` });
        }

        const timestamp = Math.floor(Date.now() / 1000);
        const publicId = `${type.folder}/${req.user.id}/${crypto.randomUUID()}`;
        // Restrict the signature to the exact extension requested by the client.
        const allowedFormats = extension;
        const paramsToSign = { timestamp, public_id: publicId, overwrite: false, allowed_formats: allowedFormats };
        const signature = cloudinary.utils.api_sign_request(paramsToSign, process.env.CLOUDINARY_API_SECRET);

        return res.status(200).json({
            signature,
            timestamp,
            publicId,
            overwrite: false,
            allowedFormats,
            resourceType: type.resourceType,
            apiKey: process.env.CLOUDINARY_API_KEY,
            cloudName: process.env.CLOUDINARY_CLOUD_NAME,
            maxFileSize
        });
    } catch (error) {
        console.error('Could not create direct upload signature:', error.message);
        return res.status(500).json({ message: 'Không thể khởi tạo tải lên Cloudinary.' });
    }
};

const safeSignatureEquals = (expected, received) => {
    if (typeof received !== 'string' || !/^[a-f0-9]{40,64}$/i.test(received)) return false;
    const expectedBuffer = Buffer.from(expected.toLowerCase(), 'hex');
    const receivedBuffer = Buffer.from(received.toLowerCase(), 'hex');
    return expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
};

exports.verifyDirectUploadAsset = (asset, { userId, assetType }) => {
    const type = allowedTypes[assetType];
    if (!type || !asset || typeof asset !== 'object') throw new Error('Thiếu thông tin file tải lên.');
    const publicId = String(asset.public_id || '');
    const expectedPrefix = `${type.folder}/${userId}/`;
    if (!publicId.startsWith(expectedPrefix) || publicId.slice(expectedPrefix.length).includes('/')) {
        throw new Error('File tải lên không thuộc phiên người dùng hiện tại.');
    }

    const version = String(asset.version || '');
    const responseSignature = String(asset.signature || '');
    const format = String(asset.format || '').toLowerCase();
    const bytes = Number(asset.bytes);
    if (!/^\d{8,}$/.test(version) || !type.formats.includes(format) || !Number.isSafeInteger(bytes) || bytes <= 0) {
        throw new Error('Thông tin file tải lên không hợp lệ.');
    }

    const valueToSign = `public_id=${publicId}&version=${version}${process.env.CLOUDINARY_API_SECRET}`;
    const valid = ['sha1', 'sha256'].some(algorithm => safeSignatureEquals(
        crypto.createHash(algorithm).update(valueToSign).digest('hex'),
        responseSignature
    ));
    if (!valid) throw new Error('Không xác minh được file từ Cloudinary.');

    return {
        publicId,
        format,
        version,
        bytes,
        url: cloudinary.url(publicId, {
            secure: true,
            resource_type: type.resourceType,
            version: Number(version),
            format
        })
    };
};

exports.maxProfileImageSize = maxProfileImageSize;
exports.maxProfileBannerGifSize = maxProfileAnimatedBannerSize;
exports.maxProfileAnimatedBannerSize = maxProfileAnimatedBannerSize;
