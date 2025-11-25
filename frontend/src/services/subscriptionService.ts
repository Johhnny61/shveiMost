/**
 * Сервис для управления подписками и платежами через API
 */

import api, { handleApiError } from '../config/api';
import { PaymentRequest, ApiResponse, UploadResponse } from '../types';
import { uploadPaymentReceipt } from './uploadService';

/**
 * Интерфейс для данных подписки
 */
export interface SubscriptionData {
  subscriptionType?: 'free' | 'paid';
  hasActiveSubscription?: boolean;
  subscriptionEndDate?: string;
}

/**
 * Интерфейс для данных оплаты
 */
export interface PaymentData {
  amount: number;
  period: 'month' | 'quarter' | 'year';
  receiptUrl?: string;
  receiptFileName?: string;
}

/**
 * Интерфейс для плана подписки
 */
export interface SubscriptionPlan {
  id: string;
  name: string;
  period: 'month' | 'year';
  price: number;
  duration: string;
  description: string;
  savings?: number;
}

/**
 * Интерфейс для информации о стоимости
 */
export interface PriceInfo {
  amount: number;
  currency: string;
  period: string;
  discount: number;
}

/**
 * Интерфейс для статуса заявки на оплату
 */
export interface PaymentRequestStatus {
  text: string;
  style: string;
  icon: string;
}

/**
 * Получает статус подписки текущего пользователя
 * @returns Статус подписки
 */
export const getSubscriptionStatus = async (): Promise<SubscriptionData> => {
  try {
    const response = await api.get<ApiResponse<SubscriptionData>>('/payments/subscription/status');
    return (response.data?.data || response.data) as SubscriptionData;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось получить статус подписки'));
  }
};

/**
 * Подает заявку на оплату подписки
 * @param paymentData - Данные оплаты
 * @returns Созданная заявка
 */
export const submitPaymentRequest = async (paymentData: PaymentData): Promise<PaymentRequest> => {
  try {
    const requestData = {
      amount: parseInt(String(paymentData.amount), 10),
      period: paymentData.period,
      receiptUrl: paymentData.receiptUrl,
      receiptFileName: paymentData.receiptFileName
    };
    
    const response = await api.post<ApiResponse<PaymentRequest>>('/payments/request', requestData);
    
    return (response.data?.data || response.data) as PaymentRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отправить заявку на оплату'));
  }
};

/**
 * Получает историю заявок на оплату текущего пользователя
 * @returns История заявок на оплату
 */
export const getPaymentHistory = async (): Promise<PaymentRequest[]> => {
  try {
    const response = await api.get<ApiResponse<{ requests: PaymentRequest[] }>>('/payments/my-requests');
    const responseData = response.data?.data || response.data || { requests: [] };
    return (responseData as { requests: PaymentRequest[] }).requests || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить историю платежей'));
  }
};

/**
 * Проверяет активность подписки
 * @param subscription - Данные подписки
 * @returns Активна ли подписка
 */
export const isSubscriptionActive = (subscription: SubscriptionData | null): boolean => {
  if (!subscription) return false;
  
  // Для заказчиков подписка всегда активна (бесплатная)
  if (subscription.subscriptionType === 'free') {
    return true;
  }

  // Для производителей проверяем дату окончания
  if (subscription.subscriptionEndDate) {
    const endDate = new Date(subscription.subscriptionEndDate);
    const now = new Date();
    return endDate > now;
  }

  return subscription.hasActiveSubscription || false;
};

/**
 * Получает количество дней до окончания подписки
 * @param subscription - Данные подписки
 * @returns Количество дней или null если подписка бессрочная/неактивна
 */
export const getDaysUntilExpiration = (subscription: SubscriptionData | null): number | null => {
  if (!subscription || subscription.subscriptionType === 'free') {
    return null; // Бесплатная подписка не истекает
  }

  if (subscription.subscriptionEndDate) {
    const endDate = new Date(subscription.subscriptionEndDate);
    const now = new Date();
    const diffTime = endDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return diffDays > 0 ? diffDays : 0;
  }

  return null;
};

/**
 * Получает текст статуса подписки
 * @param subscription - Данные подписки
 * @returns Текст статуса
 */
