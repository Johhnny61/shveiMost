import { 
  collection, 
  doc, 
  addDoc,
  getDocs, 
  getDoc,
  updateDoc, 
  query, 
  where, 
  orderBy,
  serverTimestamp 
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';

/**
 * Сервис для управления пользователями и верификацией
 * Обрабатывает CRUD операции с пользователями, верификацию производителей
 */

/**
 * Получает пользователя по ID
 * @param {string} userId - ID пользователя
 * @returns {Promise<Object>} Данные пользователя
 */
export const getUserById = async (userId) => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists()) {
      return null;
    }
    
    const data = userDoc.data();
    return {
      id: userDoc.id,
      ...data,
      createdAt: data.createdAt?.toDate?.() || data.createdAt,
      lastLoginAt: data.lastLoginAt?.toDate?.() || data.lastLoginAt
    };
    
  } catch (error) {
    console.error('❌ Ошибка получения пользователя:', error);
    throw new Error('Не удалось загрузить данные пользователя');
  }
};

/**
 * Получает всех пользователей для админ-панели
 * @param {string} role - Фильтр по роли ('all', 'customer', 'manufacturer', 'admin')
 * @returns {Promise<Array>} Список пользователей
 */
export const getAllUsers = async (role = 'all') => {
  try {
    let q;
    if (role === 'all') {
      // Получаем всех пользователей без сортировки
      q = collection(db, 'users');
    } else {
      // Простой запрос только с фильтрацией по роли (избегаем составного индекса)
      q = query(
        collection(db, 'users'),
        where('role', '==', role)
      );
    }

    const querySnapshot = await getDocs(q);
    const users = [];
    
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      users.push({
        id: doc.id,
        ...data,
        createdAt: data.createdAt && typeof data.createdAt.toDate === 'function' 
          ? data.createdAt.toDate()
          : data.createdAt || null,
        lastLoginAt: data.lastLoginAt && typeof data.lastLoginAt.toDate === 'function'
          ? data.lastLoginAt.toDate() 
          : data.lastLoginAt || null
      });
    });

    // Сортируем на клиенте
    users.sort((a, b) => {
      if (!a.createdAt) return 1;
      if (!b.createdAt) return -1;
      return b.createdAt - a.createdAt;
    });

    // Форматируем даты после сортировки
    users.forEach(user => {
      user.createdAt = user.createdAt 
        ? user.createdAt.toLocaleDateString('ru-RU')
        : 'Не указано';
      user.lastLoginAt = user.lastLoginAt
        ? user.lastLoginAt.toLocaleDateString('ru-RU')
        : 'Никогда';
    });

    return users;

  } catch (error) {
    console.error('❌ Ошибка получения пользователей:', error);
    throw new Error('Не удалось загрузить пользователей');
  }
};

/**
 * Получает верифицированных производителей
 * @returns {Promise<Array>} Список верифицированных производителей
 */
export const getVerifiedManufacturers = async () => {
  try {
    // Простой запрос только по роли
    const q = query(
      collection(db, 'users'),
      where('role', '==', 'manufacturer')
    );
    
    const querySnapshot = await getDocs(q);
    const manufacturers = [];
    
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      // Фильтруем верифицированных на клиенте
      if (data.verified || data.isVerified) {
        manufacturers.push({
          id: doc.id,
          ...data,
          createdAt: data.createdAt?.toDate?.() || data.createdAt,
          lastLoginAt: data.lastLoginAt?.toDate?.() || data.lastLoginAt
        });
      }
    });

    return manufacturers;
  } catch (error) {
    console.error('❌ Ошибка получения производителей:', error);
    throw new Error('Не удалось загрузить производителей');
  }
};

/**
 * Получает заявки на верификацию производителей
 * @param {string} status - Фильтр по статусу ('pending', 'approved', 'rejected', 'all')
 * @returns {Promise<Array>} Список заявок на верификацию
 */
export const getVerificationRequests = async (status = 'pending') => {
  try {
    let querySnapshot;
    
    if (status === 'all' || !status) {
      // Получаем все заявки без сортировки (избегаем индекса)
      querySnapshot = await getDocs(collection(db, 'verification_requests'));
    } else {
      // Простой запрос только с фильтрацией по статусу
      const q = query(
        collection(db, 'verification_requests'),
        where('status', '==', status)
      );
      querySnapshot = await getDocs(q);
    }
    const requests = [];
    
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      requests.push({
        id: doc.id,
        ...data,
        submittedAt: data.submittedAt && typeof data.submittedAt.toDate === 'function'
          ? data.submittedAt.toDate().toLocaleDateString('ru-RU')
          : data.submittedAt || 'Не указано',
        processedAt: data.processedAt && typeof data.processedAt.toDate === 'function'
          ? data.processedAt.toDate().toLocaleDateString('ru-RU')
          : data.processedAt || null
      });
    });

    return requests;

  } catch (error) {
    console.error('❌ Ошибка получения заявок на верификацию:', error);
    throw new Error('Не удалось загрузить заявки на верификацию');
  }
};

