/**
 * Сервис для работы с настройками платформы
 */

import api, { handleApiError } from '../config/api';
import { PlatformSettings, ApiResponse } from '../types';

/**
 * Получает настройки платформы
 * @returns Настройки платформы
 */
export const getPlatformSettings = async (): Promise<PlatformSettings> => {
  try {
    const response = await api.get<ApiResponse<PlatformSettings>>('/settings');
    return response.data?.data || response.data || {};
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить настройки'));
  }
};

/**
 * Обновляет настройки платформы (только админ)
 * @param settings - Новые настройки
 * @returns Обновленные настройки
 */
export const updatePlatformSettings = async (settings: Partial<PlatformSettings>): Promise<PlatformSettings> => {
  try {
    const response = await api.put<ApiResponse<PlatformSettings>>('/settings', settings);
    return response.data?.data || response.data || {};
  } catch (error) {
    throw error;
  }
};

