/**
 * Сервис для управления заказами через API
 * Обрабатывает создание заказов, отклики производителей, выбор исполнителя
 */

import api, { handleApiError } from '../config/api';

/**
 * Создает новый заказ от заказчика
 * @param {Object} orderData - Данные заказа
 * @param {Array} imageUrls - Массив URL изображений
 * @returns {Promise<Object>} Созданный заказ
 */
export const createOrder = async (orderData, imageUrls = []) => {
  try {
    // Функция для фильтрации валидных URL изображений
    const filterValidImageUrls = (urls) => {
      if (!Array.isArray(urls)) return [];
      return urls.filter(url => {
        // Если это объект, пытаемся извлечь URL
        if (url && typeof url === 'object' && url !== null) {
          if (url.url && typeof url.url === 'string') {
            return url.url;
          }
          return false;
        }
        // Строгая проверка: только строки, не пустые, не объекты
        return url && typeof url === 'string' && typeof url !== 'object' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]' && url.trim() !== '[object Object]';
      }).map(url => {
        // Если это объект с url, извлекаем url
        if (url && typeof url === 'object' && url !== null && url.url) {
          return url.url;
        }
        return url;
      });
    };

    const validImageUrls = filterValidImageUrls(imageUrls.length > 0 ? imageUrls : (orderData.imageUrls || []));

    const response = await api.post('/orders', {
      ...orderData,
      imageUrls: validImageUrls
    });
    
    console.log('✅ Заказ создан:', response.data.id);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка создания заказа:', error);
    throw new Error(handleApiError(error, 'Не удалось создать заказ'));
  }
};

/**
 * Обновляет существующий заказ
 * @param {string} orderId - ID заказа
 * @param {Object} orderData - Обновленные данные заказа
 * @param {Array} newImageUrls - Массив новых URL изображений
 * @returns {Promise<Object>} Обновленный заказ
 */
export const updateOrder = async (orderId, orderData, newImageUrls = []) => {
  try {
    // Функция для фильтрации валидных URL изображений
    const filterValidImageUrls = (urls) => {
      if (!Array.isArray(urls)) return [];
      return urls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        return url && typeof url === 'string' && typeof url !== 'object' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]' && url.trim() !== '[object Object]';
      });
    };

    // ВАЖНО: Проверяем, что newImageUrls не содержит File объекты
    if (newImageUrls && newImageUrls.length > 0) {
      const hasFileObjects = newImageUrls.some(item => item instanceof File);
      if (hasFileObjects) {
        // Фильтруем File объекты
        newImageUrls = newImageUrls.filter(item => !(item instanceof File));
      }
    }

    // Если imageUrls уже есть в orderData, используем их (они уже отфильтрованы)
    // Иначе комбинируем existingImages и newImageUrls
    let finalImageUrls = [];
    if (orderData.imageUrls !== undefined) {
      // imageUrls уже есть в orderData - используем их
      finalImageUrls = filterValidImageUrls(orderData.imageUrls);
    } else {
      // Комбинируем existingImages и newImageUrls
      const existingUrls = filterValidImageUrls(orderData.existingImages || []);
      const newUrls = filterValidImageUrls(newImageUrls);
      finalImageUrls = [...existingUrls, ...newUrls];
    }

    const updateData = {
      ...orderData,
      imageUrls: finalImageUrls
    };

    const response = await api.put(`/orders/${orderId}`, updateData);
    
    console.log('✅ Заказ обновлен:', orderId);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка обновления заказа:', error);
    throw new Error(handleApiError(error, 'Не удалось обновить заказ'));
  }
};

/**
 * Получает полные данные заказов с пагинацией (для внутреннего использования)
 * @param {Object} filters - Фильтры поиска
 * @returns {Promise<Object>} Полные данные с пагинацией
 */
const getAllOrdersWithPagination = async (filters = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (filters.status) params.append('status', filters.status);
    if (filters.category) params.append('category', filters.category);
    if (filters.limit) params.append('limit', filters.limit.toString());
    if (filters.offset) params.append('offset', filters.offset.toString());
    if (filters.myOrders !== undefined) params.append('myOrders', filters.myOrders.toString());

    const url = `/orders?${params.toString()}`;
    const response = await api.get(url);
    
    return response.data; // Возвращаем полные данные с пагинацией
  } catch (error) {
    console.error('Ошибка получения заказов:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить заказы'));
  }
};

/**
 * Получает все доступные заказы для текущего пользователя
 * @param {Object} filters - Фильтры для поиска
 * @returns {Promise<Array>} Список заказов
 */
export const getAvailableOrders = async (filters = {}) => {
  const data = await getAllOrdersWithPagination(filters);
  
  // Поддерживаем обе структуры ответа: data.orders и data.data.orders
  const orders = data?.orders || data?.data?.orders || [];
  return orders; // Возвращаем только массив заказов
};

