/**
 * Сервис для управления пользователями и верификацией через API
 */

import api, { handleApiError } from '../config/api';

/**
 * Получает пользователя по ID
 * @param {string} userId - ID пользователя
 * @returns {Promise<Object>} Данные пользователя
 */
export const getUserById = async (userId) => {
  try {
    const response = await api.get(`/users/${userId}`);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка получения пользователя:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить данные пользователя'));
  }
};

/**
 * Получает всех пользователей для админ-панели
 * @param {string} role - Фильтр по роли
 * @param {Object} options - Опции пагинации
 * @returns {Promise<Object>} Список пользователей с пагинацией
 */
export const getAllUsers = async (role = 'all', options = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (role !== 'all') params.append('role', role);
    if (options.verified !== undefined) params.append('verified', options.verified.toString());
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get(`/users?${params.toString()}`);
    // API возвращает данные в формате { success: true, data: { users: [...], pagination: {...} }, message: "..." }
    const responseData = response.data.data || response.data;
    return responseData.users || []; // Возвращаем только массив пользователей
  } catch (error) {
    console.error('❌ Ошибка получения пользователей:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить пользователей'));
  }
};

/**
 * Получает верифицированных производителей
 * @returns {Promise<Array>} Список верифицированных производителей
 */
export const getVerifiedManufacturers = async () => {
  try {
    const response = await api.get('/users/manufacturers/verified');
    return response.data.manufacturers;
  } catch (error) {
    console.error('❌ Ошибка получения производителей:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить производителей'));
  }
};

/**
 * Получает заявки на верификацию производителей
 * @param {string} status - Фильтр по статусу
 * @param {Object} options - Опции пагинации
 * @returns {Promise<Object>} Список заявок на верификацию
 */
export const getVerificationRequests = async (status = 'pending', options = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (status !== 'all') params.append('status', status);
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get(`/verifications/requests?${params.toString()}`);
    // API возвращает данные в формате { success: true, data: { requests: [...], pagination: {...} }, message: "..." }
    const responseData = response.data.data || response.data;
    return responseData.requests || [];
  } catch (error) {
    console.error('❌ Ошибка получения заявок на верификацию:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить заявки на верификацию'));
  }
};

/**
 * Получает свою заявку на верификацию
 * @returns {Promise<Object>} Заявка на верификацию
 */
export const getMyVerificationRequest = async () => {
  try {
    const response = await api.get('/verifications/my-request');
    return response.data;
  } catch (error) {
    if (error.status === 404) {
      return null; // Заявка не найдена
    }
    console.error('❌ Ошибка получения заявки на верификацию:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить заявку на верификацию'));
  }
};

/**
 * Одобряет верификацию производителя
 * @param {string} requestId - ID заявки на верификацию
 * @param {string} notes - Заметки админа
 * @returns {Promise<Object>} Результат одобрения
 */
export const approveVerification = async (requestId, notes = '') => {
  try {
    const response = await api.put(`/verifications/requests/${requestId}/approve`, {
      notes
    });

    console.log('✅ Верификация одобрена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка одобрения верификации:', error);
    throw new Error(handleApiError(error, 'Не удалось одобрить верификацию'));
  }
};

/**
 * Отклоняет верификацию производителя
 * @param {string} requestId - ID заявки на верификацию
 * @param {string} rejectionReason - Причина отклонения
 * @param {string} notes - Заметки админа
 * @returns {Promise<Object>} Результат отклонения
 */
export const rejectVerification = async (requestId, rejectionReason, notes = '') => {
  try {
    const response = await api.put(`/verifications/requests/${requestId}/reject`, {
      rejectionReason,
      notes
    });

    console.log('❌ Верификация отклонена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отклонения верификации:', error);
    throw new Error(handleApiError(error, 'Не удалось отклонить верификацию'));
  }
};

/**
 * Отправляет заявку на верификацию производителя
 * @param {Object} verificationData - Данные верификации
 * @returns {Promise<Object>} Созданная заявка
 */
export const submitVerificationRequest = async (verificationData) => {
  try {
    const response = await api.post('/verifications/request', verificationData);
    
    // API возвращает данные в формате { success: true, data: {...}, message: "..." }
    const responseData = response.data.data || response.data;
    
    console.log('✅ Заявка на верификацию отправлена');
    return responseData;
  } catch (error) {
    console.error('❌ Ошибка отправки заявки на верификацию:', error);
    throw new Error(handleApiError(error, 'Не удалось отправить заявку на верификацию'));
  }
};

/**
 * Обновляет роль пользователя (только админ)
 * @param {string} userId - ID пользователя
 * @param {string} newRole - Новая роль
 * @returns {Promise<Object>} Обновленные данные пользователя
 */
export const updateUserRole = async (userId, newRole) => {
  try {
    const response = await api.put(`/users/${userId}/role`, {
      role: newRole
    });

    console.log(`✅ Роль пользователя изменена на ${newRole}`);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка изменения роли:', error);
    throw new Error(handleApiError(error, 'Не удалось изменить роль пользователя'));
  }
};

