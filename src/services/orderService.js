import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  getDocs, 
  getDoc,
  query, 
  where, 
  orderBy, 
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  limit
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';

/**
 * Сервис для управления заказами на платформе ШвейМост
 * Обрабатывает создание заказов, отклики производителей, выбор исполнителя
 */

/**
 * Создает новый заказ от заказчика
 * @param {string} customerId - ID заказчика
 * @param {Object} orderData - Данные заказа
 * @param {Array} images - Массив файлов изображений (опционально)
 * @returns {Promise<string>} ID созданного заказа
 */
export const createOrder = async (customerId, orderData, images = []) => {
  try {
    // Загружаем изображения в Firebase Storage
    const imageUrls = [];
    for (const image of images) {
      const imageRef = ref(storage, `orders/${customerId}/${Date.now()}_${image.name}`);
      const imageSnapshot = await uploadBytes(imageRef, image);
      const imageUrl = await getDownloadURL(imageSnapshot.ref);
      imageUrls.push(imageUrl);
    }

    // Создаем заказ в Firestore
    const order = {
      customerId,
      customerName: orderData.customerName,
      title: orderData.title,
      category: orderData.category,
      quantity: parseInt(orderData.quantity),
      fabric: orderData.fabric || '',
      description: orderData.description,
      budget: orderData.budget ? parseInt(orderData.budget) : null,
      deadline: orderData.deadline,
      imageUrls,
      
      // Статусы и управление
      status: 'open', // open, in_progress, completed, cancelled
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      
      // Отклики и исполнитель
      responses: [], // Массив откликов от производителей
      selectedManufacturerId: null,
      selectedManufacturerName: null,
      
      // Дополнительные поля
      region: orderData.region || '',
      priority: orderData.priority || 'normal', // low, normal, high
      tags: orderData.tags || []
    };

    const docRef = await addDoc(collection(db, 'orders'), order);
    
    console.log('✅ Заказ создан:', docRef.id);
    return docRef.id;

  } catch (error) {
    console.error('❌ Ошибка создания заказа:', error);
    throw new Error('Не удалось создать заказ');
  }
};

/**
 * Обновляет существующий заказ заказчика
 * @param {string} orderId - ID заказа
 * @param {Object} orderData - Обновленные данные заказа
 * @param {Array} newImages - Массив новых файлов изображений (опционально)
 * @returns {Promise<void>}
 */
export const updateOrder = async (orderId, orderData, newImages = []) => {
  try {
    // Загружаем новые изображения если есть
    const newImageUrls = [];
    for (const image of newImages) {
      const imageRef = ref(storage, `orders/${orderData.customerId}/${Date.now()}_${image.name}`);
      const imageSnapshot = await uploadBytes(imageRef, image);
      const imageUrl = await getDownloadURL(imageSnapshot.ref);
      newImageUrls.push(imageUrl);
    }

    // Обновляем заказ
    const updateData = {
      title: orderData.title,
      category: orderData.category,
      quantity: parseInt(orderData.quantity),
      fabric: orderData.fabric || '',
      description: orderData.description,
      budget: orderData.budget ? parseInt(orderData.budget) : null,
      deadline: orderData.deadline,
      region: orderData.region || '',
      priority: orderData.priority || 'normal',
      updatedAt: serverTimestamp()
    };

    // Добавляем новые изображения к существующим если есть
    if (newImageUrls.length > 0) {
      updateData.imageUrls = [...(orderData.existingImages || []), ...newImageUrls];
    }

    await updateDoc(doc(db, 'orders', orderId), updateData);
    
    console.log('✅ Заказ обновлен:', orderId);

  } catch (error) {
    console.error('❌ Ошибка обновления заказа:', error);
    throw new Error('Не удалось обновить заказ');
  }
};

/**
 * Принимает отклик производителя на заказ
 * @param {string} orderId - ID заказа
 * @param {Object} response - Объект отклика производителя
 * @returns {Promise<void>}
 */
export const acceptResponse = async (orderId, response) => {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      selectedManufacturerId: response.manufacturerId,
      selectedManufacturerName: response.manufacturerName,
      selectedResponse: response,
      status: 'in_progress',
      updatedAt: serverTimestamp()
    });

    console.log('✅ Отклик принят:', orderId);
  } catch (error) {
    console.error('❌ Ошибка принятия отклика:', error);
    throw new Error('Не удалось принять отклик');
  }
};

