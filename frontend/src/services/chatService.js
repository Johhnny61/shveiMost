/**
 * Сервис для управления чат-системой через API и WebSocket
 */

import api, { handleApiError, getSocket, initSocket } from '../config/api';

/**
 * Отправляет текстовое сообщение в чат заказа
 * @param {string} orderId - ID заказа
 * @param {string} message - Текст сообщения
 * @param {string} replyTo - ID сообщения для ответа (опционально)
 * @returns {Promise<Object>} Созданное сообщение
 */
export const sendMessage = async (orderId, message, replyTo = null) => {
  try {
    const response = await api.post(`/messages/${orderId}`, {
      message: message.trim(),
      messageType: 'text',
      replyTo
    });
    
    console.log('✅ Сообщение отправлено');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отправки сообщения:', error);
    throw new Error(handleApiError(error, 'Не удалось отправить сообщение'));
  }
};

/**
 * Отправляет изображение в чат
 * @param {string} orderId - ID заказа
 * @param {string} imageUrl - URL изображения
 * @param {string} imageFileName - Имя файла изображения
 * @param {number} imageSize - Размер файла
 * @param {string} caption - Подпись к изображению (опционально)
 * @returns {Promise<Object>} Созданное сообщение
 */
export const sendImage = async (orderId, imageUrl, imageFileName, imageSize, caption = '') => {
  try {
    const payload = {
      message: caption.trim() || '',
      messageType: 'image',
      imageUrl,
      imageFileName: imageFileName || null,
      imageSize: imageSize || null
    };
    console.log('📤 Отправка изображения:', { orderId, payload });
    const response = await api.post(`/messages/${orderId}`, payload);
    
    console.log('✅ Изображение отправлено');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отправки изображения:', error);
    throw new Error(handleApiError(error, 'Не удалось отправить изображение'));
  }
};

/**
 * Отправляет файл в чат
 * @param {string} orderId - ID заказа
 * @param {string} fileUrl - URL файла
 * @param {string} fileName - Имя файла
 * @param {number} fileSize - Размер файла
 * @param {string} fileType - Тип файла
 * @returns {Promise<Object>} Созданное сообщение
 */
export const sendFile = async (orderId, fileUrl, fileName, fileSize, fileType) => {
  try {
    const response = await api.post(`/messages/${orderId}`, {
      messageType: 'file',
      fileUrl,
      fileName,
      fileSize,
      fileType
    });
    
    console.log('✅ Файл отправлен');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка отправки файла:', error);
    throw new Error(handleApiError(error, 'Не удалось отправить файл'));
  }
};

/**
 * Получает список чатов пользователя
 * @returns {Promise<Array>} Список чатов
 */
export const getChats = async () => {
  try {
    const response = await api.get('/messages/chats');
    // API возвращает данные в формате { success: true, data: { chats: [...], total: ... }, message: "..." }
    const responseData = response.data.data || response.data;
    return responseData.chats || []; // Возвращаем только массив чатов
  } catch (error) {
    console.error('❌ Ошибка получения списка чатов:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить список чатов'));
  }
};

/**
 * Получает сообщения чата заказа
 * @param {string} orderId - ID заказа
 * @param {Object} options - Опции пагинации
 * @returns {Promise<Object>} Сообщения с пагинацией
 */
export const getMessages = async (orderId, options = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get(`/messages/${orderId}?${params.toString()}`);
    // API возвращает данные в формате { success: true, data: { messages: [...], pagination: {...} }, message: "..." }
    const responseData = response.data.data || response.data;
    return responseData.messages || []; // Возвращаем только массив сообщений
  } catch (error) {
    console.error('❌ Ошибка получения сообщений:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить сообщения'));
  }
};

/**
 * Отмечает сообщение как прочитанное
 * @param {string} messageId - ID сообщения
 * @returns {Promise<void>}
 */
export const markMessageAsRead = async (messageId) => {
  try {
    await api.put(`/messages/${messageId}/read`);
    console.log('✅ Сообщение отмечено как прочитанное');
  } catch (error) {
    // Игнорируем ошибку, если сообщение уже прочитано или не найдено
    // Это нормальное поведение, не нужно показывать ошибку пользователю
    if (error.response?.status === 404) {
      // Сообщение уже прочитано или не найдено - это нормально
      return;
    }
    console.error('❌ Ошибка при отметке сообщения:', error);
    // Не выбрасываем ошибку, так как это не критично
  }
};

/**
 * Получает количество непрочитанных сообщений
 * @returns {Promise<number>} Количество непрочитанных сообщений
 */
export const getUnreadCount = async () => {
  try {
    const response = await api.get('/messages/unread/count');
    return response.data.unreadCount;
  } catch (error) {
    console.error('❌ Ошибка получения количества непрочитанных:', error);
    return 0;
  }
};

/**
 * Редактирует текстовое сообщение
 * @param {string} messageId - ID сообщения
 * @param {string} newMessage - Новый текст сообщения
 * @returns {Promise<Object>} Обновленное сообщение
 */
export const editMessage = async (messageId, newMessage) => {
  try {
    const response = await api.put(`/messages/${messageId}`, {
      message: newMessage.trim()
    });
    
    console.log('✅ Сообщение отредактировано');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка редактирования сообщения:', error);
    throw new Error(handleApiError(error, 'Не удалось отредактировать сообщение'));
  }
};

