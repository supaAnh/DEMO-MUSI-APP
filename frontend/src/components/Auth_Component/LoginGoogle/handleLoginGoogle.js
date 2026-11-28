import axiosInstants from '../../UI/AxiosInstance/axiosInstance';
import { cacheVerifiedSession } from '../../../pages/Auth/handleAuth';

export const handleGoogleSuccess = async (tokenResponse, navigate) => {
    try {
        const token = tokenResponse.access_token;

        const response = await axiosInstants.post('/api/auth/login-google', 
            { token: token }
        );
        cacheVerifiedSession(response.data);

        console.log('Đăng nhập GOOGLE thành công:', response.data);

        if(navigate){
            void import('../../../pages/Home/Home').catch(() => {});
            navigate('/', { replace: true });
        }
    } catch (error) {
        console.error("Lỗi khi kết nối với Backend:", error.response?.data?.error || error.message);
    }
};

export const handleGoogleError = () => {
    console.error('Login Google bị hủy hoặc thất bại từ phía trình duyệt');
};