/**
 * Отклоняет отклик производителя
 * @param {string} orderId - ID заказа
 * @param {Object} response - Объект отклика для удаления
 * @returns {Promise<void>}
 */
export const rejectResponse = async (orderId, response) => {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      responses: arrayRemove(response),
      updatedAt: serverTimestamp()
    });

    console.log('✅ Отклик отклонен:', orderId);
  } catch (error) {
    console.error('❌ Ошибка отклонения отклика:', error);
    throw new Error('Не удалось отклонить отклик');
  }
};

/**
 * Получает все открытые заказы для ленты производителей
 * @param {Object} filters - Фильтры для поиска
 * @returns {Promise<Array>} Список заказов
 */
export const getAvailableOrders = async (filters = {}) => {
  try {
    // Упрощенный запрос без orderBy для избежания составных индексов
    let q = query(
      collection(db, 'orders'),
      where('status', '==', 'open')
    );

    const querySnapshot = await getDocs(q);
    const orders = [];
    
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      // Применяем фильтры на клиенте
      if (filters.category && data.category !== filters.category) {
        return;
      }
      
      orders.push({
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate()?.toLocaleDateString('ru-RU'),
        createdAtTimestamp: data.createdAt?.toDate()?.getTime() || 0,
        deadline: data.deadline || 'Не указан',
        responseCount: data.responses?.length || 0
      });
    });

    // Сортируем на клиенте по времени создания (новые первыми)
    orders.sort((a, b) => b.createdAtTimestamp - a.createdAtTimestamp);
    
    // Применяем limit на клиенте
    if (filters.limit) {
      return orders.slice(0, filters.limit);
    }

    return orders;

  } catch (error) {
    console.error('❌ Ошибка получения заказов:', error);
    throw new Error('Не удалось загрузить заказы');
  }
};

/**
 * Получает заказы конкретного заказчика
 * @param {string} customerId - ID заказчика
 * @returns {Promise<Array>} Список заказов заказчика
 */
export const getCustomerOrders = async (customerId) => {
  try {
    // Упрощенный запрос без orderBy для избежания индексов
    const q = query(
      collection(db, 'orders'),
      where('customerId', '==', customerId)
    );

    const querySnapshot = await getDocs(q);
    const orders = [];
    
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      orders.push({
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate()?.toLocaleDateString('ru-RU'),
        updatedAt: data.updatedAt?.toDate()?.toLocaleDateString('ru-RU'),
        responseCount: data.responses?.length || 0
      });
    });

    return orders;

  } catch (error) {
    console.error('❌ Ошибка получения заказов заказчика:', error);
    throw new Error('Не удалось загрузить ваши заказы');
  }
};

/**
 * Получает заказы производителя (на которые он откликнулся или выполняет)
 * @param {string} manufacturerId - ID производителя
 * @returns {Promise<Array>} Список заказов производителя
 */
export const getManufacturerOrders = async (manufacturerId) => {
  try {
    // Получаем заказы где производитель выбран исполнителем
    // Упрощенный запрос без orderBy для избежания индексов
    const activeOrdersQuery = query(
      collection(db, 'orders'),
      where('selectedManufacturerId', '==', manufacturerId)
    );

    const querySnapshot = await getDocs(activeOrdersQuery);
    const orders = [];
    
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      orders.push({
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate()?.toLocaleDateString('ru-RU'),
        updatedAt: data.updatedAt?.toDate()?.toLocaleDateString('ru-RU')
      });
    });

    return orders;

  } catch (error) {
    console.error('❌ Ошибка получения заказов производителя:', error);
    throw new Error('Не удалось загрузить ваши заказы');
  }
};

/**
 * Получает заказ по ID
 * @param {string} orderId - ID заказа
 * @returns {Promise<Object>} Данные заказа
 */
export const getOrderById = async (orderId) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderDoc = await getDoc(orderRef);
    
    if (!orderDoc.exists()) {
      return null;
    }
    
    const data = orderDoc.data();
    
    return {
      id: orderDoc.id,
      ...data,
      responseCount: data.responses?.length || 0,
      // Сохраняем timestamp объекты для компонентов которые их используют
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      productionStatusUpdatedAt: data.productionStatusUpdatedAt
    };
    
  } catch (error) {
    console.error('❌ Ошибка получения заказа:', error);
    throw new Error('Не удалось загрузить заказ');
  }
};

/**
 * Создает отклик производителя на заказ
 * @param {string} orderId - ID заказа
 * @param {string} manufacturerId - ID производителя
 * @param {Object} responseData - Данные отклика
 * @returns {Promise<void>}
 */
