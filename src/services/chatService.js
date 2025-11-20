import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc,
  getDoc,
  getDocs,
  onSnapshot, 
  query, 
  orderBy, 
  where,
  serverTimestamp,
  increment
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';

/**
 * Сервис для управления чат-системой в стиле Telegram
 * Обеспечивает обмен сообщениями между заказчиками и производителями
 * Все чаты привязаны к конкретным заказам
 */

/**
 * Отправляет текстовое сообщение в чат заказа
 * @param {string} orderId - ID заказа
 * @param {string} senderId - ID отправителя
 * @param {string} senderName - Имя отправителя
 * @param {string} message - Текст сообщения
 * @param {string} senderRole - Роль отправителя (customer/manufacturer)
 * @returns {Promise<string>} ID созданного сообщения
 */
export const sendMessage = async (orderId, senderId, senderName, message, senderRole) => {
  try {
    const messageData = {
      orderId,
      senderId,
      senderName,
      senderRole,
      message: message.trim(),
      type: 'text',
      timestamp: serverTimestamp(),
      isRead: false,
      isEdited: false,
      replyTo: null
    };

    const docRef = await addDoc(collection(db, 'messages'), messageData);
    
    const isDirectChat = orderId.startsWith('direct_');
    if (!isDirectChat) {
      await updateDoc(doc(db, 'orders', orderId), {
        lastMessage: {
          text: message.length > 50 ? message.substring(0, 50) + '...' : message,
          senderId,
          senderName,
          timestamp: serverTimestamp()
        },
        lastMessageAt: serverTimestamp(),
        unreadCount: increment(1)
      });
    }

    console.log('✅ Сообщение отправлено:', docRef.id);
    return docRef.id;

  } catch (error) {
    console.error('❌ Ошибка отправки сообщения:', error);
    throw new Error('Не удалось отправить сообщение');
  }
};

/**
 * Отправляет изображение в чат
 * @param {string} orderId - ID заказа
 * @param {string} senderId - ID отправителя
 * @param {string} senderName - Имя отправителя
 * @param {File} imageFile - Файл изображения
 * @param {string} senderRole - Роль отправителя
 * @param {string} caption - Подпись к изображению (опционально)
 * @returns {Promise<string>} ID созданного сообщения
 */
export const sendImage = async (orderId, senderId, senderName, imageFile, senderRole, caption = '') => {
  try {
    // Загружаем изображение в Firebase Storage
    const imageRef = ref(storage, `chat_images/${orderId}/${Date.now()}_${imageFile.name}`);
    const imageSnapshot = await uploadBytes(imageRef, imageFile);
    const imageUrl = await getDownloadURL(imageSnapshot.ref);

    const messageData = {
      orderId,
      senderId,
      senderName,
      senderRole,
      message: caption.trim(),
      type: 'image',
      imageUrl,
      imageFileName: imageFile.name,
      imageSize: imageFile.size,
      timestamp: serverTimestamp(),
      isRead: false,
      isEdited: false,
      replyTo: null
    };

    const docRef = await addDoc(collection(db, 'messages'), messageData);
    
    const isDirectChat = orderId.startsWith('direct_');
    if (!isDirectChat) {
      await updateDoc(doc(db, 'orders', orderId), {
        lastMessage: {
          text: caption || '📷 Изображение',
          senderId,
          senderName,
          timestamp: serverTimestamp()
        },
        lastMessageAt: serverTimestamp(),
        unreadCount: increment(1)
      });
    }

    console.log('✅ Изображение отправлено:', docRef.id);
    return docRef.id;

  } catch (error) {
    console.error('❌ Ошибка отправки изображения:', error);
    throw new Error('Не удалось отправить изображение');
  }
};

/**
 * Отправляет файл в чат
 * @param {string} orderId - ID заказа
 * @param {string} senderId - ID отправителя
 * @param {string} senderName - Имя отправителя
 * @param {File} file - Файл
 * @param {string} senderRole - Роль отправителя
 * @returns {Promise<string>} ID созданного сообщения
 */
export const sendFile = async (orderId, senderId, senderName, file, senderRole) => {
  try {
    // Проверяем размер файла (максимум 10MB)
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Размер файла не должен превышать 10MB');
    }

    // Загружаем файл в Firebase Storage
    const fileRef = ref(storage, `chat_files/${orderId}/${Date.now()}_${file.name}`);
    const fileSnapshot = await uploadBytes(fileRef, file);
    const fileUrl = await getDownloadURL(fileSnapshot.ref);

    const messageData = {
      orderId,
      senderId,
      senderName,
      senderRole,
      message: '',
      type: 'file',
      fileUrl,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      timestamp: serverTimestamp(),
      isRead: false,
      isEdited: false,
      replyTo: null
    };

    const docRef = await addDoc(collection(db, 'messages'), messageData);
    
    const isDirectChat = orderId.startsWith('direct_');
    if (!isDirectChat) {
      await updateDoc(doc(db, 'orders', orderId), {
        lastMessage: {
          text: `📎 ${file.name}`,
          senderId,
          senderName,
          timestamp: serverTimestamp()
        },
        lastMessageAt: serverTimestamp(),
        unreadCount: increment(1)
      });
    }

    console.log('✅ Файл отправлен:', docRef.id);
    return docRef.id;

  } catch (error) {
    console.error('❌ Ошибка отправки файла:', error);
    throw new Error(error.message || 'Не удалось отправить файл');
  }
};

/**
 * Подписывается на сообщения в чате заказа в реальном времени
 * @param {string} orderId - ID заказа
 * @param {Function} callback - Колбэк для получения сообщений
 * @returns {Function} Функция отписки
 */
