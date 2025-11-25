/**
 * Сервис для управления пользователями и верификацией через API
 */

import api, { handleApiError } from '../config/api';
import { User, VerificationRequest, PaymentRequest, ApiResponse } from '../types';

/**
 * Опции пагинации для пользователей
 */
export interface UserPaginationOptions {
  verified?: boolean;
  limit?: number;
  offset?: number;
}

/**
 * Получает пользователя по ID
 * @param userId - ID пользователя
 * @returns Данные пользователя
 */
export const getUserById = async (userId: string): Promise<User> => {
  try {
    const response = await api.get<ApiResponse<User>>(`/users/${userId}`);
    return (response.data?.data || response.data) as User;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить данные пользователя'));
  }
};

/**
 * Получает всех пользователей для админ-панели
 * @param role - Фильтр по роли
 * @param options - Опции пагинации
 * @returns Список пользователей
 */
export const getAllUsers = async (role: string = 'all', options: UserPaginationOptions = {}): Promise<User[]> => {
  try {
    const params = new URLSearchParams();
    
    if (role !== 'all') params.append('role', role);
    if (options.verified !== undefined) params.append('verified', options.verified.toString());
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get<ApiResponse<{ users: User[] }>>(`/users?${params.toString()}`);
    const responseData = response.data?.data || response.data || { users: [] };
    return (responseData as { users: User[] }).users || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить пользователей'));
  }
};

/**
 * Получает верифицированных производителей
 * @returns Список верифицированных производителей
 */
export const getVerifiedManufacturers = async (): Promise<User[]> => {
  try {
    const response = await api.get<ApiResponse<{ manufacturers: User[] }>>('/users/manufacturers/verified');
    const responseData = response.data?.data || response.data || { manufacturers: [] };
    return (responseData as { manufacturers: User[] }).manufacturers || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить производителей'));
  }
};

/**
 * Опции пагинации для заявок
 */
export interface RequestPaginationOptions {
  limit?: number;
  offset?: number;
}

/**
 * Получает заявки на верификацию производителей
 * @param status - Фильтр по статусу
 * @param options - Опции пагинации
 * @returns Список заявок на верификацию
 */
export const getVerificationRequests = async (status: string = 'pending', options: RequestPaginationOptions = {}): Promise<VerificationRequest[]> => {
  try {
    const params = new URLSearchParams();
    
    if (status !== 'all') params.append('status', status);
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get<ApiResponse<{ requests: VerificationRequest[] }>>(`/verifications/requests?${params.toString()}`);
    const responseData = response.data?.data || response.data || { requests: [] };
    return (responseData as { requests: VerificationRequest[] }).requests || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить заявки на верификацию'));
  }
};

/**
 * Получает свою заявку на верификацию
 * @returns Заявка на верификацию или null
 */
export const getMyVerificationRequest = async (): Promise<VerificationRequest | null> => {
  try {
    const response = await api.get<ApiResponse<VerificationRequest>>('/verifications/my-request');
    return (response.data?.data || response.data) as VerificationRequest;
  } catch (error: any) {
    if (error.status === 404) {
      return null; // Заявка не найдена
    }
    throw new Error(handleApiError(error, 'Не удалось загрузить заявку на верификацию'));
  }
};

/**
 * Одобряет верификацию производителя
 * @param requestId - ID заявки на верификацию
 * @param notes - Заметки админа
 * @returns Результат одобрения
 */
export const approveVerification = async (requestId: string, notes: string = ''): Promise<VerificationRequest> => {
  try {
    const response = await api.put<ApiResponse<VerificationRequest>>(`/verifications/requests/${requestId}/approve`, {
      notes
    });

    return (response.data?.data || response.data) as VerificationRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось одобрить верификацию'));
  }
};

/**
 * Отклоняет верификацию производителя
 * @param requestId - ID заявки на верификацию
 * @param rejectionReason - Причина отклонения
 * @param notes - Заметки админа
 * @returns Результат отклонения
 */
export const rejectVerification = async (requestId: string, rejectionReason: string, notes: string = ''): Promise<VerificationRequest> => {
  try {
    const response = await api.put<ApiResponse<VerificationRequest>>(`/verifications/requests/${requestId}/reject`, {
      rejectionReason,
      notes
    });

    return (response.data?.data || response.data) as VerificationRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отклонить верификацию'));
  }
};

/**
 * Данные для верификации
 */
export interface VerificationData {
  documents?: string[];
  [key: string]: any;
}

/**
 * Отправляет заявку на верификацию производителя
 * @param verificationData - Данные верификации
 * @returns Созданная заявка
 */
export const submitVerificationRequest = async (verificationData: VerificationData): Promise<VerificationRequest> => {
  try {
    const response = await api.post<ApiResponse<VerificationRequest>>('/verifications/request', verificationData);
    
    const responseData = response.data?.data || response.data;
    
    return responseData as VerificationRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отправить заявку на верификацию'));
  }
};

/**
 * Обновляет роль пользователя (только админ)
 * @param userId - ID пользователя
 * @param newRole - Новая роль
 * @returns Обновленные данные пользователя
 */
export const updateUserRole = async (userId: string, newRole: string): Promise<User> => {
  try {
    const response = await api.put<ApiResponse<User>>(`/users/${userId}/role`, {
      role: newRole
    });

    return (response.data?.data || response.data) as User;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось изменить роль пользователя'));
  }
};

/**
 * Данные для обновления пользователя
 */
export interface UpdateUserData {
  name?: string;
  phone?: string;
  verified?: boolean;
  [key: string]: any;
}

