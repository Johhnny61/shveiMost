/**
 * Сервис для управления заказами через API
 * Обрабатывает создание заказов, отклики производителей, выбор исполнителя
 */

import api, { handleApiError } from '../config/api';
import { Order, OrderResponse, OrderStatus, ProductionStatus, ApiResponse } from '../types';

/**
 * Данные для создания заказа
 */
export interface CreateOrderData {
  title: string;
  description?: string;
  category: string;
  customCategory?: string;
  quantity: number;
  budget: number;
  deadline: string;
  imageUrls?: string[];
  tags?: string[];
  [key: string]: any;
}

/**
 * Данные для обновления заказа
 */
export interface UpdateOrderData {
  title?: string;
  description?: string;
  category?: string;
  customCategory?: string;
  quantity?: number;
  budget?: number;
  deadline?: string;
  imageUrls?: string[];
  existingImages?: string[];
  tags?: string[];
  [key: string]: any;
}

/**
 * Данные для отклика на заказ
 */
export interface OrderResponseData {
  proposedPrice: number;
  proposedDeadline: string;
  message?: string;
}

/**
 * Фильтры для поиска заказов
 */
export interface OrderFilters {
  status?: OrderStatus;
  category?: string;
  limit?: number;
  offset?: number;
  myOrders?: boolean;
}

/**
 * Статистика заказов
 */
export interface OrdersStats {
  total: number;
  open: number;
  in_progress: number;
  completed: number;
  cancelled: number;
}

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
} as const;

/**
 * Маппинг категорий заказов (английский ключ -> русское название)
 */
export const CATEGORY_MAP: Record<string, string> = {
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
  // Старые значения
  'Футболки': 'Футболки',
  'Толстовки': 'Толстовки',
  'Брюки': 'Брюки',
  'Куртки': 'Куртки',
  'Униформа': 'Униформа'
};

/**
 * Фильтрует валидные URL изображений
 */
const filterValidImageUrls = (urls: (string | { url?: string } | File)[]): string[] => {
  if (!Array.isArray(urls)) return [];
  return urls
    .filter(url => {
      // Игнорируем File объекты
      if (url instanceof File) return false;
      
      // Если это объект, пытаемся извлечь URL
      if (url && typeof url === 'object' && url !== null) {
        if ((url as { url?: string }).url && typeof (url as { url?: string }).url === 'string') {
          return true;
        }
        return false;
      }
      // Строгая проверка: только строки, не пустые, не объекты
      return url && typeof url === 'string' && url.trim().length > 0 && 
             url.trim() !== '{}' && url.trim() !== '[]' && url.trim() !== '[object Object]';
    })
    .map(url => {
      // Если это объект с url, извлекаем url
      if (url && typeof url === 'object' && url !== null && (url as { url?: string }).url) {
        return (url as { url: string }).url;
      }
      return url as string;
    });
};

/**
 * Создает новый заказ от заказчика
 * @param orderData - Данные заказа
 * @param imageUrls - Массив URL изображений
 * @returns Созданный заказ
 */
export const createOrder = async (orderData: CreateOrderData, imageUrls: (string | { url?: string })[] = []): Promise<Order> => {
  try {
    const validImageUrls = filterValidImageUrls(imageUrls.length > 0 ? imageUrls : (orderData.imageUrls || []));

    const response = await api.post<ApiResponse<Order>>('/orders', {
      ...orderData,
      imageUrls: validImageUrls
    });
    
    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось создать заказ'));
  }
};

/**
 * Обновляет существующий заказ
 * @param orderId - ID заказа
 * @param orderData - Обновленные данные заказа
 * @param newImageUrls - Массив новых URL изображений
 * @returns Обновленный заказ
 */
export const updateOrder = async (
  orderId: string, 
  orderData: UpdateOrderData, 
  newImageUrls: (string | File)[] = []
): Promise<Order> => {
  try {
    // ВАЖНО: Проверяем, что newImageUrls не содержит File объекты
    const filteredNewImageUrls = newImageUrls.filter(item => !(item instanceof File)) as string[];

    // Если imageUrls уже есть в orderData, используем их (они уже отфильтрованы)
    // Иначе комбинируем existingImages и newImageUrls
    let finalImageUrls: string[] = [];
    if (orderData.imageUrls !== undefined) {
      // imageUrls уже есть в orderData - используем их
      finalImageUrls = filterValidImageUrls(orderData.imageUrls);
    } else {
      // Комбинируем existingImages и newImageUrls
      const existingUrls = filterValidImageUrls(orderData.existingImages || []);
      const newUrls = filterValidImageUrls(filteredNewImageUrls);
      finalImageUrls = [...existingUrls, ...newUrls];
    }

    const updateData = {
      ...orderData,
      imageUrls: finalImageUrls
    };

    const response = await api.put<ApiResponse<Order>>(`/orders/${orderId}`, updateData);
    
    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось обновить заказ'));
  }
};

/**
 * Получает полные данные заказов с пагинацией (для внутреннего использования)
 * @param filters - Фильтры поиска
 * @returns Полные данные с пагинацией
 */