export const getSubscriptionStatusText = (subscription: SubscriptionData | null): string => {
  if (!subscription) {
    return 'Статус неизвестен';
  }

  if (subscription.subscriptionType === 'free') {
    return 'Бесплатная подписка';
  }

  if (!subscription.hasActiveSubscription) {
    return 'Подписка неактивна';
  }

  const daysLeft = getDaysUntilExpiration(subscription);
  
  if (daysLeft === null) {
    return 'Активная подписка';
  }

  if (daysLeft > 30) {
    return 'Активная подписка';
  } else if (daysLeft > 0) {
    return `Осталось ${daysLeft} дней`;
  } else {
    return 'Подписка истекла';
  }
};

/**
 * Получает CSS класс для статуса подписки
 * @param subscription - Данные подписки
 * @returns CSS классы
 */
export const getSubscriptionStatusStyle = (subscription: SubscriptionData | null): string => {
  if (!subscription) {
    return 'bg-gray-100 text-gray-800';
  }

  if (subscription.subscriptionType === 'free') {
    return 'bg-green-100 text-green-800';
  }

  if (!subscription.hasActiveSubscription) {
    return 'bg-red-100 text-red-800';
  }

  const daysLeft = getDaysUntilExpiration(subscription);
  
  if (daysLeft === null || daysLeft > 30) {
    return 'bg-green-100 text-green-800';
  } else if (daysLeft > 7) {
    return 'bg-yellow-100 text-yellow-800';
  } else if (daysLeft > 0) {
    return 'bg-orange-100 text-orange-800';
  } else {
    return 'bg-red-100 text-red-800';
  }
};

/**
 * Рассчитывает стоимость подписки
 * @param period - Период подписки (month/year)
 * @returns Информация о стоимости
 */
export const getSubscriptionPrice = (period: 'month' | 'year'): PriceInfo => {
  const prices: Record<'month' | 'year', PriceInfo> = {
    month: {
      amount: 1500, // 1500 сом в месяц
      currency: 'KGS',
      period: 'месяц',
      discount: 0
    },
    year: {
      amount: 15000, // 15000 сом в год (скидка 2 месяца)
      currency: 'KGS',
      period: 'год',
      discount: 3000 // экономия 3000 сом
    }
  };

  return prices[period] || prices.month;
};

/**
 * Форматирует сумму в валюте
 * @param amount - Сумма
 * @param currency - Валюта
 * @returns Отформатированная сумма
 */
export const formatPrice = (amount: number, currency: string = 'KGS'): string => {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 0
  }).format(amount);
};

/**
 * Проверяет необходимость продления подписки
 * @param subscription - Данные подписки
 * @param warningDays - За сколько дней предупреждать (по умолчанию 7)
 * @returns Нужно ли показывать уведомление о продлении
 */
export const shouldShowRenewalWarning = (subscription: SubscriptionData | null, warningDays: number = 7): boolean => {
  if (!subscription || subscription.subscriptionType === 'free') {
    return false;
  }

  if (!subscription.hasActiveSubscription) {
    return true; // Подписка уже неактивна
  }

  const daysLeft = getDaysUntilExpiration(subscription);
  return daysLeft !== null && daysLeft <= warningDays;
};

/**
 * Получает статус заявки на оплату
 * @param status - Статус заявки
 * @returns Информация о статусе
 */
export const getPaymentRequestStatus = (status: string): PaymentRequestStatus => {
  const statuses: Record<string, PaymentRequestStatus> = {
    pending: {
      text: 'На рассмотрении',
      style: 'bg-yellow-100 text-yellow-800',
      icon: '⏳'
    },
    approved: {
      text: 'Одобрена',
      style: 'bg-green-100 text-green-800',
      icon: '✅'
    },
    rejected: {
      text: 'Отклонена',
      style: 'bg-red-100 text-red-800',
      icon: '❌'
    }
  };

  return statuses[status] || {
    text: status,
    style: 'bg-gray-100 text-gray-800',
    icon: '❓'
  };
};

/**
 * Получает все заявки на оплату (для администратора)
 * @returns Список всех заявок на оплату
 */
export const getPaymentRequests = async (): Promise<PaymentRequest[]> => {
  try {
    const response = await api.get<ApiResponse<{ requests: PaymentRequest[] }>>('/payments/all-requests');
    const responseData = response.data?.data || response.data || { requests: [] };
    return (responseData as { requests: PaymentRequest[] }).requests || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось получить заявки на оплату'));
  }
};

/**
 * Одобряет заявку на оплату (для администратора)
 * @param requestId - ID заявки на оплату
 * @param notes - Примечания администратора
 * @returns Обновленная заявка
 */
