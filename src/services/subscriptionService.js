import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp 
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';

/**
 * Сервис для управления подписками производителей
 * Обрабатывает платежи, активацию подписок и контроль доступа
 */

/**
 * Отправляет заявку на оплату подписки
 * Производитель загружает чек/скриншот перевода для проверки админом
 * @param {string} userId - ID пользователя
 * @param {Object} paymentData - Данные платежа
 * @param {File} receiptFile - Файл чека/скриншота
 * @returns {Promise<string>} ID созданной заявки
 */
export const submitPayment = async (userId, paymentData, receiptFile) => {
  try {
    // Загружаем файл чека в Firebase Storage
    if (!receiptFile || !receiptFile.name) {
      throw new Error('Файл чека не выбран или повреждён');
    }
    
    const receiptRef = ref(storage, `receipts/${userId}/${Date.now()}_${receiptFile.name}`);
    const receiptSnapshot = await uploadBytes(receiptRef, receiptFile);
    const receiptUrl = await getDownloadURL(receiptSnapshot.ref);

    // Создаем заявку на оплату в Firestore
    const paymentRequest = {
      userId,
      manufacturerName: paymentData.manufacturerName,
      amount: paymentData.amount,
      period: paymentData.period, // 'month' или 'quarter'
      paymentMethod: paymentData.paymentMethod || 'Неизвестно', // M-Bank, Bakai Bank, etc.
      paymentLink: paymentData.paymentLink || '', // Ссылка которую использовал пользователь
      phone: paymentData.phone || '', // Телефон для SMS
      receiptUrl,
      receiptFileName: receiptFile.name,
      status: 'pending', // pending, approved, rejected
      submittedAt: serverTimestamp(),
      processedAt: null,
      processedBy: null,
      activatedUntil: null,
      notes: paymentData.notes || ''
    };

    const docRef = await addDoc(collection(db, 'payment_requests'), paymentRequest);
    
    console.log('✅ Заявка на оплату отправлена:', docRef.id);
    return docRef.id;

  } catch (error) {
    console.error('❌ Ошибка отправки платежа:', error);
    throw new Error('Не удалось отправить заявку на оплату');
  }
};

/**
 * Получает все заявки на оплату для админ-панели
 * @param {string} status - Фильтр по статусу ('pending', 'approved', 'rejected' или 'all')
 * @returns {Promise<Array>} Список заявок на оплату
 */
export const getPaymentRequests = async (status = 'all') => {
  try {
    let querySnapshot;
    
    if (status === 'all' || !status) {
      // Получаем все заявки без сортировки (избегаем индекса)
      querySnapshot = await getDocs(collection(db, 'payment_requests'));
    } else {
      // Простой запрос только с фильтрацией по статусу
      const q = query(
        collection(db, 'payment_requests'),
        where('status', '==', status)
      );
      querySnapshot = await getDocs(q);
    }
    const requests = [];
    
    querySnapshot.forEach((doc) => {
      requests.push({
        id: doc.id,
        ...doc.data(),
        // Безопасная конвертация Timestamp в строку
        submittedAt: doc.data().submittedAt && typeof doc.data().submittedAt.toDate === 'function'
          ? doc.data().submittedAt.toDate().toLocaleDateString('ru-RU')
          : doc.data().submittedAt || 'Не указано',
        processedAt: doc.data().processedAt && typeof doc.data().processedAt.toDate === 'function'
          ? doc.data().processedAt.toDate().toLocaleDateString('ru-RU')
          : doc.data().processedAt || null
      });
    });

    return requests;

  } catch (error) {
    console.error('❌ Ошибка получения заявок:', error);
    throw new Error('Не удалось загрузить заявки на оплату');
  }
};