/**
 * Обновляет данные пользователя (только админ)
 * @param userId - ID пользователя
 * @param userData - Новые данные пользователя
 * @returns Обновленные данные пользователя
 */
export const updateUser = async (userId: string, userData: UpdateUserData): Promise<User> => {
  try {
    const response = await api.put<ApiResponse<User>>(`/users/${userId}`, userData);
    
    return (response.data?.data || response.data) as User;
  } catch (error: any) {
    const apiError = new Error(handleApiError(error, 'Не удалось обновить данные пользователя')) as Error & { response?: any; status?: number };
    apiError.response = error.response;
    apiError.status = error.response?.status;
    throw apiError;
  }
};

/**
 * Данные для изменения подписки
 */
export interface SubscriptionUpdateData {
  hours?: number;
  days?: number;
  setDate?: string;
}

/**
 * Изменяет подписку пользователя (только админ)
 * @param userId - ID пользователя
 * @param subscriptionData - Данные для изменения подписки
 * @returns Обновленные данные подписки
 */
export const updateUserSubscription = async (userId: string, subscriptionData: SubscriptionUpdateData): Promise<any> => {
  try {
    const response = await api.put<ApiResponse<any>>(`/users/${userId}/subscription`, subscriptionData);
    
    return (response.data?.data || response.data);
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось обновить подписку пользователя'));
  }
};

/**
 * Удаляет пользователя (только админ)
 * @param userId - ID пользователя
 * @returns Результат удаления
 */
export const deleteUser = async (userId: string): Promise<ApiResponse<void>> => {
  try {
    const response = await api.delete<ApiResponse<void>>(`/users/${userId}`);
    return response;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось удалить пользователя'));
  }
};

/**
 * Статистика пользователей
 */
export interface UsersStats {
  total?: number;
  customers?: number;
  manufacturers?: number;
  admins?: number;
  verified?: number;
  [key: string]: any;
}

/**
 * Получает статистику по пользователям
 * @returns Статистика пользователей
 */
export const getUsersStats = async (): Promise<UsersStats> => {
  try {
    const response = await api.get<ApiResponse<UsersStats>>('/users/stats');
    return (response.data?.data || response.data) as UsersStats;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось получить статистику'));
  }
};

/**
 * Получает заявки на оплату подписок
 * @param status - Фильтр по статусу
 * @param options - Опции пагинации
 * @returns Список заявок на оплату
 */
export const getPaymentRequests = async (status: string = 'pending', options: RequestPaginationOptions = {}): Promise<PaymentRequest[]> => {
  try {
    const params = new URLSearchParams();
    
    if (status !== 'all') params.append('status', status);
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get<ApiResponse<{ requests: PaymentRequest[] } | PaymentRequest[]>>(`/payments/requests?${params.toString()}`);
    const responseData = response.data?.data || response.data;
    
    // Поддерживаем обе структуры ответа
    if (Array.isArray(responseData)) {
      return responseData;
    }
    return (responseData as { requests: PaymentRequest[] })?.requests || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить заявки на оплату'));
  }
};

/**
 * Получает свои заявки на оплату
 * @returns Список заявок на оплату
 */
export const getMyPaymentRequests = async (): Promise<PaymentRequest[]> => {
  try {
    const response = await api.get<ApiResponse<{ requests: PaymentRequest[] }>>('/payments/my-requests');
    const responseData = response.data?.data || response.data || { requests: [] };
    return (responseData as { requests: PaymentRequest[] }).requests || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить заявки на оплату'));
  }
};

/**
 * Данные для оплаты
 */
export interface PaymentRequestData {
  amount: number;
  period: string;
  receiptUrl?: string;
  receiptFileName?: string;
}

/**
 * Подает заявку на оплату подписки
 * @param paymentData - Данные оплаты
 * @returns Созданная заявка
 */
export const submitPaymentRequest = async (paymentData: PaymentRequestData): Promise<PaymentRequest> => {
  try {
    const response = await api.post<ApiResponse<PaymentRequest>>('/payments/request', paymentData);
    
    return (response.data?.data || response.data) as PaymentRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отправить заявку на оплату'));
  }
};

/**
 * Одобряет заявку на оплату (только админ)
 * @param requestId - ID заявки на оплату
 * @param notes - Заметки админа
 * @returns Результат одобрения
 */
export const approvePayment = async (requestId: string, notes: string = ''): Promise<PaymentRequest> => {
  try {
    const response = await api.put<ApiResponse<PaymentRequest>>(`/payments/requests/${requestId}/approve`, {
      notes
    });
    
    return (response.data?.data || response.data) as PaymentRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось одобрить оплату'));
  }
};

/**
 * Отклоняет заявку на оплату (только админ)
 * @param requestId - ID заявки на оплату
 * @param rejectionReason - Причина отклонения
 * @param notes - Заметки админа
 * @returns Результат отклонения
 */
export const rejectPayment = async (requestId: string, rejectionReason: string, notes: string = ''): Promise<PaymentRequest> => {
  try {
    const response = await api.put<ApiResponse<PaymentRequest>>(`/payments/requests/${requestId}/reject`, {
      rejectionReason,
      notes
    });
    
    return (response.data?.data || response.data) as PaymentRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отклонить заявку на оплату'));
  }
};

/**
 * Получает статус подписки
 * @returns Статус подписки
 */
export const getSubscriptionStatus = async (): Promise<any> => {
  try {
    const response = await api.get<ApiResponse<any>>('/payments/subscription/status');
    return (response.data?.data || response.data);
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось получить статус подписки'));
  }
};