const getAllOrdersWithPagination = async (filters: OrderFilters = {}): Promise<ApiResponse<{ orders: Order[]; pagination?: any }>> => {
  try {
    const params = new URLSearchParams();
    
    if (filters.status) params.append('status', filters.status);
    if (filters.category) params.append('category', filters.category);
    if (filters.limit) params.append('limit', filters.limit.toString());
    if (filters.offset) params.append('offset', filters.offset.toString());
    if (filters.myOrders !== undefined) params.append('myOrders', filters.myOrders.toString());

    const url = `/orders?${params.toString()}`;
    const response = await api.get<ApiResponse<{ orders: Order[]; pagination?: any }>>(url);
    
    return response;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить заказы'));
  }
};

/**
 * Получает все доступные заказы для текущего пользователя
 * @param filters - Фильтры для поиска
 * @returns Список заказов
 */
export const getAvailableOrders = async (filters: OrderFilters = {}): Promise<Order[]> => {
  const data = await getAllOrdersWithPagination(filters);
  
  // Поддерживаем обе структуры ответа: data.orders и data.data.orders
  const orders = (data as any)?.orders || (data as any)?.data?.orders || [];
  return orders;
};

/**
 * Получает заказы конкретного заказчика
 * @param filters - Фильтры
 * @returns Список заказов заказчика
 */
export const getCustomerOrders = async (filters: OrderFilters = {}): Promise<Order[]> => {
  return getAvailableOrders(filters);
};

/**
 * Получает заказы производителя
 * @param filters - Фильтры
 * @returns Список заказов производителя
 */
export const getManufacturerOrders = async (filters: OrderFilters = {}): Promise<Order[]> => {
  // Передаем параметр myOrders=true чтобы получить только заказы где производитель выбран исполнителем
  const finalFilters = { ...filters, myOrders: true };
  return await getAvailableOrders(finalFilters);
};

/**
 * Получает заказ по ID
 * @param orderId - ID заказа
 * @returns Данные заказа
 */
export const getOrderById = async (orderId: string): Promise<Order> => {
  try {
    const response = await api.get<ApiResponse<Order>>(`/orders/${orderId}`);
    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить заказ'));
  }
};

/**
 * Создает отклик производителя на заказ
 * @param orderId - ID заказа
 * @param responseData - Данные отклика
 * @returns Созданный отклик
 */
export const submitOrderResponse = async (orderId: string, responseData: OrderResponseData): Promise<OrderResponse> => {
  try {
    const response = await api.post<ApiResponse<OrderResponse>>(`/orders/${orderId}/responses`, responseData);

    return (response.data?.data || response.data) as OrderResponse;
  } catch (error: any) {
    // Если отклик уже отправлен (409), выбрасываем специальную ошибку
    if (error?.status === 409 || error?.message?.includes('уже оставили отклик')) {
      throw new Error('Вы уже оставили отклик на этот заказ. Вы можете отредактировать его.');
    }
    throw new Error(handleApiError(error, 'Не удалось отправить отклик на заказ'));
  }
};

/**
 * Обновляет существующий отклик производителя на заказ
 * @param orderId - ID заказа
 * @param responseId - ID отклика
 * @param responseData - Данные отклика
 * @returns Обновленный отклик
 */
export const updateOrderResponse = async (
  orderId: string, 
  responseId: string, 
  responseData: OrderResponseData
): Promise<OrderResponse> => {
  try {
    const response = await api.put<ApiResponse<OrderResponse>>(`/orders/${orderId}/responses/${responseId}`, responseData);
    
    return (response.data?.data || response.data) as OrderResponse;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось обновить отклик'));
  }
};

/**
 * Заказчик выбирает производителя для выполнения заказа
 * @param orderId - ID заказа
 * @param responseId - ID выбранного отклика
 * @returns Обновленный заказ
 */
export const selectManufacturer = async (orderId: string, responseId: string): Promise<Order> => {
  try {
    const response = await api.put<ApiResponse<Order>>(`/orders/${orderId}/select-manufacturer`, {
      responseId
    });

    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось выбрать производителя'));
  }
};

/**
 * Обновляет статус заказа
 * @param orderId - ID заказа
 * @param newStatus - Новый статус
 * @returns Обновленный заказ
 */
export const updateOrderStatus = async (orderId: string, newStatus: OrderStatus): Promise<Order> => {
  try {
    const response = await api.put<ApiResponse<Order>>(`/orders/${orderId}/status`, {
      status: newStatus
    });
    
    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось обновить статус заказа'));
  }
};

/**
 * Обновляет производственный статус заказа
 * @param orderId - ID заказа
 * @param productionStatus - Новый производственный статус
 * @returns Обновленный заказ
 */
export const updateProductionStatus = async (orderId: string, productionStatus: ProductionStatus): Promise<ApiResponse<Order>> => {
  try {
    const response = await api.put<ApiResponse<Order>>(`/orders/${orderId}/production-status`, {
      productionStatus
    });
    
    return response;
  } catch (error) {
    throw error;
  }
};

/**
 * Заказчик подтверждает получение заказа
 * @param orderId - ID заказа
 * @returns Подтвержденный заказ
 */
