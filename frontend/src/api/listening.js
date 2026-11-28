import axiosInstants from '../components/UI/AxiosInstance/axiosInstance';

export const getListeningHistory = async () => {
    const response = await axiosInstants.get('/api/listening/history');
    return response.data.data || [];
};

export const getListeningActivity = async (year, month) => {
    const response = await axiosInstants.get('/api/listening/activity', { params: { year, month } });
    return response.data.data || [];
};

export const recordListeningActivity = async ({ date, seconds }) => {
    if (!date || !seconds) return;
    await axiosInstants.post('/api/listening/activity', { date, seconds });
};

export const recordSongPlay = async (songId) => {
    if (!songId) return;
    await axiosInstants.post('/api/listening/history', { songId });
};

export const clearListeningHistory = async (songId) => {
    await axiosInstants.delete(songId ? `/api/listening/history/${songId}` : '/api/listening/history');
};

export const getPlaybackState = async () => {
    const response = await axiosInstants.get('/api/listening/playback-state');
    return response.data.data;
};

export const savePlaybackState = async ({ song, time, queue }) => {
    if (!song?.id) return;
    await axiosInstants.put('/api/listening/playback-state', { song, time, queue });
};
