import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { 
  sendMessage, 
  sendImage, 
  sendFile, 
  subscribeToMessages, 
  markMessagesAsRead,
  formatFileSize,
  getFileIcon
} from '../services/chatService';

/**
 * Компонент чата в стиле Telegram
 * Полнофункциональный чат для общения заказчика и производителя по конкретному заказу
 * @param {string} orderId - ID заказа
 * @param {Object} orderData - Данные заказа
 * @param {Function} onClose - Функция закрытия чата
 */
const ChatComponent = ({ orderId, orderData, onClose }) => {
  const { currentUser } = useAuth();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const chatContainerRef = useRef(null);

  // Определяем участников чата
  const isCustomer = currentUser?.uid === orderData?.customerId;
  const isManufacturer = currentUser?.uid === orderData?.selectedManufacturerId;
  const otherParticipant = isCustomer ? orderData?.selectedManufacturerName : orderData?.customerName;

  useEffect(() => {
    if (!orderId || !currentUser) return;

    // Подписываемся на сообщения в реальном времени
    const unsubscribe = subscribeToMessages(orderId, (newMessages) => {
      setMessages(newMessages);
      setLoading(false);
      
      // Автоматически скроллим к новым сообщениям
      setTimeout(() => {
        scrollToBottom();
      }, 100);
    });

    // Отмечаем сообщения как прочитанные при открытии
    markMessagesAsRead(orderId, currentUser.uid);

    return () => {
      unsubscribe();
    };
  }, [orderId, currentUser]);

  // Автоскролл к низу при новых сообщениях
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  /**
   * Отправка текстового сообщения
   */
  const handleSendMessage = async (e) => {
    e.preventDefault();
    
    if (!newMessage.trim() || sending) return;

    const messageText = newMessage.trim();
    setNewMessage('');
    setSending(true);

    try {
      await sendMessage(
        orderId,
        currentUser.uid,
        currentUser.name || currentUser.displayName,
        messageText,
        isCustomer ? 'customer' : 'manufacturer'
      );
    } catch (error) {
      console.error('Ошибка отправки сообщения:', error);
      alert('Не удалось отправить сообщение');
      setNewMessage(messageText); // Возвращаем текст обратно
    } finally {
      setSending(false);
    }
  };

  /**
   * Обработка отправки изображения
   */
  const handleImageSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Проверяем что это изображение
    if (!file.type.startsWith('image/')) {
      alert('Можно отправлять только изображения');
      return;
    }

    // Проверяем размер (максимум 5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('Размер изображения не должен превышать 5MB');
      return;
    }

    setSending(true);
    setShowAttachMenu(false);

    try {
      await sendImage(
        orderId,
        currentUser.uid,
        currentUser.name || currentUser.displayName,
        file,
        isCustomer ? 'customer' : 'manufacturer'
      );
    } catch (error) {
      console.error('Ошибка отправки изображения:', error);
      alert('Не удалось отправить изображение');
    } finally {
      setSending(false);
    }

    // Очищаем input
    e.target.value = '';
  };

  /**
   * Обработка отправки файла
   */
  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Проверяем размер (максимум 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('Размер файла не должен превышать 10MB');
      return;
    }

    setSending(true);
    setShowAttachMenu(false);

    try {
      await sendFile(
        orderId,
        currentUser.uid,
        currentUser.name || currentUser.displayName,
        file,
        isCustomer ? 'customer' : 'manufacturer'
      );
    } catch (error) {
      console.error('Ошибка отправки файла:', error);
      alert('Не удалось отправить файл');
    } finally {
      setSending(false);
    }

    // Очищаем input
    e.target.value = '';
  };

  /**
   * Обработка нажатия Enter для отправки сообщения
   */
  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(e);
    }
  };

  /**
   * Рендер отдельного сообщения
   */
  const renderMessage = (message) => {
    const isOwn = message.senderId === currentUser?.uid;
    const messageClass = isOwn 
      ? 'ml-auto bg-blue-500 text-white' 
      : 'mr-auto bg-white text-gray-900 border border-gray-200';

    return (
      <div
        key={message.id}
        className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl mb-2 ${messageClass} break-words`}
      >
        {/* Имя отправителя (только для чужих сообщений) */}
        {!isOwn && (
          <div className="text-xs text-gray-500 mb-1 font-medium">
            {message.senderName}
          </div>
        )}

        {/* Содержимое сообщения */}
        {message.type === 'text' && (
          <div className="whitespace-pre-wrap">
            {message.isDeleted ? (
              <em className={isOwn ? 'text-blue-200' : 'text-gray-400'}>
                Сообщение удалено
              </em>
            ) : (
              message.message
            )}
          </div>
        )}

        {message.type === 'image' && !message.isDeleted && (
          <div>
            <img
              src={message.imageUrl}
              alt="Изображение"
              className="max-w-full rounded-lg mb-2 cursor-pointer hover:opacity-90"
              onClick={() => window.open(message.imageUrl, '_blank')}
              loading="lazy"
            />
            {message.message && (
              <div className="whitespace-pre-wrap">{message.message}</div>
            )}
          </div>
        )}

        {message.type === 'file' && !message.isDeleted && (
          <div className="flex items-center space-x-3 p-2 bg-gray-50 rounded-lg">
            <span className="text-2xl">{getFileIcon(message.fileName)}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {message.fileName}
              </p>
              <p className="text-xs text-gray-500">
                {formatFileSize(message.fileSize)}
              </p>
            </div>
            <button
              onClick={() => window.open(message.fileUrl, '_blank')}
              className="flex-shrink-0 text-blue-600 hover:text-blue-800 text-sm"
            >
              📥
            </button>
          </div>
        )}

        {/* Время и статус */}
        <div className={`text-xs mt-1 flex items-center justify-end space-x-1 ${
          isOwn ? 'text-blue-200' : 'text-gray-400'
        }`}>
          {message.isEdited && <span>(изм.)</span>}
          <span>{message.timeString}</span>
          {isOwn && (
            <span className="ml-1">
              {message.isRead ? '✓✓' : '✓'}
            </span>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка сообщений...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Шапка чата */}
      <div className="flex items-center justify-between p-4 bg-white border-b border-gray-200">
        <div className="flex items-center space-x-3">
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-xl"
          >
            ←
          </button>
          <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white font-semibold">
            {otherParticipant?.charAt(0)?.toUpperCase() || '?'}
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">{otherParticipant}</h3>
            <p className="text-sm text-gray-500">
              {isCustomer ? 'Производитель' : 'Заказчик'} • Заказ: {orderData?.title}
            </p>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          <button className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100">
            📞
          </button>
          <button className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100">
            ⋯
          </button>
        </div>
      </div>

      {/* Область сообщений */}
      <div 
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto p-4 space-y-2"
        style={{ maxHeight: '60vh' }}
      >
        {messages.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-4xl mb-4">💬</div>
            <h4 className="text-lg font-semibold text-gray-800 mb-2">Начните общение</h4>
            <p className="text-gray-600">
              Обсудите детали заказа с {isCustomer ? 'производителем' : 'заказчиком'}
            </p>
          </div>
        ) : (
          messages.map(renderMessage)
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Поле ввода */}
      <div className="p-4 bg-white border-t border-gray-200">
        <form onSubmit={handleSendMessage} className="flex items-end space-x-2">
          {/* Кнопка прикрепления */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowAttachMenu(!showAttachMenu)}
              className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
            >
              📎
            </button>

            {/* Меню прикрепления */}
            {showAttachMenu && (
              <div className="absolute bottom-12 left-0 bg-white border border-gray-200 rounded-lg shadow-lg p-2 space-y-1">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="flex items-center space-x-2 w-full px-3 py-2 text-left hover:bg-gray-100 rounded"
                >
                  <span>🖼️</span>
                  <span className="text-sm">Изображение</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center space-x-2 w-full px-3 py-2 text-left hover:bg-gray-100 rounded"
                >
                  <span>📎</span>
                  <span className="text-sm">Файл</span>
                </button>
              </div>
            )}
          </div>

          {/* Поле ввода текста */}
          <div className="flex-1">
            <textarea
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Напишите сообщение..."
              className="w-full px-4 py-2 border border-gray-300 rounded-2xl resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              rows="1"
              disabled={sending}
              style={{ maxHeight: '120px' }}
            />
          </div>

          {/* Кнопка отправки */}
          <button
            type="submit"
            disabled={!newMessage.trim() || sending}
            className={`p-2 rounded-full transition duration-200 ${
              newMessage.trim() && !sending
                ? 'bg-blue-500 hover:bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            {sending ? (
              <div className="w-5 h-5 animate-spin border-2 border-white border-t-transparent rounded-full"></div>
            ) : (
              '➤'
            )}
          </button>
        </form>

        {/* Скрытые input для файлов */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageSelect}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>
    </div>
  );
};

export default ChatComponent;
