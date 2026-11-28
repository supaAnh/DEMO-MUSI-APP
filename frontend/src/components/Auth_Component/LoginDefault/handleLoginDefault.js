import axiosInstants from "../../UI/AxiosInstance/axiosInstance";
import { cacheVerifiedSession } from '../../../pages/Auth/handleAuth';


export const loginLocal = async (identifier, password) => {
    try {
        const response = await axiosInstants.post('/api/auth/login', {
            identifier: identifier,
            password: password
        });

        cacheVerifiedSession(response.data);
        return response.data;
    } catch (error) {
        if(error.response && error.response.data) {
            throw new Error(error.response.data.error);
        }

        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};
