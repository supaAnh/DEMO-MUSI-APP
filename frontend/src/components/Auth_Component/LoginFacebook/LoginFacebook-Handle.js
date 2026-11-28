import axiosInstants from "../../UI/AxiosInstance/axiosInstance"; 
import { cacheVerifiedSession } from '../../../pages/Auth/handleAuth';

let facebookSdkPromise;

const loadFacebookSdk = () => {
    if (window.FB) return Promise.resolve(window.FB);
    if (facebookSdkPromise) return facebookSdkPromise;

    facebookSdkPromise = new Promise((resolve, reject) => {
        window.fbAsyncInit = () => {
            window.FB.init({
                appId: '2594926800994434',
                cookie: true,
                xfbml: false,
                version: 'v26.0'
            });
            window.FB.AppEvents?.logPageView?.();
            resolve(window.FB);
        };

        let script = document.getElementById('facebook-jssdk');
        if (!script) {
            script = document.createElement('script');
            script.id = 'facebook-jssdk';
            script.async = true;
            script.defer = true;
            script.src = 'https://connect.facebook.net/en_US/sdk.js';
            document.head.appendChild(script);
        }
        script.addEventListener('error', () => reject(new Error('Không thể tải Facebook SDK.')), { once: true });
    }).catch(error => {
        facebookSdkPromise = null;
        throw error;
    });

    return facebookSdkPromise;
};

export const preloadFacebookSdk = () => loadFacebookSdk();

export const handleFacebookLogin = async (navigate) => {
    let facebook;
    try {
        facebook = await loadFacebookSdk();
    } catch (error) {
        console.error(error.message);
        return;
    }

    facebook.login(function(response) {
        if (response.status === 'connected') {
            console.log("1. Đã lấy được Token từ Facebook:", response.authResponse);
            const accessToken = response.authResponse.accessToken;
            
            const sendToken = async () => {
                try {
                    const res = await axiosInstants.post('/api/auth/login-facebook', {
                        access_token: accessToken
                    });
                    cacheVerifiedSession(res.data);
                    console.log("Đăng nhập thành công:", res.data);
                    void import('../../../pages/Home/Home').catch(() => {});
                    navigate('/', { replace: true });
                } catch (error) {
                    console.error("Lỗi kết nối Backend:", error);
                }
            };

            sendToken();

        } else {
            console.log("Người dùng đã hủy đăng nhập Facebook.");
        }
    }, { scope: 'public_profile,email' }); 
};
