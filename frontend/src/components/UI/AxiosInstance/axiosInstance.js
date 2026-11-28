import axios from 'axios';

const axiosInstants = axios.create({
    // Both Vite (development) and Cloudflare Pages (production) proxy /api
    // on the frontend origin, keeping authentication cookies first-party.
    baseURL: '',
    withCredentials: true
});

axiosInstants.interceptors.response.use(
    response => response,
    error => {
        if (error.response?.status === 429) {
            const retryAfter = Number.parseInt(
                error.response.headers?.['retry-after'] || error.response.data?.retryAfter,
                10
            );
            const message = error.response.data?.message || error.response.data?.error;
            error.rateLimit = {
                retryAfter: Number.isFinite(retryAfter) ? Math.max(1, retryAfter) : null,
                message: typeof message === 'string' ? message : 'Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau.'
            };
            error.message = error.rateLimit.message;
        }
        return Promise.reject(error);
    }
);

export default axiosInstants;