export const confirmOrderCompletion = async (orderId: string): Promise<Order> => {
  try {
    const response = await api.post<ApiResponse<Order>>(`/orders/${orderId}/confirm-completion`);
    
    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw error;
  }
};

/**
 * Получает детальную информацию о заказе (alias для getOrderById)
 * @param orderId - ID заказа
 * @returns Детали заказа
 */
export const getOrderDetails = async (orderId: string): Promise<Order> => {
  return getOrderById(orderId);
};

/**
 * Получает все заказы для админ-панели
 * @param filters - Фильтры
 * @returns Список всех заказов
 */
export const getAllOrders = async (filters: OrderFilters = {}): Promise<Order[]> => {
  return getAvailableOrders(filters);
};

/**
 * Получает статистику по заказам
 * @returns Статистика заказов
 */
export const getOrdersStats = async (): Promise<OrdersStats> => {
  try {
    const [openOrders, inProgressOrders, completedOrders, cancelledOrders] = await Promise.all([
      getAllOrdersWithPagination({ status: 'open', limit: 1 }),
      getAllOrdersWithPagination({ status: 'in_progress', limit: 1 }),
      getAllOrdersWithPagination({ status: 'completed', limit: 1 }),
      getAllOrdersWithPagination({ status: 'cancelled', limit: 1 })
    ]);

    return {
      total: ((openOrders as any).pagination?.total || 0) + ((inProgressOrders as any).pagination?.total || 0) + 
             ((completedOrders as any).pagination?.total || 0) + ((cancelledOrders as any).pagination?.total || 0),
      open: (openOrders as any).pagination?.total || 0,
      in_progress: (inProgressOrders as any).pagination?.total || 0,
      completed: (completedOrders as any).pagination?.total || 0,
      cancelled: (cancelledOrders as any).pagination?.total || 0
    };
  } catch (error) {
    return {
      total: 0,
      open: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0
    };
  }
};

/**
 * Получить текст производственного статуса
 * @param status - Статус
 * @returns Текст статуса
 */
export const getProductionStatusText = (status: string): string => {
  const texts: Record<string, string> = {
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
 * Получает русское название категории по английскому ключу
 * @param categoryKey - Ключ категории (английский или русский)
 * @returns Русское название категории
 */
export const getCategoryText = (categoryKey: string | null | undefined): string => {
  if (!categoryKey) return 'Не указана';
  return CATEGORY_MAP[categoryKey] || categoryKey;
};

/**
 * Возвращает текст статуса на русском языке
 * @param status - Статус заказа
 * @returns Текст статуса
 */
export const getStatusText = (status: OrderStatus | string): string => {
  const statusTexts: Record<string, string> = {
    'open': 'Открыт',
    'in_progress': 'В работе',
    'completed': 'Завершен',
    'cancelled': 'Отменен'
  };
  
  return statusTexts[status] || status;
};

/**
 * Возвращает CSS классы для стилизации статуса
 * @param status - Статус заказа
 * @returns CSS классы
 */
export const getStatusStyles = (status: OrderStatus | string): string => {
  const statusStyles: Record<string, string> = {
    'open': 'bg-blue-100 text-blue-800',
    'in_progress': 'bg-yellow-100 text-yellow-800',
    'completed': 'bg-green-100 text-green-800',
    'cancelled': 'bg-red-100 text-red-800'
  };
  
  return statusStyles[status] || 'bg-gray-100 text-gray-800';
};

/**
 * Принимает отклик производителя на заказ
 * @param orderId - ID заказа
 * @param responseId - ID отклика (или объект response с полем id)
 * @returns Обновленный заказ
 */
export const acceptResponse = async (orderId: string, responseId: string | { id?: string }): Promise<Order> => {
  try {
    // Поддерживаем как строку responseId, так и объект response
    const id = typeof responseId === 'string' ? responseId : responseId?.id || '';
    
    const response = await api.post<ApiResponse<Order>>(`/orders/${orderId}/responses/${id}/accept`);
    
    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось принять отклик'));
  }
};

/**
 * Отклоняет отклик производителя на заказ
 * @param orderId - ID заказа
 * @param responseId - ID отклика (или объект response с полем id)
 * @param reason - Причина отклонения (опционально)
 * @returns Результат операции
 */
export const rejectResponse = async (
  orderId: string, 
  responseId: string | { id?: string }, 
  reason: string = ''
): Promise<Order> => {
  try {
    // Поддерживаем как строку responseId, так и объект response
    const id = typeof responseId === 'string' ? responseId : responseId?.id || '';
    
    const response = await api.post<ApiResponse<Order>>(`/orders/${orderId}/responses/${id}/reject`, {
      reason
    });
    
    return (response.data?.data || response.data) as Order;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отклонить отклик'));
  }
};

/**
 * Удаляет заказ (только админ)
 * @param orderId - ID заказа
 * @returns Результат операции
 */
export const deleteOrder = async (orderId: string): Promise<ApiResponse<void>> => {
  try {
    const response = await api.delete<ApiResponse<void>>(`/orders/${orderId}`);
    return response;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось удалить заказ'));
  }
};

