import axiosInstants from '../components/UI/AxiosInstance/axiosInstance';
export const recordPlaybackFailure = async (songId, errorCode) => axiosInstants.post('/api/operations/events', { eventType: 'playback_failure', targetId: songId, errorCode });

export const getSongComments = async songId => (await axiosInstants.get(`/api/moderation/songs/${songId}/comments`)).data.data;
export const createSongComment = async (songId, body) => (await axiosInstants.post(`/api/moderation/songs/${songId}/comments`, { body })).data.data;
export const deleteSongComment = async commentId => axiosInstants.delete(`/api/moderation/comments/${commentId}`);
export const reportContent = async (type, id, payload) => (await axiosInstants.post(`/api/moderation/reports/${type}/${id}`, payload)).data.data;
export const getModerationReports = async (status = 'open') => (await axiosInstants.get('/api/moderation/admin/reports', { params: { status } })).data.data;
export const reviewModerationReport = async (id, payload) => (await axiosInstants.patch(`/api/moderation/admin/reports/${id}`, payload)).data.data;