export const submitOrderResponse = async (orderId, manufacturerId, responseData) => {
  try {
    const now = new Date();
    const response = {
      id: `resp_${Date.now()}`,
      manufacturerId,
      manufacturerName: responseData.manufacturerName,
      company: responseData.company,
      proposedPrice: parseInt(responseData.proposedPrice),
      proposedDeadline: responseData.proposedDeadline,
      message: responseData.message || '',
      submittedAt: now,
      status: 'pending' // pending, accepted, rejected
    };

    // Добавляем отклик к заказу
    await updateDoc(doc(db, 'orders', orderId), {
      responses: arrayUnion(response),
      updatedAt: serverTimestamp()
    });

    console.log('✅ Отклик на заказ отправлен');

  } catch (error) {
    console.error('❌ Ошибка отправки отклика:', error);
    throw new Error('Не удалось отправить отклик на заказ');
  }
};

/**
 * Заказчик выбирает производителя для выполнения заказа
 * @param {string} orderId - ID заказа
 * @param {Object} selectedResponse - Выбранный отклик
 * @returns {Promise<void>}
 */
export const selectManufacturer = async (orderId, selectedResponse) => {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      selectedManufacturerId: selectedResponse.manufacturerId,
      selectedManufacturerName: selectedResponse.manufacturerName,
      selectedResponse: selectedResponse,
      status: 'in_progress',
      updatedAt: serverTimestamp(),
      workStartedAt: serverTimestamp()
    });

    console.log('✅ Производитель выбран для заказа');

  } catch (error) {
    console.error('❌ Ошибка выбора производителя:', error);
    throw new Error('Не удалось выбрать производителя');
  }
};

/**
 * Обновляет статус заказа
 * @param {string} orderId - ID заказа
 * @param {string} newStatus - Новый статус
 * @param {string} userId - ID пользователя, который меняет статус
 * @returns {Promise<void>}
 */
export const updateOrderStatus = async (orderId, newStatus, userId) => {
  try {
    const updateData = {
      status: newStatus,
      updatedAt: serverTimestamp(),
      lastUpdatedBy: userId
    };

    // Добавляем специальные поля для определенных статусов
    if (newStatus === 'completed') {
      updateData.completedAt = serverTimestamp();
    } else if (newStatus === 'cancelled') {
      updateData.cancelledAt = serverTimestamp();
    }

    await updateDoc(doc(db, 'orders', orderId), updateData);
    
    console.log('✅ Статус заказа обновлен:', newStatus);

  } catch (error) {
    console.error('❌ Ошибка обновления статуса:', error);
    throw new Error('Не удалось обновить статус заказа');
  }
};

/**
 * Получает детальную информацию о заказе
 * @param {string} orderId - ID заказа
 * @returns {Promise<Object>} Детали заказа
 */
export const getOrderDetails = async (orderId) => {
  try {
    const orderDoc = await getDoc(doc(db, 'orders', orderId));
    
    if (!orderDoc.exists()) {
      throw new Error('Заказ не найден');
    }

    const data = orderDoc.data();
    return {
      id: orderDoc.id,
      ...data,
      createdAt: data.createdAt?.toDate()?.toLocaleDateString('ru-RU'),
      updatedAt: data.updatedAt?.toDate()?.toLocaleDateString('ru-RU'),
      workStartedAt: data.workStartedAt?.toDate()?.toLocaleDateString('ru-RU'),
      completedAt: data.completedAt?.toDate()?.toLocaleDateString('ru-RU'),
      responseCount: data.responses?.length || 0
    };

  } catch (error) {
    console.error('❌ Ошибка получения деталей заказа:', error);
    throw new Error('Не удалось загрузить детали заказа');
  }
};

/**
 * Получает все заказы для админ-панели
 * @param {Object} filters - Фильтры
 * @returns {Promise<Array>} Список всех заказов
 */
export const getAllOrders = async (filters = {}) => {
  try {
    let q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc')
    );

    if (filters.status && filters.status !== 'all') {
      q = query(q, where('status', '==', filters.status));
    }

    if (filters.limit) {
      q = query(q, limit(filters.limit));
    }

    const querySnapshot = await getDocs(q);
    const orders = [];
    
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      orders.push({
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate()?.toLocaleDateString('ru-RU'),
        updatedAt: data.updatedAt?.toDate()?.toLocaleDateString('ru-RU')
      });
    });

    return orders;

  } catch (error) {
    console.error('❌ Ошибка получения всех заказов:', error);
    throw new Error('Не удалось загрузить заказы');
  }
};

