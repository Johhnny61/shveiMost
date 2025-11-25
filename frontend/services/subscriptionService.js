/**
 * Сервис для управления подписками и платежами через API
 */

import api, { handleApiError } from '../config/api';

/**
 * Получает статус подписки текущего пользователя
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

/**
 * Подает заявку на оплату подписки
 * @param {Object} paymentData - Данные оплаты
 * @param {number} paymentData.amount - Сумма оплаты
 * @param {string} paymentData.period - Период подписки (month/year)
 * @param {string} paymentData.receiptUrl - URL чека
 * @param {string} paymentData.receiptFileName - Имя файла чека
 * @returns {Promise<Object>} Созданная заявка
 */
export const submitPaymentRequest = async (paymentData) => {
  try {
    // Отправляем только необходимые поля для backend
    // Преобразуем amount в целое число, так как валидация требует isInt
    const requestData = {
      amount: parseInt(paymentData.amount, 10),
      period: paymentData.period,
      receiptUrl: paymentData.receiptUrl,
      receiptFileName: paymentData.receiptFileName
    };
    
    console.log('📤 Отправка данных на backend:', requestData);
    
    const response = await api.post('/payments/request', requestData);
    
    console.log('✅ Заявка на оплату отправлена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отправки заявки на оплату:', error);
    // Выводим детали ошибки валидации, если они есть
    if (error.response?.data?.details) {
      console.error('❌ Детали ошибки валидации:', error.response.data.details);
    }
    throw new Error(handleApiError(error, 'Не удалось отправить заявку на оплату'));
  }
};

/**
 * Получает историю заявок на оплату текущего пользователя
 * @returns {Promise<Array>} История заявок на оплату
 */
export const getPaymentHistory = async () => {
  try {
    const response = await api.get('/payments/my-requests');
    return response.data.requests;
  } catch (error) {
    console.error('❌ Ошибка получения истории платежей:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить историю платежей'));
  }
};

/**
 * Загружает чек об оплате
 * @param {File} receiptFile - Файл чека
 * @returns {Promise<Object>} Данные загруженного файла
 */
