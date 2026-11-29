import axios from 'axios'


const getBackendURL = (): string => {
    const url = import.meta.env.VITE_BACKEND_URL?.trim();

    if (!url) {
        throw new Error(
            'VITE_BACKEND_URL is not configured. Set it in .env.local or .env.production'
        )
    }
    return url;
}

const axiosInstance = axios.create({
    baseURL: getBackendURL(),
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
})

axiosInstance.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('accessToken')

        if (token) {
            config.headers.Authorization = `Bearer ${token}`
        }

        return config;
    },
    (error) => Promise.reject(error)
);

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
    if (refreshPromise) return refreshPromise;

    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) return null;

    refreshPromise = axios
        .post(`${getBackendURL()}/users/refresh`, { refreshToken }, { timeout: 15000 })
        .then((res) => {
            const data = res.data?.data || res.data;
            const newAccess = data?.accessToken;
            const newRefresh = data?.refreshToken;
            if (newAccess) {
                localStorage.setItem('accessToken', newAccess);
                if (newRefresh) {
                    localStorage.setItem('refreshToken', newRefresh);
                }
                return newAccess as string;
            }
            return null;
        })
        .catch(() => null)
        .finally(() => {
            refreshPromise = null;
        });

    return refreshPromise;
}

axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config as (typeof error.config & { _retry?: boolean }) | undefined;
        if (error.response?.status === 401 && originalRequest) {
            const requestUrl = originalRequest.url || '';
            const isAuthEndpoint =
                requestUrl.includes('/users/login') ||
                requestUrl.includes('/users/register') ||
                requestUrl.includes('/users/verify-email') ||
                requestUrl.includes('/users/resend-verification') ||
                requestUrl.includes('/users/forgot-password') ||
                requestUrl.includes('/users/reset-password') ||
                requestUrl.includes('/users/refresh') ||
                requestUrl.includes('/users/auth/');

            if (!isAuthEndpoint && !originalRequest._retry) {
                originalRequest._retry = true;
                const newToken = await refreshAccessTokenSingleFlight();
                if (newToken) {
                    originalRequest.headers = originalRequest.headers || {};
                    originalRequest.headers.Authorization = `Bearer ${newToken}`;
                    return axiosInstance(originalRequest);
                }
            }

            if (!isAuthEndpoint) {
                localStorage.removeItem('accessToken')
                localStorage.removeItem('refreshToken')
                const isAlreadyAuthPage = window.location.pathname === '/login' || window.location.pathname === '/signup';
                if (!isAlreadyAuthPage) {
                    const returnTo = `${window.location.pathname}${window.location.search}`
                    window.location.href = `/login?returnTo=${encodeURIComponent(returnTo)}`
                }
            }
        }
        return Promise.reject(error)
    }
)

export default axiosInstance;
