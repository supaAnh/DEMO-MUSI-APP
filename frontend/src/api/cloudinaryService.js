import axiosInstants from "../components/UI/AxiosInstance/axiosInstance";

const getExtension = file => String(file?.name || '').split('.').pop()?.toLowerCase() || '';

const requestSignature = async (file, assetType, options = {}) => {
    const { data } = await axiosInstants.post('/api/cloudinary/upload-signature', {
        assetType,
        extension: getExtension(file),
        mimeType: file.type,
        fileSize: file.size,
        purpose: options.purpose
    });
    return data;
};

const uploadSignedFile = async (file, assetType, onProgress, options = {}) => {
    let lastError;
    for (let attempt = 0; attempt < 3; attempt += 1) {
        const signature = await requestSignature(file, assetType, options);
        const formData = new FormData();
        formData.append('file', file, file.name || 'upload');
        formData.append('api_key', signature.apiKey);
        formData.append('timestamp', String(signature.timestamp));
        formData.append('public_id', signature.publicId);
        formData.append('overwrite', String(signature.overwrite));
        formData.append('allowed_formats', signature.allowedFormats);
        formData.append('signature', signature.signature);

        try {
            const uploaded = await new Promise((resolve, reject) => {
                const request = new XMLHttpRequest();
                request.open('POST', `https://api.cloudinary.com/v1_1/${signature.cloudName}/${signature.resourceType}/upload`);
                request.upload.onprogress = event => {
                    if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
                };
                request.onload = () => {
                    let body = {};
                    try { body = JSON.parse(request.responseText || '{}'); } catch { body = {}; }
                    if (request.status >= 200 && request.status < 300) return resolve(body);
                    const error = new Error(body.error?.message || 'Cloudinary không thể nhận file.');
                    error.status = request.status;
                    reject(error);
                };
                request.onerror = () => {
                    const error = new Error('Kết nối Cloudinary bị gián đoạn. Kiểm tra mạng rồi thử lại.');
                    error.networkError = true;
                    reject(error);
                };
                request.onabort = () => reject(new Error('Tải lên đã bị hủy.'));
                request.send(formData);
            });

            return {
                public_id: uploaded.public_id,
                version: uploaded.version,
                signature: uploaded.signature,
                format: uploaded.format,
                bytes: uploaded.bytes
            };
        } catch (error) {
            lastError = error;
            const canRetry = !error.networkError && [420, 429, 500, 502, 503, 504].includes(error.status);
            if (!canRetry || attempt === 2) throw error;
            await new Promise(resolve => setTimeout(resolve, 500 * (2 ** attempt)));
        }
    }
    throw lastError || new Error('Tải lên thất bại.');
};

export const uploadSongAsset = (file, onProgress) => uploadSignedFile(file, 'audio', onProgress);

export const uploadSongCover = (file, onProgress) => uploadSignedFile(file, 'image', onProgress);
export const uploadImageAsset = (file, onProgress, options) => uploadSignedFile(file, 'image', onProgress, options);
export const uploadBannerVideoAsset = (file, onProgress) => uploadSignedFile(file, 'bannerVideo', onProgress, { purpose: 'profile-banner' });

// Library/avatar uploads keep their existing URL-based API, but use the same
// authenticated direct-upload signing endpoint.
export const uploadImageWithSignature = async (file) => {
    const { data } = await axiosInstants.get('/api/cloudinary/signature');
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', data.apiKey);
    formData.append('timestamp', data.timestamp);
    formData.append('folder', data.folder);
    formData.append('signature', data.signature);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${data.cloudName}/image/upload`, {
        method: 'POST',
        body: formData
    });
    if (!response.ok) throw new Error('Không thể tải ảnh lên Cloudinary');
    const uploaded = await response.json();
    return uploaded.secure_url;
};
