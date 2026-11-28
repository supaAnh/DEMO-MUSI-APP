import axiosInstants from '../components/UI/AxiosInstance/axiosInstance';

export const getMyProfile = async () => (await axiosInstants.get('/api/users/profile')).data;
export const checkUsernameAvailability = async username => (await axiosInstants.get('/api/users/username-availability', { params: { username } })).data.available;
export const updateMyProfile = async profile => (await axiosInstants.patch('/api/users/profile', profile)).data.data;
export const getPublicProfile = async userId => (await axiosInstants.get(`/api/users/public/${encodeURIComponent(userId)}`)).data.data;
export const followUser = async userId => (await axiosInstants.post(`/api/users/${encodeURIComponent(userId)}/follow`)).data.data;
export const unfollowUser = async userId => (await axiosInstants.delete(`/api/users/${encodeURIComponent(userId)}/follow`)).data.data;
