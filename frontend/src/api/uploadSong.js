import axiosInstants from "../components/UI/AxiosInstance/axiosInstance";
import { uploadSongAsset } from "./cloudinaryService";

export const uploadSong = async ({ audioFile, title, artist, album_id, album_name, coverAsset, coverShared, onUploadProgress }) => {
    if (!(audioFile instanceof Blob)) {
        throw new Error('Không tìm thấy file âm thanh đã chọn. Vui lòng quay lại và chọn lại file.');
    }

    const durationSeconds = await readDuration(audioFile);
    const audioAsset = await uploadSongAsset(audioFile, onUploadProgress);
    const { data } = await axiosInstants.post('/api/songs/upload/complete', {
        audio: audioAsset,
        cover: coverAsset || undefined,
        coverShared: Boolean(coverShared),
        title,
        artist,
        album_id,
        album_name,
        duration_seconds: durationSeconds || undefined
    });
    return data;
};

const readDuration = file => new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const cleanup = value => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        audio.src = '';
        resolve(value);
    };
    const timer = setTimeout(() => cleanup(null), 8000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => cleanup(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null);
    audio.onerror = () => cleanup(null);
    audio.src = url;
});