export const uploadPaymentReceipt = async (receiptFile) => {
  try {
    const formData = new FormData();
    formData.append('receipt', receiptFile);

    const response = await api.post('/uploads/payment-receipt', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    console.log('✅ Чек загружен');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка загрузки чека:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить чек'));
  }
};

/**
 * Проверяет активность подписки
 * @param {Object} subscription - Данные подписки
 * @returns {boolean} Активна ли подписка
 */
export const isSubscriptionActive = (subscription) => {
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
 * @param {Object} subscription - Данные подписки
 * @returns {number|null} Количество дней или null если подписка бессрочная/неактивна
 */
export const getDaysUntilExpiration = (subscription) => {
  if (!subscription || subscription.subscriptionType === 'free') {
    return null; // Бесплатная подписка не истекает
  }

  if (subscription.subscriptionEndDate) {
    const endDate = new Date(subscription.subscriptionEndDate);
    const now = new Date();
    const diffTime = endDate - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return diffDays > 0 ? diffDays : 0;
  }

  return null;
};

/**
 * Получает текст статуса подписки
 * @param {Object} subscription - Данные подписки
 * @returns {string} Текст статуса
 */
export const getSubscriptionStatusText = (subscription) => {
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
 * @param {Object} subscription - Данные подписки
 * @returns {string} CSS классы
 */
export const getSubscriptionStatusStyle = (subscription) => {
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
 * @param {string} period - Период подписки (month/year)
 * @returns {Object} Информация о стоимости
 */
export const getSubscriptionPrice = (period) => {
  const prices = {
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
 * @param {number} amount - Сумма
 * @param {string} currency - Валюта
 * @returns {string} Отформатированная сумма
 */
export const formatPrice = (amount, currency = 'KGS') => {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 0
  }).format(amount);
};

/**
 * Проверяет необходимость продления подписки
 * @param {Object} subscription - Данные подписки
 * @param {number} warningDays - За сколько дней предупреждать (по умолчанию 7)
 * @returns {boolean} Нужно ли показывать уведомление о продлении
 */
export const shouldShowRenewalWarning = (subscription, warningDays = 7) => {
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
 * @param {string} status - Статус заявки
 * @returns {Object} Информация о статусе
 */
export const getPaymentRequestStatus = (status) => {
  const statuses = {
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
 * @returns {Promise<Array>} Список всех заявок на оплату
 */
export const getPaymentRequests = async () => {
  try {
    const response = await api.get('/payments/all-requests');
    return response.data.requests;
  } catch (error) {
    console.error('❌ Ошибка получения заявок на оплату:', error);
    throw new Error(handleApiError(error, 'Не удалось получить заявки на оплату'));
  }
};

/**
 * Одобряет заявку на оплату (для администратора)
 * @param {string} requestId - ID заявки на оплату
 * @param {string} notes - Примечания администратора
 * @returns {Promise<Object>} Обновленная заявка
 */
export const approvePayment = async (requestId, notes = '') => {
  try {
    const response = await api.put(`/payments/requests/${requestId}/approve`, { notes });
    
    console.log('✅ Заявка на оплату одобрена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка одобрения заявки:', error);
    throw new Error(handleApiError(error, 'Не удалось одобрить заявку'));
  }
};

/**
 * Отклоняет заявку на оплату (для администратора)
 * @param {string} requestId - ID заявки на оплату
 * @param {string} reason - Причина отклонения
 * @returns {Promise<Object>} Обновленная заявка
 */
export const rejectPayment = async (requestId, reason) => {
  try {
    const response = await api.put(`/payments/requests/${requestId}/reject`, { 
      rejectionReason: reason 
    });
    
    console.log('✅ Заявка на оплату отклонена');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отклонения заявки:', error);
    throw new Error(handleApiError(error, 'Не удалось отклонить заявку'));
  }
};

/**
 * Рассчитывает дату окончания подписки
 * @param {Date} currentEndDate - Текущая дата окончания (или null)
 * @param {string} period - Период подписки (month/year)
 * @returns {Date} Новая дата окончания подписки
 */
export const calculateSubscriptionEndDate = (currentEndDate, period) => {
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
 * @param {string} userId - ID пользователя (опционально, по умолчанию текущий)
 * @returns {Promise<Object>} Статус подписки
 */
export const checkSubscriptionStatus = async (userId = null) => {
  try {
    const url = userId ? `/payments/subscription/status/${userId}` : '/payments/subscription/status';
    const response = await api.get(url);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка проверки статуса подписки:', error);
    throw new Error(handleApiError(error, 'Не удалось проверить статус подписки'));
  }
};

/**
 * Получает доступные планы подписки
 * @returns {Array} Планы подписки
 */
export const getSubscriptionPlans = () => {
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
 * @param {string} userId - ID пользователя (не используется, берется из токена)
 * @param {Object} paymentData - Данные оплаты
 * @param {File} receiptFile - Файл чека (опционально)
 * @returns {Promise<Object>} Созданная заявка
 */
export const submitPayment = async (userId, paymentData, receiptFile = null) => {
  try {
    // Если есть файл чека, загружаем его сначала
    if (receiptFile) {
      const uploadResponse = await uploadPaymentReceipt(receiptFile);
      console.log('📤 Ответ загрузки чека:', uploadResponse);
      
      // Backend возвращает { success: true, data: { url, fileName, ... }, message: "..." }
      // uploadResponse уже содержит response.data, который имеет структуру { success: true, data: {...}, message: "..." }
      const uploadData = uploadResponse.data || uploadResponse;
      const receiptUrl = uploadData.url || uploadData.data?.url;
      const receiptFileName = uploadData.fileName || uploadData.data?.fileName || receiptFile.name;
      
      console.log('📄 Извлеченные данные:', { receiptUrl, receiptFileName, uploadData });
      
      if (!receiptUrl) {
        console.error('❌ Не удалось извлечь URL. Полный ответ:', JSON.stringify(uploadResponse, null, 2));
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
    
    console.log('📤 Отправка заявки на оплату:', {
      amount: paymentData.amount,
      amountType: typeof paymentData.amount,
      period: paymentData.period,
      receiptUrl: paymentData.receiptUrl,
      receiptFileName: paymentData.receiptFileName
    });
    
    // Отправляем заявку на оплату
    return await submitPaymentRequest(paymentData);
  } catch (error) {
    console.error('❌ Ошибка отправки заявки на оплату:', error);
    throw error;
  }
};