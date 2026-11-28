import axiosInstants from "../components/UI/AxiosInstance/axiosInstance";

export const getExploreContent = async () => {
    const response = await axiosInstants.get('/api/search/explore');
    return response.data.data;
};

export const getExploreLibraries = async ({ offset = 0, limit = 10, type = 'all' } = {}) => {
    const response = await axiosInstants.get('/api/search/explore/libraries', {
        params: { offset, limit, type },
    });
    return response.data.data;
};

export const getExploreItems = async ({ offset = 0, limit = 10, type } = {}) => {
    const response = await axiosInstants.get('/api/search/explore/items', { params: { offset, limit, type } });
    return response.data.data;
};