/**
 * Получает статистику по заказам
 * @returns {Promise<Object>} Статистика заказов
 */
export const getOrdersStats = async () => {
  try {
    const allOrders = await getAllOrders();
    
    const stats = {
      total: allOrders.length,
      open: allOrders.filter(o => o.status === 'open').length,
      inProgress: allOrders.filter(o => o.status === 'in_progress').length,
      completed: allOrders.filter(o => o.status === 'completed').length,
      cancelled: allOrders.filter(o => o.status === 'cancelled').length
    };

    return stats;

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
 * Возвращает текст статуса на русском языке
 * @param {string} status - Статус заказа
 * @returns {string} Текст статуса
 */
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
 * Производственные статусы заказа (для производителя)
 */
export const PRODUCTION_STATUSES = {
  AWAITING_PAYMENT: 'awaiting_payment',           // Ожидание предоплаты/полной оплаты
  MATERIALS_PURCHASE: 'materials_purchase',       // Закупка материалов
  PATTERN_DEVELOPMENT: 'pattern_development',     // Разработка лекала
  CUTTING_PREP: 'cutting_prep',                   // Подготовка кроя
  SEWING: 'sewing',                               // Пошив
  QUALITY_CONTROL: 'quality_control',             // ОТК (Отдел технического контроля)
  PACKAGING: 'packaging',                         // Упаковка
  SHIPPED: 'shipped',                             // Отправка
  AWAITING_FINAL_PAYMENT: 'awaiting_final_payment', // Ожидание полной оплаты
  AWAITING_CONFIRMATION: 'awaiting_confirmation'  // Ожидание подтверждения заказчика
};

/**
 * Получить текст производственного статуса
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
 * Обновляет производственный статус заказа (только для производителя)
 * @param {string} orderId - ID заказа
 * @param {string} newStatus - Новый производственный статус
 * @param {string} manufacturerId - ID производителя
 * @returns {Promise<void>}
 */
export const updateProductionStatus = async (orderId, newStatus, manufacturerId) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderDoc = await getDoc(orderRef);
    
    if (!orderDoc.exists()) {
      throw new Error('Заказ не найден');
    }
    
    const orderData = orderDoc.data();
    
    // Проверяем что производитель является исполнителем
    if (orderData.selectedManufacturerId !== manufacturerId) {
      throw new Error('Только назначенный производитель может обновлять статус');
    }
    
    // Если производитель отмечает "отправлено", автоматически переходим в ожидание подтверждения
    const finalStatus = newStatus === PRODUCTION_STATUSES.SHIPPED 
      ? PRODUCTION_STATUSES.AWAITING_CONFIRMATION 
      : newStatus;
    
    // Обновляем статус
    await updateDoc(orderRef, {
      productionStatus: finalStatus,
      productionStatusUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    
    console.log('✅ Производственный статус обновлен:', finalStatus);
    
  } catch (error) {
    console.error('❌ Ошибка обновления производственного статуса:', error);
    throw error;
  }
};

/**
 * Заказчик подтверждает получение заказа
 * @param {string} orderId - ID заказа
 * @param {string} customerId - ID заказчика
 * @returns {Promise<void>}
 */
export const confirmOrderCompletion = async (orderId, customerId) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderDoc = await getDoc(orderRef);
    
    if (!orderDoc.exists()) {
      throw new Error('Заказ не найден');
    }
    
    const orderData = orderDoc.data();
    
    // Проверяем что это заказчик этого заказа
    if (orderData.customerId !== customerId) {
      throw new Error('Только заказчик может подтвердить получение');
    }
    
    // Проверяем что заказ действительно ожидает подтверждения
    if (orderData.productionStatus !== PRODUCTION_STATUSES.AWAITING_CONFIRMATION) {
      throw new Error('Заказ не готов к подтверждению');
    }
    
    // Подтверждаем завершение (сохраняем финальный статус для истории)
    await updateDoc(orderRef, {
      status: 'completed',
      productionStatus: 'customer_confirmed', // Сохраняем финальный статус
      completedAt: serverTimestamp(),
      confirmedByCustomer: true,
      confirmedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    
    console.log('✅ Заказ подтвержден заказчиком');
    
  } catch (error) {
    console.error('❌ Ошибка подтверждения заказа:', error);
    throw error;
  }
};