/**
 * Получает заказы конкретного заказчика
 * @param {Object} filters - Фильтры
 * @returns {Promise<Object>} Список заказов заказчика
 */
export const getCustomerOrders = async (filters = {}) => {
  return getAvailableOrders(filters);
};

/**
 * Получает заказы производителя
 * @param {Object} filters - Фильтры
 * @returns {Promise<Object>} Список заказов производителя
 */
export const getManufacturerOrders = async (filters = {}) => {
  // Передаем параметр myOrders=true чтобы получить только заказы где производитель выбран исполнителем
  const finalFilters = { ...filters, myOrders: true };
  return await getAvailableOrders(finalFilters);
};

/**
 * Получает заказ по ID
 * @param {string} orderId - ID заказа
 * @returns {Promise<Object>} Данные заказа
 */
export const getOrderById = async (orderId) => {
  try {
    // Axios interceptor уже возвращает response.data, который содержит { success: true, data: {...}, message: "..." }
    const response = await api.get(`/orders/${orderId}`);
    // response уже содержит { success: true, data: {...}, message: "..." }
    // Возвращаем data из ответа
    return response.data || response;
  } catch (error) {
    console.error('❌ Ошибка получения заказа:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить заказ'));
  }
};

/**
 * Создает отклик производителя на заказ
 * @param {string} orderId - ID заказа
 * @param {Object} responseData - Данные отклика
 * @returns {Promise<Object>} Созданный отклик
 */
export const submitOrderResponse = async (orderId, responseData) => {
  try {
    // api.post уже возвращает response.data благодаря interceptor
    // Структура ответа: { success: true, data: {...}, message: "..." }
    const response = await api.post(`/orders/${orderId}/responses`, responseData);

    console.log('✅ Отклик на заказ отправлен');
    // response уже является объектом { success, data, message } благодаря interceptor
    // Возвращаем data из ответа
    return response?.data || response;
  } catch (error) {
    console.error('❌ Ошибка отправки отклика:', error);
    // Если отклик уже отправлен (409), выбрасываем специальную ошибку
    if (error?.status === 409 || error?.message?.includes('уже оставили отклик')) {
      throw new Error('Вы уже оставили отклик на этот заказ. Вы можете отредактировать его.');
    }
    throw new Error(handleApiError(error, 'Не удалось отправить отклик на заказ'));
  }
};

/**
 * Обновляет существующий отклик производителя на заказ
 * @param {string} orderId - ID заказа
 * @param {string} responseId - ID отклика
 * @param {Object} responseData - Данные отклика (proposedPrice, proposedDeadline, message)
 * @returns {Promise<Object>} Обновленный отклик
 */
export const updateOrderResponse = async (orderId, responseId, responseData) => {
  try {
    const response = await api.put(`/orders/${orderId}/responses/${responseId}`, responseData);
    
    console.log('✅ Отклик обновлен');
    return response?.data || response;
  } catch (error) {
    console.error('❌ Ошибка обновления отклика:', error);
    throw new Error(handleApiError(error, 'Не удалось обновить отклик'));
  }
};

/**
 * Заказчик выбирает производителя для выполнения заказа
 * @param {string} orderId - ID заказа
 * @param {string} responseId - ID выбранного отклика
 * @returns {Promise<Object>} Обновленный заказ
 */
export const selectManufacturer = async (orderId, responseId) => {
  try {
    const response = await api.put(`/orders/${orderId}/select-manufacturer`, {
      responseId
    });

    console.log('✅ Производитель выбран для заказа');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка выбора производителя:', error);
    throw new Error(handleApiError(error, 'Не удалось выбрать производителя'));
  }
};

/**
 * Обновляет статус заказа
 * @param {string} orderId - ID заказа
 * @param {string} newStatus - Новый статус
 * @returns {Promise<Object>} Обновленный заказ
 */
export const updateOrderStatus = async (orderId, newStatus) => {
  try {
    const response = await api.put(`/orders/${orderId}/status`, {
      status: newStatus
    });
    
    console.log('✅ Статус заказа обновлен:', newStatus);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка обновления статуса:', error);
    throw new Error(handleApiError(error, 'Не удалось обновить статус заказа'));
  }
};

/**
 * Обновляет производственный статус заказа
 * @param {string} orderId - ID заказа
 * @param {string} productionStatus - Новый производственный статус
 * @returns {Promise<Object>} Обновленный заказ
 */
