import axios from 'axios';
import { msalInstance } from '../config/authConfig';

// 创建Axios实例
const apiClient = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// 请求拦截器 - 添加认证令牌
apiClient.interceptors.request.use(
  async (config) => {
    try {
      // 获取当前活动账号
      const accounts = msalInstance.getAllAccounts();
      if (accounts.length === 0) {
        console.warn('No accounts found, proceeding without token');
        return config;
      }

      // 使用 access token 调用后端 API
      const result = await msalInstance.acquireTokenSilent({
        account: accounts[0],
        scopes: [`api://${import.meta.env.VITE_AZURE_AD_API_CLIENT_ID}/user_impersonation`],
      });

      config.headers.Authorization = `Bearer ${result.accessToken}`;
    } catch (error) {
      if (error.name === 'InteractionRequiredAuthError') {
        await msalInstance.acquireTokenRedirect({
          scopes: [`api://${import.meta.env.VITE_AZURE_AD_API_CLIENT_ID}/user_impersonation`],
        });
      } else {
        console.warn('Error acquiring token:', error.message);
      }
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器 - 处理错误
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // 处理未授权错误
      console.error('Unauthorized access, please login again');
    }
    return Promise.reject(error);
  }
);

// API请求方法
export const api = {
  // Auth API
  getCurrentUser: async () => {
    try {
      const response = await apiClient.get('/auth/me');
      return response;
    } catch (error) {
      throw error;
    }
  },
  // Redirects API
  createRedirect: (data) => apiClient.post('/redirects', data),
  getRedirects: () => apiClient.get('/redirects'),
  getRedirectById: (id) => apiClient.get(`/redirects/${id}`),
  updateRedirect: (id, data) => apiClient.put(`/redirects/${id}`, data),
  deleteRedirect: (id) => apiClient.delete(`/redirects/${id}`),

  // Admin API
  approveRedirect: (id, data) => apiClient.put(`/admin/approve/${id}`, data),
  getAllRedirects: (params) => apiClient.get('/admin/redirects', { params }),
  exportCsv: () => apiClient.get('/admin/export/csv', { responseType: 'blob' }),

  // Stats API
  getRedirectTrends: (days) => apiClient.get(`/stats/trends/redirects?days=${days}`),
  getClickTrends: (days) => apiClient.get(`/stats/trends/clicks?days=${days}`),
  getTopShortUrls: (days) => apiClient.get(`/stats/top/short-urls?days=${days}`),
  getTopUsers: (days) => apiClient.get(`/stats/top/users?days=${days}`),

  // Notifications API
  getNotifications: () => apiClient.get('/notifications'),
  markNotificationRead: (id) => apiClient.patch(`/notifications/${id}/read`),
  markAllNotificationsRead: () => apiClient.patch('/notifications/read-all'),
};
