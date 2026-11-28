import axiosInstants from '../components/UI/AxiosInstance/axiosInstance';

export const getArtist = async (name) => {
    const response = await axiosInstants.get(`/api/artists/${encodeURIComponent(name)}`);
    return response.data.data;
};

export const getFollowingArtists = async () => {
    const response = await axiosInstants.get('/api/artists/following');
    return response.data.data || [];
};

export const followArtist = async (name) => {
    const response = await axiosInstants.post(`/api/artists/${encodeURIComponent(name)}/follow`);
    return response.data.data;
};

export const unfollowArtist = async (name) => {
    const response = await axiosInstants.delete(`/api/artists/${encodeURIComponent(name)}/follow`);
    return response.data.data;
};
