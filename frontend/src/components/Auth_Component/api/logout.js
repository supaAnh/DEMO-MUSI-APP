import axiosInstants from "../../UI/AxiosInstance/axiosInstance";
import { invalidateVerificationCache } from '../../../pages/Auth/handleAuth';

export const logout = async () => {
    try {
        const response = await axiosInstants.post('/api/auth/logout');

        invalidateVerificationCache();
        return response.data;
    } catch (error) {
        if(error.response && error.response.data) {
            throw new Error(error.response.data.error);
        }
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};
