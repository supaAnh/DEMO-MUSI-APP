import axiosInstants from '../components/UI/AxiosInstance/axiosInstance';
export const getAdminOverview = async (params = {}) => (await axiosInstants.get('/api/admin/overview', { params })).data.data;
export const getAdminUsers = async (q = '') => (await axiosInstants.get('/api/admin/users', { params: { q } })).data.data;
export const getAdminContent = async (params = {}) => (await axiosInstants.get('/api/admin/content', { params })).data.data;
export const setAdminContentVisibility = async (type, id, isPublic) => (await axiosInstants.patch(`/api/admin/content/${type}/${id}/visibility`, { isPublic })).data.data;
export const setUserRole = async (id, role) => (await axiosInstants.patch(`/api/admin/users/${id}/role`, { role })).data.data;
export const getAdminDiscoverySettings = async () => (await axiosInstants.get('/api/admin/discovery')).data.data;
export const saveAdminDiscoverySettings = async (settings) => (await axiosInstants.put('/api/admin/discovery', settings)).data.data;
