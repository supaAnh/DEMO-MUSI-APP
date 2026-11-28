import axiosInstants from "../components/UI/AxiosInstance/axiosInstance";

// Lấy danh sách bài hát ngẫu nhiên cùng nghệ sĩ (phục vụ LoadingNext khi chọn bài từ Search)
export const getRandomSongsByArtist = async (artist, excludeId) => {
    try {
        const response = await axiosInstants.get('/api/songs/artist/random', {
            params: { artist, excludeId }
        });
        return response.data.songs || [];
    } catch (error) {
        console.error("Lỗi khi lấy bài hát theo nghệ sĩ:", error);
        return [];
    }
};

export const getSongRadio = async (songId) => (await axiosInstants.get(`/api/songs/${songId}/radio`)).data.data || [];
export const getCreatorStats = async () => (await axiosInstants.get('/api/songs/creator/stats')).data.data;
export const getCreatorSongs = async () => (await axiosInstants.get('/api/songs/creator/content')).data.data || [];
export const updateCreatorSong = async (songId, payload) => (await axiosInstants.patch(`/api/songs/${encodeURIComponent(songId)}`, payload)).data.data;
export const deleteCreatorSong = async songId => (await axiosInstants.delete(`/api/songs/${encodeURIComponent(songId)}`)).data;
export const getRecommendedSongs = async ({ limit = 12, excludeIds = [], allowRepeat = false } = {}) => (await axiosInstants.get('/api/songs/recommendations', {
    params: {
        limit,
        excludeIds: [...new Set(excludeIds.map(String).filter(Boolean))].join(','),
        allowRepeat,
    },
})).data.data || [];
export const getYouTubeCover = async (songId) => (await axiosInstants.post(`/api/songs/${encodeURIComponent(songId)}/youtube-cover/refresh`)).data.cover;
export const getSongDetails = async songId => (await axiosInstants.get(`/api/songs/${encodeURIComponent(songId)}`)).data;
export const uploadSongLyrics = async (songId, subtitle, format) => (await axiosInstants.put(`/api/songs/${encodeURIComponent(songId)}/lyrics`, { subtitle, format })).data.data;
export const recordSongView = async (songId) => (await axiosInstants.post(`/api/songs/${songId}/view`)).data;

// Bật / Tắt yêu thích bài hát (đồng bộ với playlist "Yêu thích")
export const toggleLikeSongApi = async (songId) => {
    try {
        const response = await axiosInstants.post('/api/users/liked-song', { songId });
        return response.data;
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.error || error.response.data.message);
        }
        throw new Error("Không thể cập nhật bài hát yêu thích!");
    }
};

// Lấy danh sách ID các bài hát đã thích
export const getLikedSongIdsApi = async ({ throwOnError = false } = {}) => {
    try {
        const response = await axiosInstants.get('/api/users/liked-songs');
        return response.data.likedSongIds || [];
    } catch (error) {
        if (throwOnError) throw error;
        console.error("Lỗi khi lấy danh sách liked songs:", error);
        return [];
    }
};