/**
 * Одобряет заявку на оплату и активирует подписку
 * @param {string} paymentId - ID заявки на оплату
 * @param {string} userId - ID производителя
 * @param {Date} endDate - Дата окончания подписки
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
export const approvePayment = async (paymentId, userId, endDate, adminId) => {
  try {
    // Обновляем статус заявки на оплату
    await updateDoc(doc(db, 'payment_requests', paymentId), {
      status: 'approved',
      processedAt: serverTimestamp(),
      processedBy: adminId,
      activatedUntil: endDate
    });

    // Активируем подписку пользователя
    await updateDoc(doc(db, 'users', userId), {
      hasActiveSubscription: true,
      subscriptionEndDate: endDate.toISOString(),
      subscriptionActivatedAt: serverTimestamp()
    });

    console.log('✅ Подписка активирована для пользователя:', userId);

  } catch (error) {
    console.error('❌ Ошибка активации подписки:', error);
    throw new Error('Не удалось активировать подписку');
  }
};

/**
 * Отклоняет заявку на оплату
 * @param {string} paymentId - ID заявки на оплату
 * @param {string} reason - Причина отклонения
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
export const rejectPayment = async (paymentId, reason, adminId) => {
  try {
    await updateDoc(doc(db, 'payment_requests', paymentId), {
      status: 'rejected',
      processedAt: serverTimestamp(),
      processedBy: adminId,
      rejectionReason: reason
    });

    console.log('❌ Заявка на оплату отклонена:', paymentId);

  } catch (error) {
    console.error('❌ Ошибка отклонения платежа:', error);
    throw new Error('Не удалось отклонить заявку');
  }
};

/**
 * Получает историю платежей пользователя
 * @param {string} userId - ID пользователя
 * @returns {Promise<Array>} История платежей
 */
export const getUserPayments = async (userId) => {
  try {
    const q = query(
      collection(db, 'payment_requests'),
      where('userId', '==', userId),
      orderBy('submittedAt', 'desc')
    );

    const querySnapshot = await getDocs(q);
    const payments = [];
    
    querySnapshot.forEach((doc) => {
      payments.push({
        id: doc.id,
        ...doc.data(),
        submittedAt: doc.data().submittedAt?.toDate()?.toLocaleDateString('ru-RU'),
        processedAt: doc.data().processedAt?.toDate()?.toLocaleDateString('ru-RU')
      });
    });

    return payments;

  } catch (error) {
    console.error('❌ Ошибка получения истории платежей:', error);
    throw new Error('Не удалось загрузить историю платежей');
  }
};

/**
 * Проверяет актуальность подписки пользователя
 * @param {Object} user - Объект пользователя
 * @returns {boolean} true если подписка активна
 */
export const checkSubscriptionStatus = (user) => {
  // Тестеры имеют безлимитный доступ
  if (user?.role?.includes('tester')) {
    return true;
  }

  // Заказчики имеют бесплатный доступ
  if (user?.role === 'customer') {
    return true;
  }

  // Админы имеют полный доступ
  if (user?.role === 'admin') {
    return true;
  }

  // Проверяем подписку производителя
  if (user?.role === 'manufacturer') {
    if (!user.hasActiveSubscription) {
      return false;
    }

    // Проверяем не истекла ли подписка
    if (user.subscriptionEndDate) {
      const endDate = new Date(user.subscriptionEndDate);
      const now = new Date();
      return endDate > now;
    }

    return false;
  }

  return false;
};

/**
 * Получает информацию о тарифах подписки
 * @returns {Object} Информация о тарифах
 */
export const getSubscriptionPlans = () => {
  return {
    monthly: {
      name: 'Месячная подписка',
      price: 2000,
      currency: 'сом',
      period: 'month',
      duration: '1 месяц',
      features: [
        'Доступ к ленте заказов',
        'Неограниченные отклики',
        'Чат с заказчиками',
        'Управление профилем цеха'
      ]
    },
    quarterly: {
      name: 'Квартальная подписка',
      price: 5500,
      currency: 'сом',
      period: 'quarter',
      duration: '3 месяца',
      savings: 500,
      features: [
        'Все возможности месячной подписки',
        'Экономия 500 сом',
        'Приоритетная поддержка',
        'Расширенная статистика'
      ]
    }
  };
};

/**
 * Вычисляет дату окончания подписки
 * @param {string} period - Период подписки ('month' или 'quarter')
 * @returns {Date} Дата окончания подписки
 */
export const calculateSubscriptionEndDate = (period) => {
  const now = new Date();
  
  if (period === 'month') {
    now.setMonth(now.getMonth() + 1);
  } else if (period === 'quarter') {
    now.setMonth(now.getMonth() + 3);
  }
  
  return now;
};
