import axiosInstants from '../components/UI/AxiosInstance/axiosInstance';

export const getPreferences = async () => (await axiosInstants.get('/api/users/preferences')).data.data;
export const updatePreferences = async (preferences) => (await axiosInstants.patch('/api/users/preferences', preferences)).data.data;
