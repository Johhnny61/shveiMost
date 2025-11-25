/**
 * Конфигурация API и утилиты для работы с backend
 * Файловая структура:
 * - Axios экземпляр с базовой конфигурацией
 * - Interceptors для токенов и обработки ошибок
 * - Утилиты для авторизации
 * - WebSocket подключение
 */

import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import { io, Socket } from 'socket.io-client';
import { User, ApiError, ValidationError } from '../types';

// Базовый URL API
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

/**
 * Настройка Axios экземпляра
 */
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  }
});

/**
 * Interceptor для добавления токена авторизации
 */
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('accessToken');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

/**
 * Interceptor для обработки ответов и автоматического обновления токенов
 */
api.interceptors.response.use(
  (response) => {
    // Возвращаем только data для удобства
    return response.data;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Если 401 ошибка и это не повторный запрос
    // НЕ пытаемся обновить токен для запросов на логин/регистрацию/обновление токена
    const isAuthRequest = originalRequest?.url?.includes('/auth/login') || 
                          originalRequest?.url?.includes('/auth/register') ||
                          originalRequest?.url?.includes('/auth/refresh');
    
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRequest) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        if (!refreshToken) {
          // Если нет refresh токена, просто возвращаем оригинальную ошибку
          return Promise.reject(error);
        }

        // Пытаемся обновить токен
        const response = await axios.post<{ data: { accessToken: string } }>(
          `${API_BASE_URL}/auth/refresh`,
          { refreshToken }
        );

        const { accessToken } = response.data.data;
        localStorage.setItem('accessToken', accessToken);

        // Повторяем оригинальный запрос с новым токеном
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        }
        return api(originalRequest);

      } catch (refreshError) {
        // Если обновление токена не удалось, выходим из системы
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        
        // Перенаправляем на страницу входа только если мы не на странице логина
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        
        return Promise.reject(refreshError);
      }
    }

    // Для других ошибок возвращаем стандартный объект ошибки
    // Проверяем, что ответ содержит JSON
    let errorMessage = 'Произошла ошибка';
    let errorData: any = null;
    
    if (error.response) {
      // Проверяем Content-Type ответа
      const contentType = error.response.headers?.['content-type'] || '';
      
      if (contentType.includes('application/json')) {
        // Это JSON ответ
        errorData = error.response.data;
        errorMessage = (errorData as any)?.error || (errorData as any)?.message || error.message || 'Произошла ошибка';
      } else {
        // Это не JSON (возможно HTML или текст)
        errorMessage = `Ошибка сервера: ${error.response.status} ${error.response.statusText}`;
      }
    } else if (error.message) {
      errorMessage = error.message;
    }
    
    return Promise.reject<ApiError>({
      message: errorMessage,
      status: error.response?.status,
      data: errorData || error.response?.data
    });
  }
);

/**
 * WebSocket подключение
 */
let socket: Socket | null = null;

/**
 * Инициализация WebSocket подключения
 */
export const initSocket = (): Socket | null => {
  const token = localStorage.getItem('accessToken');
  if (!token || socket?.connected) return socket;

  const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:3001';
  
  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling']
  });

  socket.on('connect', () => {
    console.log('✅ WebSocket подключен:', socket?.id);
  });

  socket.on('disconnect', () => {
    console.log('❌ WebSocket отключен');
  });

  socket.on('connect_error', (error) => {
    console.error('❌ Ошибка подключения WebSocket:', error);
  });

  return socket;
};

/**
 * Получение текущего WebSocket подключения
 */
export const getSocket = (): Socket | null => socket;

/**
 * Отключение WebSocket
 */
export const disconnectSocket = (): void => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

/**
 * Утилиты для работы с токенами
 */
export const setAuthTokens = (accessToken: string, refreshToken?: string): void => {
  localStorage.setItem('accessToken', accessToken);
  if (refreshToken) {
    localStorage.setItem('refreshToken', refreshToken);
  }
};

export const clearAuthTokens = (): void => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  disconnectSocket();
};

export const isAuthenticated = (): boolean => {
  return !!localStorage.getItem('accessToken');
};

/**
 * Утилиты для работы с пользователем
 */
export const setUser = (user: User): void => {
  localStorage.setItem('user', JSON.stringify(user));
};

export const getUser = (): User | null => {
  try {
    const user = localStorage.getItem('user');
    return user ? JSON.parse(user) : null;
  } catch (error) {
    console.error('Ошибка парсинга данных пользователя:', error);
    return null;
  }
};

export const getCurrentUser = (): User | null => {
  return getUser();
};

/**
 * Утилиты для работы с ролями
 */
export const hasRole = (role: string): boolean => {
  const user = getUser();
  return user?.role === role;
};

export const isAdmin = (): boolean => hasRole('admin');
export const isManufacturer = (): boolean => hasRole('manufacturer') || hasRole('tester_manufacturer');
export const isCustomer = (): boolean => hasRole('customer') || hasRole('tester_customer');
export const isTester = (): boolean => {
  const user = getUser();
  return user?.role?.startsWith('tester_') || false;
};

/**
 * Утилиты для форматирования данных
 */
export const formatDate = (dateString: string | null | undefined): string => {
  if (!dateString) return 'Не указано';
  
  try {
    return new Date(dateString).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (error) {
    return 'Неверная дата';
  }
};

export const formatCurrency = (amount: number | null | undefined): string => {
  if (!amount && amount !== 0) return 'Не указано';
  
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'KGS',
    minimumFractionDigits: 0
  }).format(amount);
};

export const formatFileSize = (bytes: number | null | undefined): string => {
  if (!bytes) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Утилиты для обработки ошибок
 */
export const handleApiError = (error: unknown, defaultMessage: string = 'Произошла ошибка'): string => {
  // Если это строка, возвращаем её
  if (typeof error === 'string') {
    return error;
  }
  
  const apiError = error as ApiError;
  
  // Если есть сообщение об ошибке
  if (apiError?.message) {
    return apiError.message;
  }
  
  // Если есть ответ от сервера с ошибкой
  if (apiError?.data) {
    const data = apiError.data;
    
    // Если это объект с полем error
    if (data.error) {
      return data.error;
    }
    
    // Если это строка (не JSON)
    if (typeof data === 'string') {
      return data;
    }
    
    // Если есть details с массивом ошибок
    if (data.details && Array.isArray(data.details) && data.details.length > 0) {
      return data.details[0].msg || data.details[0].message || data.error || defaultMessage;
    }
  }
  
  // Если есть статус код
  if (apiError?.status) {
    const status = apiError.status;
    if (status === 400) return 'Неверный запрос';
    if (status === 401) return 'Требуется авторизация';
    if (status === 403) return 'Доступ запрещен';
    if (status === 404) return 'Ресурс не найден';
    if (status === 413) return 'Размер файла слишком большой';
    if (status === 500) return 'Ошибка сервера';
  }
  
  return defaultMessage;
};

export const showNotification = (message: string, type: 'info' | 'error' | 'success' | 'warning' = 'info'): void => {
  // Можно интегрировать с toast библиотекой
  console.log(`${type.toUpperCase()}: ${message}`);
  
  // Временное решение - простой alert для важных сообщений
  if (type === 'error') {
    alert(`Ошибка: ${message}`);
  }
};

export default api;

