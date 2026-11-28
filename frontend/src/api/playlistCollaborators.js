import axiosInstants from '../components/UI/AxiosInstance/axiosInstance';

export const getPlaylistCollaborators = async (playlistId) => (await axiosInstants.get(`/api/playlist/${playlistId}/collaborators`)).data.data || [];
export const invitePlaylistCollaborator = async (playlistId, identifier) => (await axiosInstants.post(`/api/playlist/${playlistId}/collaborators`, { identifier })).data.data;
export const removePlaylistCollaborator = async (playlistId, userId) => axiosInstants.delete(`/api/playlist/${playlistId}/collaborators/${userId}`);
