/**
 * Сервис для управления чат-системой через API и WebSocket
 */

import api, { handleApiError, getSocket, initSocket } from '../config/api';
import { Message, Chat, User, ApiResponse } from '../types';
import { Socket } from 'socket.io-client';

/**
 * Отправляет текстовое сообщение в чат заказа
 * @param orderId - ID заказа
 * @param message - Текст сообщения
 * @param replyTo - ID сообщения для ответа (опционально)
 * @returns Созданное сообщение
 */
export const sendMessage = async (orderId: string, message: string, replyTo: string | null = null): Promise<Message> => {
  try {
    const response = await api.post<ApiResponse<Message>>(`/messages/${orderId}`, {
      message: message.trim(),
      messageType: 'text',
      replyTo
    });
    
    return (response.data?.data || response.data) as Message;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отправить сообщение'));
  }
};

/**
 * Отправляет изображение в чат
 * @param orderId - ID заказа
 * @param imageUrl - URL изображения
 * @param imageFileName - Имя файла изображения
 * @param imageSize - Размер файла
 * @param caption - Подпись к изображению (опционально)
 * @returns Созданное сообщение
 */
export const sendImage = async (
  orderId: string, 
  imageUrl: string, 
  imageFileName: string, 
  imageSize: number, 
  caption: string = ''
): Promise<Message> => {
  try {
    const payload = {
      message: caption.trim() || '',
      messageType: 'image',
      imageUrl,
      imageFileName: imageFileName || null,
      imageSize: imageSize || null
    };
    const response = await api.post<ApiResponse<Message>>(`/messages/${orderId}`, payload);
    
    return (response.data?.data || response.data) as Message;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отправить изображение'));
  }
};

/**
 * Отправляет файл в чат
 * @param orderId - ID заказа
 * @param fileUrl - URL файла
 * @param fileName - Имя файла
 * @param fileSize - Размер файла
 * @param fileType - Тип файла
 * @returns Созданное сообщение
 */
export const sendFile = async (
  orderId: string, 
  fileUrl: string, 
  fileName: string, 
  fileSize: number, 
  fileType: string
): Promise<Message> => {
  try {
    const response = await api.post<ApiResponse<Message>>(`/messages/${orderId}`, {
      messageType: 'file',
      fileUrl,
      fileName,
      fileSize,
      fileType
    });
    
    return (response.data?.data || response.data) as Message;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отправить файл'));
  }
};

/**
 * Получает список чатов пользователя
 * @returns Список чатов
 */
export const getChats = async (): Promise<Chat[]> => {
  try {
    const response = await api.get<ApiResponse<{ chats: Chat[] }>>('/messages/chats');
    const responseData = response.data?.data || response.data || { chats: [] };
    return (responseData as { chats: Chat[] }).chats || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить список чатов'));
  }
};

/**
 * Опции пагинации для сообщений
 */
export interface MessagePaginationOptions {
  limit?: number;
  offset?: number;
}

/**
 * Получает сообщения чата заказа
 * @param orderId - ID заказа
 * @param options - Опции пагинации
 * @returns Сообщения
 */
export const getMessages = async (orderId: string, options: MessagePaginationOptions = {}): Promise<Message[]> => {
  try {
    const params = new URLSearchParams();
    
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.offset) params.append('offset', options.offset.toString());

    const response = await api.get<ApiResponse<{ messages: Message[] }>>(`/messages/${orderId}?${params.toString()}`);
    const responseData = response.data?.data || response.data || { messages: [] };
    return (responseData as { messages: Message[] }).messages || [];
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить сообщения'));
  }
};

/**
 * Отмечает сообщение как прочитанное
 * @param messageId - ID сообщения
 */
export const markMessageAsRead = async (messageId: string): Promise<void> => {
  try {
    await api.put(`/messages/${messageId}/read`);
  } catch (error: any) {
    // Игнорируем ошибку, если сообщение уже прочитано или не найдено
    if (error?.response?.status === 404) {
      return;
    }
    // Не выбрасываем ошибку, так как это не критично
  }
};

/**
 * Получает количество непрочитанных сообщений
 * @returns Количество непрочитанных сообщений
 */