/**
 * Одобряет верификацию производителя
 * @param {string} requestId - ID заявки на верификацию
 * @param {string} userId - ID пользователя
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
export const approveVerification = async (requestId, userId, adminId) => {
  try {
    // Обновляем заявку на верификацию
    await updateDoc(doc(db, 'verification_requests', requestId), {
      status: 'approved',
      processedAt: serverTimestamp(),
      processedBy: adminId,
      notes: 'Верификация одобрена администратором'
    });

    // Обновляем статус пользователя
    await updateDoc(doc(db, 'users', userId), {
      verified: true,
      verifiedAt: serverTimestamp(),
      verifiedBy: adminId,
      updatedAt: serverTimestamp()
    });

    console.log('✅ Верификация одобрена');

  } catch (error) {
    console.error('❌ Ошибка одобрения верификации:', error);
    throw new Error('Не удалось одобрить верификацию');
  }
};

/**
 * Отклоняет верификацию производителя
 * @param {string} requestId - ID заявки на верификацию
 * @param {string} reason - Причина отклонения
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
export const rejectVerification = async (requestId, reason, adminId) => {
  try {
    await updateDoc(doc(db, 'verification_requests', requestId), {
      status: 'rejected',
      processedAt: serverTimestamp(),
      processedBy: adminId,
      rejectionReason: reason,
      notes: `Отклонено: ${reason}`
    });

    console.log('❌ Верификация отклонена');

  } catch (error) {
    console.error('❌ Ошибка отклонения верификации:', error);
    throw new Error('Не удалось отклонить верификацию');
  }
};

/**
 * Отправляет заявку на верификацию производителя
 * @param {string} userId - ID пользователя
 * @param {Object} verificationData - Данные верификации
 * @param {Object} files - Файлы документов
 * @returns {Promise<string>} ID созданной заявки
 */
export const submitVerificationRequest = async (userId, verificationData, files) => {
  try {
    // Загружаем документы в Firebase Storage
    const documents = {};
    
    if (files.inn) {
      const innRef = ref(storage, `verification/${userId}/inn_${Date.now()}_${files.inn.name}`);
      const innSnapshot = await uploadBytes(innRef, files.inn);
      documents.innUrl = await getDownloadURL(innSnapshot.ref);
      documents.innFileName = files.inn.name;
    }

    if (files.certificate) {
      const certRef = ref(storage, `verification/${userId}/certificate_${Date.now()}_${files.certificate.name}`);
      const certSnapshot = await uploadBytes(certRef, files.certificate);
      documents.certificateUrl = await getDownloadURL(certSnapshot.ref);
      documents.certificateFileName = files.certificate.name;
    }

    // Загружаем фотографии цеха
    if (files.photos && files.photos.length > 0) {
      documents.photoUrls = [];
      documents.photoFileNames = [];
      
      for (let i = 0; i < files.photos.length; i++) {
        const photo = files.photos[i];
        const photoRef = ref(storage, `verification/${userId}/photo_${i}_${Date.now()}_${photo.name}`);
        const photoSnapshot = await uploadBytes(photoRef, photo);
        const photoUrl = await getDownloadURL(photoSnapshot.ref);
        
        documents.photoUrls.push(photoUrl);
        documents.photoFileNames.push(photo.name);
      }
    }

    // Загружаем примеры работ
    if (files.portfolio && files.portfolio.length > 0) {
      documents.portfolioUrls = [];
      documents.portfolioFileNames = [];
      
      for (let i = 0; i < files.portfolio.length; i++) {
        const sample = files.portfolio[i];
        const sampleRef = ref(storage, `verification/${userId}/portfolio_${i}_${Date.now()}_${sample.name}`);
        const sampleSnapshot = await uploadBytes(sampleRef, sample);
        const sampleUrl = await getDownloadURL(sampleSnapshot.ref);
        
        documents.portfolioUrls.push(sampleUrl);
        documents.portfolioFileNames.push(sample.name);
      }
    }

    // Создаем заявку на верификацию
    const verificationRequest = {
      userId,
      manufacturerName: verificationData.manufacturerName,
      email: verificationData.email,
      phone: verificationData.phone,
      company: verificationData.company,
      address: verificationData.address || '',
      description: verificationData.description || '',
      
      // Документы
      documents,
      
      // Статус
      status: 'pending', // pending, approved, rejected
      submittedAt: serverTimestamp(),
      processedAt: null,
      processedBy: null,
      notes: ''
    };

    const docRef = await addDoc(collection(db, 'verification_requests'), verificationRequest);
    
    console.log('✅ Заявка на верификацию отправлена:', docRef.id);
    return docRef.id;

  } catch (error) {
    console.error('❌ Ошибка отправки заявки на верификацию:', error);
    throw new Error('Не удалось отправить заявку на верификацию');
  }
};

/**
 * Обновляет роль пользователя
 * @param {string} userId - ID пользователя
 * @param {string} newRole - Новая роль
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
export const updateUserRole = async (userId, newRole, adminId) => {
  try {
    await updateDoc(doc(db, 'users', userId), {
      role: newRole,
      updatedAt: serverTimestamp(),
      updatedBy: adminId
    });

    console.log(`✅ Роль пользователя изменена на ${newRole}`);

  } catch (error) {
    console.error('❌ Ошибка изменения роли:', error);
    throw new Error('Не удалось изменить роль пользователя');
  }
};

/**
 * Получает статистику по пользователям
 * @returns {Promise<Object>} Статистика пользователей
 */
export const getUsersStats = async () => {
  try {
    const usersSnapshot = await getDocs(collection(db, 'users'));
    const verificationSnapshot = await getDocs(collection(db, 'verification_requests'));
    
    let totalUsers = 0;
    let manufacturers = 0;
    let customers = 0;
    let admins = 0;
    let verified = 0;

    usersSnapshot.forEach((doc) => {
      const data = doc.data();
      totalUsers++;
      
      if (data.role === 'manufacturer') {
        manufacturers++;
        if (data.verified) verified++;
      } else if (data.role === 'customer') {
        customers++;
      } else if (data.role === 'admin') {
        admins++;
      }
    });

    let pendingVerifications = 0;
    verificationSnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.status === 'pending') {
        pendingVerifications++;
      }
    });

    return {
      totalUsers,
      manufacturers,
      customers,
      admins,
      verified,
      pendingVerifications
    };

  } catch (error) {
    console.error('❌ Ошибка получения статистики:', error);
    throw new Error('Не удалось получить статистику');
  }
};