/**
 * Удаляет сообщение
 * @param {string} messageId - ID сообщения
 * @returns {Promise<void>}
 */
export const deleteMessage = async (messageId) => {
  try {
    await api.delete(`/messages/${messageId}`);
    console.log('✅ Сообщение удалено');
  } catch (error) {
    console.error('❌ Ошибка удаления сообщения:', error);
    throw new Error(handleApiError(error, 'Не удалось удалить сообщение'));
  }
};

/**
 * WebSocket функции для реального времени
 */

/**
 * Подписывается на сообщения чата через WebSocket
 * @param {string} orderId - ID заказа
 * @param {Function} onMessage - Колбэк для новых сообщений
 * @param {Function} onMessageEdited - Колбэк для отредактированных сообщений
 * @param {Function} onMessageDeleted - Колбэк для удаленных сообщений
 * @returns {Function} Функция отписки
 */
export const subscribeToMessages = (orderId, onMessage, onMessageEdited, onMessageDeleted) => {
  try {
    const socket = getSocket() || initSocket();
    
    if (!socket) {
      console.error('❌ WebSocket не доступен');
      return () => {};
    }

    // Присоединяемся к комнате чата
    socket.emit('join-order-chat', orderId);

    // Обработчики событий
    const handleNewMessage = (messageData) => {
      console.log('📨 Новое сообщение получено:', messageData);
      if (onMessage) onMessage(messageData);
    };

    const handleMessageEdited = (messageData) => {
      console.log('✏️ Сообщение отредактировано:', messageData);
      if (onMessageEdited) onMessageEdited(messageData);
    };

    const handleMessageDeleted = (data) => {
      console.log('🗑️ Сообщение удалено:', data);
      if (onMessageDeleted) onMessageDeleted(data);
    };

    // Подписываемся на события
    socket.on('new-message', handleNewMessage);
    socket.on('message-edited', handleMessageEdited);
    socket.on('message-deleted', handleMessageDeleted);

    // Возвращаем функцию отписки
    return () => {
      socket.emit('leave-order-chat', orderId);
      socket.off('new-message', handleNewMessage);
      socket.off('message-edited', handleMessageEdited);
      socket.off('message-deleted', handleMessageDeleted);
    };
  } catch (error) {
    console.error('❌ Ошибка подписки на сообщения:', error);
    return () => {};
  }
};

/**
 * Отправляет уведомление о новом сообщении через WebSocket
 * @param {string} orderId - ID заказа
 * @param {Object} messageData - Данные сообщения
 */
export const emitNewMessage = (orderId, messageData) => {
  try {
    const socket = getSocket();
    if (socket && socket.connected) {
      socket.emit('send-message', {
        orderId,
        ...messageData
      });
    }
  } catch (error) {
    console.error('❌ Ошибка отправки уведомления о сообщении:', error);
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
 * Определяет тип файла по расширению для отображения иконки
 * @param {string} fileName - Имя файла
 * @returns {string} Эмодзи иконка файла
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
    
    // Изображения
    jpg: '🖼️',
    jpeg: '🖼️',
    png: '🖼️',
    gif: '🖼️',
    webp: '🖼️',
    
    // По умолчанию
    default: '📎'
  };
  
  return icons[extension] || icons.default;
};

/**
 * Форматирует время сообщения
 * @param {string|Date} timestamp - Временная метка
 * @returns {string} Отформатированное время
 */
export const formatMessageTime = (timestamp) => {
  try {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInHours = (now - date) / (1000 * 60 * 60);

    if (diffInHours < 24) {
      // Показываем только время если сообщение сегодня
      return date.toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } else if (diffInHours < 48) {
      // Показываем "вчера" + время
      return 'вчера ' + date.toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } else {
      // Показываем дату + время
      return date.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    }
  } catch (error) {
    return 'Сейчас';
  }
};

/**
 * Проверяет доступ пользователя к чату заказа
 * @param {string} orderId - ID заказа
 * @param {Object} user - Данные пользователя
 * @returns {boolean} Есть ли доступ к чату
 */
export const checkChatAccess = (orderId, user) => {
  if (!user) return false;

  // Админ и тестеры имеют доступ ко всем чатам
  if (user.role === 'admin' || user.role.startsWith('tester_')) {
    return true;
  }

  // Прямой чат с админом
  if (orderId.startsWith('direct_admin_')) {
    const chatUserId = orderId.replace('direct_admin_', '');
    return chatUserId === user.id;
  }

  // Для остальных проверка доступа происходит на сервере
  return true;
};

/**
 * Отмечает множественные сообщения как прочитанные
 * @param {Array<string>} messageIds - Массив ID сообщений
 * @returns {Promise<void>}
 */
export const markMessagesAsRead = async (messageIds) => {
  try {
    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      return;
    }

    await Promise.all(
      messageIds.map(messageId => markMessageAsRead(messageId))
    );
    
    console.log(`✅ Отмечено ${messageIds.length} сообщений как прочитанные`);
  } catch (error) {
    console.error('❌ Ошибка при отметке сообщений как прочитанных:', error);
    // Не выбрасываем ошибку, так как это не критично
  }
};