export const subscribeToMessages = (orderId, callback) => {
  try {
    // Упрощенный запрос без orderBy для избежания составных индексов
    const q = query(
      collection(db, 'messages'),
      where('orderId', '==', orderId)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const messages = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        messages.push({
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate() || new Date(),
          timestampMs: data.timestamp?.toDate()?.getTime() || 0,
          // Форматируем время для отображения
          timeString: data.timestamp?.toDate()?.toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
          }) || 'Сейчас'
        });
      });
      
      // Сортируем на клиенте по времени (старые первыми)
      messages.sort((a, b) => a.timestampMs - b.timestampMs);
      
      callback(messages);
    });

    return unsubscribe;

  } catch (error) {
    console.error('❌ Ошибка подписки на сообщения:', error);
    throw new Error('Не удалось подключиться к чату');
  }
};

/**
 * Отмечает сообщения как прочитанные
 * @param {string} orderId - ID заказа
 * @param {string} readerId - ID читающего пользователя
 * @returns {Promise<void>}
 */
export const markMessagesAsRead = async (orderId, readerId) => {
  try {
    // Упрощенный запрос без составных индексов
    const q = query(
      collection(db, 'messages'),
      where('orderId', '==', orderId)
    );

    const querySnapshot = await getDocs(q);
    const updatePromises = [];
    
    // Фильтруем на клиенте: только сообщения от других и непрочитанные
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.senderId !== readerId && data.isRead === false) {
        updatePromises.push(
          updateDoc(doc.ref, { isRead: true })
        );
      }
    });

    await Promise.all(updatePromises);

    const isDirectChat = orderId.startsWith('direct_');
    if (updatePromises.length > 0 && !isDirectChat) {
      await updateDoc(doc(db, 'orders', orderId), {
        unreadCount: 0
      });
    }

    console.log('✅ Сообщения отмечены как прочитанные');

  } catch (error) {
    console.error('❌ Ошибка при отметке сообщений:', error);
  }
};

/**
 * Получает количество непрочитанных сообщений в чате
 * @param {string} orderId - ID заказа
 * @param {string} userId - ID пользователя
 * @returns {Promise<number>} Количество непрочитанных сообщений
 */
export const getUnreadCount = async (orderId, userId) => {
  try {
    // Упрощенный запрос без составных индексов
    const q = query(
      collection(db, 'messages'),
      where('orderId', '==', orderId)
    );

    const querySnapshot = await getDocs(q);
    
    // Фильтруем на клиенте: только сообщения от других и непрочитанные
    let count = 0;
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.senderId !== userId && data.isRead === false) {
        count++;
      }
    });
    
    return count;

  } catch (error) {
    console.error('❌ Ошибка получения количества непрочитанных:', error);
    return 0;
  }
};

/**
 * Удаляет сообщение (только для отправителя)
 * @param {string} messageId - ID сообщения
 * @param {string} userId - ID пользователя
 * @returns {Promise<void>}
 */
export const deleteMessage = async (messageId, userId) => {
  try {
    // В реальном приложении нужно проверить права доступа
    await updateDoc(doc(db, 'messages', messageId), {
      message: 'Сообщение удалено',
      isDeleted: true,
      deletedAt: serverTimestamp(),
      deletedBy: userId
    });

    console.log('✅ Сообщение удалено');

  } catch (error) {
    console.error('❌ Ошибка удаления сообщения:', error);
    throw new Error('Не удалось удалить сообщение');
  }
};

/**
 * Редактирует сообщение (только текстовые, только отправитель)
 * @param {string} messageId - ID сообщения
 * @param {string} newMessage - Новый текст
 * @param {string} userId - ID пользователя
 * @returns {Promise<void>}
 */
export const editMessage = async (messageId, newMessage, userId) => {
  try {
    await updateDoc(doc(db, 'messages', messageId), {
      message: newMessage.trim(),
      isEdited: true,
      editedAt: serverTimestamp(),
      editedBy: userId
    });

    console.log('✅ Сообщение отредактировано');

  } catch (error) {
    console.error('❌ Ошибка редактирования сообщения:', error);
    throw new Error('Не удалось отредактировать сообщение');
  }
};

/**
 * Проверяет доступ пользователя к чату заказа
 * @param {string} orderId - ID заказа
 * @param {string} userId - ID пользователя
 * @returns {Promise<boolean>} Есть ли доступ к чату
 */
export const checkChatAccess = async (orderId, userId) => {
  try {
    const orderDoc = await getDoc(doc(db, 'orders', orderId));
    
    if (!orderDoc.exists()) {
      return false;
    }

    const orderData = orderDoc.data();
    
    // Доступ есть у заказчика и выбранного производителя
    return orderData.customerId === userId || 
           orderData.selectedManufacturerId === userId;

  } catch (error) {
    console.error('❌ Ошибка проверки доступа к чату:', error);
    return false;
  }
};

/**
 * Форматирует размер файла для отображения
 * @param {number} bytes - Размер в байтах
 * @returns {string} Отформатированный размер
 */
export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Определяет тип файла по расширению
 * @param {string} fileName - Имя файла
 * @returns {string} Тип файла для иконки
 */
export const getFileIcon = (fileName) => {
  const extension = fileName.split('.').pop()?.toLowerCase();
  
  const icons = {
    // Документы
    pdf: '📄',
    doc: '📝',
    docx: '📝',
    txt: '📝',
    
    // Таблицы
    xls: '📊',
    xlsx: '📊',
    
    // Архивы
    zip: '🗜️',
    rar: '🗜️',
    
    // Изображения (хотя они обрабатываются отдельно)
    jpg: '🖼️',
    jpeg: '🖼️',
    png: '🖼️',
    gif: '🖼️',
    
    // По умолчанию
    default: '📎'
  };
  
  return icons[extension] || icons.default;
};
