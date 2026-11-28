import axiosInstants from "../components/UI/AxiosInstance/axiosInstance";

export const searchMusic = async (query) => {
    try {
        if (!query || !query.trim()) {
            return {
                songs: [],
                albums: [],
                playlists: [],
                artists: [],
                users: []
            };
        }

        const response = await axiosInstants.get('/api/search', {
            params: { q: query.trim() }
        });

        return response.data.data;
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.message || error.response.data.error);
        }
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};