export const getUnreadCount = async (): Promise<number> => {
  try {
    const response = await api.get<ApiResponse<{ unreadCount: number }>>('/messages/unread/count');
    return (response.data?.data || response.data || { unreadCount: 0 }) as number;
  } catch (error) {
    return 0;
  }
};

/**
 * Редактирует текстовое сообщение
 * @param messageId - ID сообщения
 * @param newMessage - Новый текст сообщения
 * @returns Обновленное сообщение
 */
export const editMessage = async (messageId: string, newMessage: string): Promise<Message> => {
  try {
    const response = await api.put<ApiResponse<Message>>(`/messages/${messageId}`, {
      message: newMessage.trim()
    });
    
    return (response.data?.data || response.data) as Message;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось отредактировать сообщение'));
  }
};

/**
 * Удаляет сообщение
 * @param messageId - ID сообщения
 */
export const deleteMessage = async (messageId: string): Promise<void> => {
  try {
    await api.delete(`/messages/${messageId}`);
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось удалить сообщение'));
  }
};

/**
 * WebSocket функции для реального времени
 */

/**
 * Типы колбэков для WebSocket событий
 */
export type MessageCallback = (message: Message) => void;
export type MessageDeletedCallback = (data: { messageId: string; orderId: string }) => void;

/**
 * Подписывается на сообщения чата через WebSocket
 * @param orderId - ID заказа
 * @param onMessage - Колбэк для новых сообщений
 * @param onMessageEdited - Колбэк для отредактированных сообщений
 * @param onMessageDeleted - Колбэк для удаленных сообщений
 * @returns Функция отписки
 */
export const subscribeToMessages = (
  orderId: string, 
  onMessage?: MessageCallback, 
  onMessageEdited?: MessageCallback, 
  onMessageDeleted?: MessageDeletedCallback
): (() => void) => {
  try {
    const socket = getSocket() || initSocket();
    
    if (!socket) {
      return () => {};
    }

    // Присоединяемся к комнате чата
    socket.emit('join-order-chat', orderId);

    // Обработчики событий
    const handleNewMessage = (messageData: Message) => {
      if (onMessage) onMessage(messageData);
    };

    const handleMessageEdited = (messageData: Message) => {
      if (onMessageEdited) onMessageEdited(messageData);
    };

    const handleMessageDeleted = (data: { messageId: string; orderId: string }) => {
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
    return () => {};
  }
};

/**
 * Отправляет уведомление о новом сообщении через WebSocket
 * @param orderId - ID заказа
 * @param messageData - Данные сообщения
 */
export const emitNewMessage = (orderId: string, messageData: Partial<Message>): void => {
  try {
    const socket = getSocket();
    if (socket && socket.connected) {
      socket.emit('send-message', {
        orderId,
        ...messageData
      });
    }
  } catch (error) {
    // Игнорируем ошибки WebSocket
  }
};

/**
 * Форматирует размер файла для отображения
 * @param bytes - Размер в байтах
 * @returns Отформатированный размер
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Определяет тип файла по расширению для отображения иконки
 * @param fileName - Имя файла
 * @returns Эмодзи иконка файла
 */
export const getFileIcon = (fileName: string): string => {
  const extension = fileName.split('.').pop()?.toLowerCase();
  
  const icons: Record<string, string> = {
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
  
  return icons[extension || ''] || icons.default;
};

/**
 * Форматирует время сообщения
 * @param timestamp - Временная метка
 * @returns Отформатированное время
 */
export const formatMessageTime = (timestamp: string | Date): string => {
  try {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);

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
 * @param orderId - ID заказа
 * @param user - Данные пользователя
 * @returns Есть ли доступ к чату
 */
export const checkChatAccess = (orderId: string, user: User | null): boolean => {
  if (!user) return false;

  // Админ и тестеры имеют доступ ко всем чатам
  if (user.role === 'admin' || user.role?.startsWith('tester_')) {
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
 * @param messageIds - Массив ID сообщений
 */
export const markMessagesAsRead = async (messageIds: string[]): Promise<void> => {
  try {
    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      return;
    }

    await Promise.all(
      messageIds.map(messageId => markMessageAsRead(messageId))
    );
  } catch (error) {
    // Не выбрасываем ошибку, так как это не критично
  }
};