export const updateProductionStatus = async (orderId, productionStatus) => {
  try {
    // Axios interceptor уже возвращает response.data, который содержит { success: true, data: {...}, message: "..." }
    const response = await api.put(`/orders/${orderId}/production-status`, {
      productionStatus
    });
    
    console.log('✅ Производственный статус обновлен:', productionStatus);
    console.log('📦 Полный ответ API:', response);
    // response уже содержит { success: true, data: {...}, message: "..." }
    // Возвращаем весь response, чтобы компонент мог получить data
    return response;
  } catch (error) {
    console.error('❌ Ошибка обновления производственного статуса:', error);
    throw error;
  }
};

/**
 * Заказчик подтверждает получение заказа
 * @param {string} orderId - ID заказа
 * @returns {Promise<Object>} Подтвержденный заказ
 */
export const confirmOrderCompletion = async (orderId) => {
  try {
    console.log('📤 Отправка запроса на подтверждение заказа:', orderId);
    // Axios interceptor уже возвращает response.data, поэтому response уже содержит данные
    const response = await api.post(`/orders/${orderId}/confirm-completion`);
    
    console.log('✅ Заказ подтвержден заказчиком:', response);
    // response уже содержит { success: true, data: {...}, message: "..." }
    return response?.data || response;
  } catch (error) {
    console.error('❌ Ошибка подтверждения заказа:', error);
    console.error('❌ Детали ошибки:', {
      message: error?.message,
      status: error?.status,
      data: error?.data,
      response: error?.response
    });
    throw error;
  }
};

/**
 * Получает детальную информацию о заказе (alias для getOrderById)
 * @param {string} orderId - ID заказа
 * @returns {Promise<Object>} Детали заказа
 */
export const getOrderDetails = async (orderId) => {
  return getOrderById(orderId);
};

/**
 * Получает все заказы для админ-панели
 * @param {Object} filters - Фильтры
 * @returns {Promise<Object>} Список всех заказов
 */
export const getAllOrders = async (filters = {}) => {
  return getAvailableOrders(filters);
};

/**
 * Получает статистику по заказам
 * @returns {Promise<Object>} Статистика заказов
 */
export const getOrdersStats = async () => {
  try {
    // Получаем заказы с разными статусами
    const [openOrders, inProgressOrders, completedOrders, cancelledOrders] = await Promise.all([
      getAllOrdersWithPagination({ status: 'open', limit: 1 }),
      getAllOrdersWithPagination({ status: 'in_progress', limit: 1 }),
      getAllOrdersWithPagination({ status: 'completed', limit: 1 }),
      getAllOrdersWithPagination({ status: 'cancelled', limit: 1 })
    ]);

    return {
      total: (openOrders.pagination?.total || 0) + (inProgressOrders.pagination?.total || 0) + 
             (completedOrders.pagination?.total || 0) + (cancelledOrders.pagination?.total || 0),
      open: openOrders.pagination?.total || 0,
      inProgress: inProgressOrders.pagination?.total || 0,
      completed: completedOrders.pagination?.total || 0,
      cancelled: cancelledOrders.pagination?.total || 0
    };
  } catch (error) {
    console.error('❌ Ошибка получения статистики:', error);
    return {
      total: 0,
      open: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0
    };
  }
};

/**
 * Производственные статусы заказа (константы)
 */
export const PRODUCTION_STATUSES = {
  AWAITING_PAYMENT: 'awaiting_payment',
  MATERIALS_PURCHASE: 'materials_purchase',
  PATTERN_DEVELOPMENT: 'pattern_development',
  CUTTING_PREP: 'cutting_prep',
  SEWING: 'sewing',
  QUALITY_CONTROL: 'quality_control',
  PACKAGING: 'packaging',
  SHIPPED: 'shipped',
  AWAITING_FINAL_PAYMENT: 'awaiting_final_payment',
  AWAITING_CONFIRMATION: 'awaiting_confirmation'
};

/**
 * Получить текст производственного статуса
 * @param {string} status - Статус
 * @returns {string} Текст статуса
 */
export const getProductionStatusText = (status) => {
  const texts = {
    [PRODUCTION_STATUSES.AWAITING_PAYMENT]: '💰 Ожидание оплаты',
    [PRODUCTION_STATUSES.MATERIALS_PURCHASE]: '🛒 Закупка материалов',
    [PRODUCTION_STATUSES.PATTERN_DEVELOPMENT]: '📐 Разработка лекала',
    [PRODUCTION_STATUSES.CUTTING_PREP]: '✂️ Подготовка кроя',
    [PRODUCTION_STATUSES.SEWING]: '🧵 Пошив',
    [PRODUCTION_STATUSES.QUALITY_CONTROL]: '✅ Контроль качества',
    [PRODUCTION_STATUSES.PACKAGING]: '📦 Упаковка',
    [PRODUCTION_STATUSES.SHIPPED]: '🚚 Отправлено',
    [PRODUCTION_STATUSES.AWAITING_FINAL_PAYMENT]: '💵 Ожидание полной оплаты',
    [PRODUCTION_STATUSES.AWAITING_CONFIRMATION]: '⏳ Ожидание подтверждения',
    'customer_confirmed': '✅ Подтверждено заказчиком'
  };
  
  return texts[status] || status;
};