export const approvePayment = async (requestId: string, notes: string = ''): Promise<PaymentRequest> => {
  try {
    const response = await api.put<ApiResponse<PaymentRequest>>(`/payments/requests/${requestId}/approve`, { notes });
    
    return (response.data?.data || response.data) as PaymentRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось одобрить заявку'));
  }
};

/**
 * Отклоняет заявку на оплату (для администратора)
 * @param requestId - ID заявки на оплату
 * @param reason - Причина отклонения
 * @returns Обновленная заявка
 */
export const rejectPayment = async (requestId: string, reason: string): Promise<PaymentRequest> => {
  try {
    const response = await api.put<ApiResponse<PaymentRequest>>(`/payments/requests/${requestId}/reject`, { 
      rejectionReason: reason 
    });
    
    return (response.data?.data || response.data) as PaymentRequest;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отклонить заявку'));
  }
};

/**
 * Рассчитывает дату окончания подписки
 * @param currentEndDate - Текущая дата окончания (или null)
 * @param period - Период подписки (month/year)
 * @returns Новая дата окончания подписки
 */
export const calculateSubscriptionEndDate = (currentEndDate: string | null, period: 'month' | 'year'): Date => {
  const startDate = currentEndDate && new Date(currentEndDate) > new Date() 
    ? new Date(currentEndDate) 
    : new Date();
    
  if (period === 'month') {
    startDate.setMonth(startDate.getMonth() + 1);
  } else if (period === 'year') {
    startDate.setFullYear(startDate.getFullYear() + 1);
  }
  
  return startDate;
};

/**
 * Проверяет статус подписки пользователя
 * @param userId - ID пользователя (опционально, по умолчанию текущий)
 * @returns Статус подписки
 */
export const checkSubscriptionStatus = async (userId: string | null = null): Promise<SubscriptionData> => {
  try {
    const url = userId ? `/payments/subscription/status/${userId}` : '/payments/subscription/status';
    const response = await api.get<ApiResponse<SubscriptionData>>(url);
    return (response.data?.data || response.data) as SubscriptionData;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось проверить статус подписки'));
  }
};

/**
 * Получает доступные планы подписки
 * @returns Планы подписки
 */
export const getSubscriptionPlans = (): SubscriptionPlan[] => {
  return [
    {
      id: 'month',
      name: 'Месячная подписка',
      period: 'month',
      price: 1500,
      duration: '30 дней',
      description: 'Доступ ко всем функциям на 1 месяц'
    },
    {
      id: 'year',
      name: 'Годовая подписка',
      period: 'year',
      price: 15000,
      duration: '365 дней',
      description: 'Доступ ко всем функциям на 1 год (скидка 17%)',
      savings: 3000
    }
  ];
};

/**
 * Подает заявку на оплату подписки с загрузкой чека
 * @param userId - ID пользователя (не используется, берется из токена)
 * @param paymentData - Данные оплаты
 * @param receiptFile - Файл чека (опционально)
 * @returns Созданная заявка
 */
export const submitPayment = async (
  userId: string | null, 
  paymentData: PaymentData, 
  receiptFile: File | null = null
): Promise<PaymentRequest> => {
  try {
    // Если есть файл чека, загружаем его сначала
    if (receiptFile) {
      const uploadResponse = await uploadPaymentReceipt(receiptFile);
      
      const uploadData = uploadResponse.data?.data || uploadResponse.data || uploadResponse;
      const receiptUrl = (uploadData as UploadResponse).url || (uploadData as any)?.data?.url;
      const receiptFileName = (uploadData as UploadResponse).filename || (uploadData as any)?.data?.fileName || receiptFile.name;
      
      if (!receiptUrl) {
        throw new Error('Не удалось получить URL загруженного файла');
      }
      
      // Добавляем URL и имя файла в данные оплаты
      paymentData.receiptUrl = receiptUrl;
      paymentData.receiptFileName = receiptFileName;
    }
    
    // Проверяем наличие всех обязательных полей
    if (!paymentData.amount) {
      throw new Error('Сумма оплаты не указана');
    }
    if (!paymentData.period) {
      throw new Error('Период подписки не указан');
    }
    if (!paymentData.receiptUrl) {
      throw new Error('URL чека не получен');
    }
    
    // Отправляем заявку на оплату
    return await submitPaymentRequest(paymentData);
  } catch (error) {
    throw error;
  }
};