/**
 * Обновляет данные пользователя (только админ)
 * @param {string} userId - ID пользователя
 * @param {Object} userData - Новые данные пользователя
 * @returns {Promise<Object>} Обновленные данные пользователя
 */
export const updateUser = async (userId, userData) => {
  try {
    const response = await api.put(`/users/${userId}`, userData);
    
    console.log('✅ Данные пользователя обновлены');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка обновления пользователя:', error);
    // Сохраняем оригинальную ошибку для доступа к response
    const apiError = new Error(handleApiError(error, 'Не удалось обновить данные пользователя'));
    apiError.response = error.response;
    apiError.status = error.response?.status;
    throw apiError;
  }
};

/**
 * Изменяет подписку пользователя (только админ)
 * @param {string} userId - ID пользователя
 * @param {Object} subscriptionData - Данные для изменения подписки {hours?, days?, setDate?}
 * @returns {Promise<Object>} Обновленные данные подписки
 */
export const updateUserSubscription = async (userId, subscriptionData) => {
  try {
    const response = await api.put(`/users/${userId}/subscription`, subscriptionData);
    
    console.log('✅ Подписка пользователя обновлена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка обновления подписки:', error);
    throw new Error(handleApiError(error, 'Не удалось обновить подписку пользователя'));
  }
};

/**
 * Удаляет пользователя (только админ)
 * @param {string} userId - ID пользователя
 * @returns {Promise<Object>} Результат удаления
 */
export const deleteUser = async (userId) => {
  try {
    const response = await api.delete(`/users/${userId}`);

    console.log('✅ Пользователь удален');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка удаления пользователя:', error);
    throw new Error(handleApiError(error, 'Не удалось удалить пользователя'));
  }
};

/**
 * Получает статистику по пользователям
 * @returns {Promise<Object>} Статистика пользователей
 */
export const getUsersStats = async () => {
  try {
    const response = await api.get('/users/stats');
    // API возвращает данные в формате { success: true, data: {...}, message: "..." }
    return response.data?.data || response.data;
  } catch (error) {
    console.error('❌ Ошибка получения статистики:', error);
    throw new Error(handleApiError(error, 'Не удалось получить статистику'));
  }
};

/**
 * Получает заявки на оплату подписок
 * @param {string} status - Фильтр по статусу
 * @param {Object} options - Опции пагинации
 * @returns {Promise<Object>} Список заявок на оплату
 */
export const getPaymentRequests = async (status = 'pending', options = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (status !== 'all') params.append('status', status);
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get(`/payments/requests?${params.toString()}`);
    // API возвращает данные в формате { success: true, data: { requests: [...], pagination: {...} }, message: "..." }
    const responseData = response.data?.data || response.data;
    return responseData.requests || responseData || [];
  } catch (error) {
    console.error('❌ Ошибка получения заявок на оплату:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить заявки на оплату'));
  }
};

/**
 * Получает свои заявки на оплату
 * @returns {Promise<Array>} Список заявок на оплату
 */
export const getMyPaymentRequests = async () => {
  try {
    const response = await api.get('/payments/my-requests');
    return response.data.requests;
  } catch (error) {
    console.error('❌ Ошибка получения заявок на оплату:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить заявки на оплату'));
  }
};

/**
 * Подает заявку на оплату подписки
 * @param {Object} paymentData - Данные оплаты
 * @returns {Promise<Object>} Созданная заявка
 */
export const submitPaymentRequest = async (paymentData) => {
  try {
    const response = await api.post('/payments/request', paymentData);
    
    console.log('✅ Заявка на оплату отправлена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отправки заявки на оплату:', error);
    throw new Error(handleApiError(error, 'Не удалось отправить заявку на оплату'));
  }
};

/**
 * Одобряет заявку на оплату (только админ)
 * @param {string} requestId - ID заявки на оплату
 * @param {string} notes - Заметки админа
 * @returns {Promise<Object>} Результат одобрения
 */
export const approvePayment = async (requestId, notes = '') => {
  try {
    const response = await api.put(`/payments/requests/${requestId}/approve`, {
      notes
    });
    
    console.log('✅ Оплата одобрена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка одобрения оплаты:', error);
    throw new Error(handleApiError(error, 'Не удалось одобрить оплату'));
      }
};

/**
 * Отклоняет заявку на оплату (только админ)
 * @param {string} requestId - ID заявки на оплату
 * @param {string} rejectionReason - Причина отклонения
 * @param {string} notes - Заметки админа
 * @returns {Promise<Object>} Результат отклонения
 */
export const rejectPayment = async (requestId, rejectionReason, notes = '') => {
  try {
    const response = await api.put(`/payments/requests/${requestId}/reject`, {
      rejectionReason,
      notes
    });
    
    console.log('❌ Заявка на оплату отклонена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отклонения заявки на оплату:', error);
    throw new Error(handleApiError(error, 'Не удалось отклонить заявку на оплату'));
  }
};

/**
 * Получает статус подписки
 * @returns {Promise<Object>} Статус подписки
 */
export const getSubscriptionStatus = async () => {
  try {
    const response = await api.get('/payments/subscription/status');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка получения статуса подписки:', error);
    throw new Error(handleApiError(error, 'Не удалось получить статус подписки'));
  }
};