/**
 * Возвращает текст статуса на русском языке
 * @param {string} status - Статус заказа
 * @returns {string} Текст статуса
 */
/**
 * Маппинг категорий заказов (английский ключ -> русское название)
 */
export const CATEGORY_MAP = {
  'dresses': 'Платья',
  'pants': 'Брюки/Джинсы',
  'shirts': 'Рубашки/Блузки',
  'outerwear': 'Верхняя одежда',
  'underwear': 'Нижнее белье',
  'children': 'Детская одежда',
  'sportswear': 'Спортивная одежда',
  'accessories': 'Аксессуары',
  'other': 'Другое',
  // Обратная совместимость с русскими названиями
  'Платья': 'Платья',
  'Брюки/Джинсы': 'Брюки/Джинсы',
  'Рубашки/Блузки': 'Рубашки/Блузки',
  'Верхняя одежда': 'Верхняя одежда',
  'Нижнее белье': 'Нижнее белье',
  'Детская одежда': 'Детская одежда',
  'Спортивная одежда': 'Спортивная одежда',
  'Аксессуары': 'Аксессуары',
  'Другое': 'Другое',
  // Старые значения из EditOrderModal
  'Футболки': 'Футболки',
  'Толстовки': 'Толстовки',
  'Брюки': 'Брюки',
  'Куртки': 'Куртки',
  'Униформа': 'Униформа'
};

/**
 * Получает русское название категории по английскому ключу
 * @param {string} categoryKey - Ключ категории (английский или русский)
 * @returns {string} Русское название категории
 */
export const getCategoryText = (categoryKey) => {
  if (!categoryKey) return 'Не указана';
  return CATEGORY_MAP[categoryKey] || categoryKey; // Если ключ не найден, возвращаем как есть
};

export const getStatusText = (status) => {
  const statusTexts = {
    'open': 'Открыт',
    'in_progress': 'В работе',
    'completed': 'Завершен',
    'cancelled': 'Отменен'
  };
  
  return statusTexts[status] || status;
};

/**
 * Возвращает CSS классы для стилизации статуса
 * @param {string} status - Статус заказа
 * @returns {string} CSS классы
 */
export const getStatusStyles = (status) => {
  const statusStyles = {
    'open': 'bg-blue-100 text-blue-800',
    'in_progress': 'bg-yellow-100 text-yellow-800',
    'completed': 'bg-green-100 text-green-800',
    'cancelled': 'bg-red-100 text-red-800'
  };
  
  return statusStyles[status] || 'bg-gray-100 text-gray-800';
};

/**
 * Принимает отклик производителя на заказ
 * @param {string} orderId - ID заказа
 * @param {string} responseId - ID отклика (или объект response с полем id)
 * @returns {Promise<Object>} Обновленный заказ
 */
export const acceptResponse = async (orderId, responseId) => {
  try {
    // Поддерживаем как строку responseId, так и объект response
    const id = typeof responseId === 'string' ? responseId : responseId?.id || responseId;
    
    const response = await api.post(`/orders/${orderId}/responses/${id}/accept`);
    
    console.log('✅ Отклик принят');
    return response?.data || response;
  } catch (error) {
    console.error('❌ Ошибка принятия отклика:', error);
    throw new Error(handleApiError(error, 'Не удалось принять отклик'));
  }
};

/**
 * Отклоняет отклик производителя на заказ
 * @param {string} orderId - ID заказа
 * @param {string} responseId - ID отклика (или объект response с полем id)
 * @param {string} reason - Причина отклонения (опционально)
 * @returns {Promise<Object>} Результат операции
 */
export const rejectResponse = async (orderId, responseId, reason = '') => {
  try {
    // Поддерживаем как строку responseId, так и объект response
    const id = typeof responseId === 'string' ? responseId : responseId?.id || responseId;
    
    const response = await api.post(`/orders/${orderId}/responses/${id}/reject`, {
      reason
    });
    
    console.log('✅ Отклик отклонен');
    return response?.data || response;
  } catch (error) {
    console.error('❌ Ошибка отклонения отклика:', error);
    throw new Error(handleApiError(error, 'Не удалось отклонить отклик'));
  }
};

/**
 * Удаляет заказ (только админ)
 * @param {string} orderId - ID заказа
 * @returns {Promise<Object>} Результат операции
 */
export const deleteOrder = async (orderId) => {
  try {
    const response = await api.delete(`/orders/${orderId}`);
    
    console.log('✅ Заказ удален:', orderId);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка удаления заказа:', error);
    throw new Error(handleApiError(error, 'Не удалось удалить заказ'));
  }
};
