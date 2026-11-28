import axiosInstants from "../components/UI/AxiosInstance/axiosInstance";

// Lấy toàn bộ danh sách Playlist và Album trong thư viện của người dùng
export const getLibraryItem = async () => {
    try {
        const response = await axiosInstants.get('/api/playlist');
        return response.data.data;
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.message || error.response.data.error);
        }
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};

// Tạo trực tiếp một Playlist mới với tên mặc định
export const createPlaylist = async (title = 'Playlist mới', avatar = null, youtubeUrl = '', songIds = []) => {
    try {
        const response = await axiosInstants.post('/api/playlist/create-playlist', { title, avatar, youtubeUrl, songIds });
        return { ...response.data.playlist, alreadyImported: response.data.alreadyImported, truncated: response.data.truncated };
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.message || error.response.data.error);
        }
        throw new Error('Không thể tạo playlist. Vui lòng thử lại sau.');
    }
};

export const matchSoundCloudTracks = async (tracks) => {
    try {
        const response = await axiosInstants.post('/api/playlist/soundcloud/match', { tracks });
        return response.data;
    } catch (error) {
        if (error.response?.data) throw new Error(error.response.data.message || 'Không thể tìm bài hát trong thư viện MUSI.');
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};

export const previewYouTubePlaylist = async (url) => {
    const response = await axiosInstants.post('/api/playlist/youtube/preview', { url });
    return response.data.data;
};

export const importYouTubePlaylist = async (url) => {
    const response = await axiosInstants.post('/api/playlist/youtube/import', { url });
    return response.data;
};

export const importYouTubeSong = async (url) => {
    try {
        const response = await axiosInstants.post('/api/songs/youtube/import', { url });
        return response.data;
    } catch (error) {
        if (error.response?.data) throw new Error(error.response.data.message || 'Không thể thêm bài hát YouTube.');
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};

// Ghim / Bỏ ghim một Playlist hoặc Album
export const togglePinLibraryItem = async (id, type) => {
    try {
        const response = await axiosInstants.patch(`/api/playlist/pin/${id}`, { type });
        return response.data;
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.message || error.response.data.error);
        }
        throw new Error('Không thể cập nhật trạng thái ghim. Vui lòng thử lại sau.');
    }
};

// Lấy chi tiết thông tin và danh sách bài hát thực tế của Album hoặc Playlist
export const getLibraryItemDetails = async (id, type) => {
    try {
        const endpoint = type === 'album' ? `/api/albums/${id}` : `/api/playlist/${id}`;
        const response = await axiosInstants.get(endpoint);
        return response.data.data;
    } catch (error) {
        if (error.response && error.response.data) {
            throw new Error(error.response.data.message || error.response.data.error);
        }
        throw new Error('Không thể tải chi tiết danh sách. Vui lòng thử lại sau.');
    }
};

export const updateLibraryItem = async (id, type, payload) => {
    const endpoint = type === 'album' ? `/api/albums/${id}` : `/api/playlist/${id}`;
    const response = await axiosInstants.patch(endpoint, payload);
    return response.data.data;
};

export const deleteLibraryItem = async (id, type) => {
    const endpoint = type === 'album' ? `/api/albums/${id}` : `/api/playlist/${id}`;
    const response = await axiosInstants.delete(endpoint);
    return response.data;
};

export const addSongToPlaylist = async (playlistId, songId) => {
    const response = await axiosInstants.post(`/api/playlist/${playlistId}/songs`, { songId });
    return response.data;
};

export const removeSongFromPlaylist = async (playlistId, songId) => {
    const response = await axiosInstants.delete(`/api/playlist/${playlistId}/songs/${songId}`);
    return response.data;
};

export const recordLibraryAccess = async (id, type) => {
    const response = await axiosInstants.post('/api/library/access', { id, type });
    return response.data;
};

export const removeFromLibrary = async (id, type) => {
    const response = await axiosInstants.delete(`/api/library/${type}/${id}`);
    return response.data;
};

export const savePublicPlaylist = async (id) => (await axiosInstants.post(`/api/library/playlists/${id}/save`)).data.data;
export const unsavePublicPlaylist = async (id) => (await axiosInstants.delete(`/api/library/playlists/${id}/save`)).data.data;
