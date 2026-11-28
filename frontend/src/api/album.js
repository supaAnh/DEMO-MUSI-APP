import axiosInstants from "../components/UI/AxiosInstance/axiosInstance";

export const getMyAlbums = async () => {
    try {
        const response = await axiosInstants.get('/api/albums');
        return response.data.data;
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.message || error.response.data.error);
        }
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};

export const createAlbum = async ({ title }) => {
    try {
        const response = await axiosInstants.post('/api/albums/create', { title });
        return response.data.data;
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.message || error.response.data.error);
        }
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};
