import axiosInstants from "../../UI/AxiosInstance/axiosInstance";
import { invalidateVerificationCache } from '../../../pages/Auth/handleAuth';

// Check existed user
export const checkAndSendOTP = async (email, username) =>{
    try {
        const response = await axiosInstants.post('/api/auth/check-user', {
            email: email,
            username: username
        });

        return response.data;

    } catch (error) {
        if(error.response && error.response.data) {
            throw new Error(error.response.data.error);
        }

        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};

export const localRegister = async (email, username, password, otp) => {
    try {
        const response = await axiosInstants.post('/api/auth/register', {
            email: email,
            username: username,
            password: password,
            otp: otp
        });

        invalidateVerificationCache();
        return response;
    } catch (error) {
        if(error.response && error.response.data) {
            throw new Error(error.response.data.error);
        }
        throw new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
    }
};

