/**
 * Сервис для работы с настройками платформы
 */

import api, { handleApiError } from '../config/api';

/**
 * Получает настройки платформы
 * @returns {Promise<Object>} Настройки платформы
 */
export const getPlatformSettings = async () => {
  try {
    const response = await api.get('/settings');
    return response.data?.data || response.data;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить настройки'));
  }
};

/**
 * Обновляет настройки платформы (только админ)
 * @param {Object} settings - Новые настройки
 * @returns {Promise<Object>} Обновленные настройки
 */
export const updatePlatformSettings = async (settings) => {
  try {
    const response = await api.put('/settings', settings);
    return response.data?.data || response.data;
  } catch (error) {
    throw error;
  }
};

