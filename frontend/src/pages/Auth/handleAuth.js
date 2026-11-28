import axiosInstants from "../../components/UI/AxiosInstance/axiosInstance";

const VERIFICATION_CACHE_MS = 15000;
let verificationRequest = null;
let verificationCache = null;
let verificationCachedAt = 0;
let verificationGeneration = 0;

export const invalidateVerificationCache = () => {
    verificationGeneration += 1;
    verificationRequest = null;
    verificationCache = null;
    verificationCachedAt = 0;
};

// Reuse a successful login response for the immediately following route transition.
// The API response is the result of an authenticated server-side login, so the
// app does not need to show the verification screen and call /verify again.
export const cacheVerifiedSession = data => {
    verificationGeneration += 1;
    verificationRequest = null;
    verificationCache = { data };
    verificationCachedAt = Date.now();
};

export const getCachedVerifiedSession = () => {
    if (!verificationCache?.data || Date.now() - verificationCachedAt >= VERIFICATION_CACHE_MS) return null;
    return verificationCache.data;
};

export const verifyToken = async () => {
    if (verificationRequest) return verificationRequest;
    if (verificationCache && Date.now() - verificationCachedAt < VERIFICATION_CACHE_MS) {
        if (verificationCache.error) throw verificationCache.error;
        return verificationCache.data;
    }

    const requestGeneration = verificationGeneration;
    const request = axiosInstants.get('/api/auth/verify')
        .then(response => {
            if (requestGeneration === verificationGeneration) {
                verificationCache = { data: response.data };
                verificationCachedAt = Date.now();
            }
            return response.data;
        })
        .catch(error => {
            const authError = error.response?.data
                ? new Error(error.response.data.error)
                : new Error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
            authError.status = error.response?.status;
            if (requestGeneration === verificationGeneration) {
                if (authError.status === 401 || authError.status === 403) {
                    verificationCache = { error: authError };
                    verificationCachedAt = Date.now();
                } else {
                    verificationCache = null;
                    verificationCachedAt = 0;
                }
            }
            throw authError;
        })
        .finally(() => {
            if (verificationRequest === request) verificationRequest = null;
        });

    verificationRequest = request;
    return request;
};
