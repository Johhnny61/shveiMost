import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';

/**
 * Компонент уведомлений о новых сообщениях в чатах
 * Показывает красный индикатор с количеством непрочитанных сообщений
 * Можно интегрировать в заголовок сайта или дашборд
 */
const ChatNotifications = ({ className = '' }) => {
  const { currentUser } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentMessages, setRecentMessages] = useState([]);

  useEffect(() => {
    if (!currentUser?.uid) return;

    // Упрощенный запрос без orderBy для избежания составных индексов
    // Фильтрация и сортировка на клиенте
    const q = query(
      collection(db, 'messages'),
      where('isRead', '==', false)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const messages = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // Фильтруем на клиенте: только чужие сообщения
        if (data.senderId !== currentUser.uid) {
          messages.push({
            id: doc.id,
            ...data,
            timestamp: data.timestamp?.toDate() || new Date(),
            timestampMs: data.timestamp?.toDate()?.getTime() || 0
          });
        }
      });

      // Сортируем на клиенте по времени (новые первыми)
      messages.sort((a, b) => b.timestampMs - a.timestampMs);

      setRecentMessages(messages);
      setUnreadCount(messages.length);
    });

    return () => unsubscribe();
  }, [currentUser]);

  if (unreadCount === 0) return null;

  return (
    <div className={`relative ${className}`}>
      {/* Индикатор непрочитанных сообщений */}
      <div className="absolute -top-2 -right-2 bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center font-medium z-10">
        {unreadCount > 99 ? '99+' : unreadCount}
      </div>
      
      {/* Пульсирующая анимация для привлечения внимания */}
      <div className="absolute -top-2 -right-2 bg-red-500 rounded-full h-5 w-5 animate-ping opacity-75"></div>
    </div>
  );
};

/**
 * Компонент списка непрочитанных сообщений для dropdown меню
 */
export const ChatNotificationsList = ({ onMessageClick, onClose }) => {
  const { currentUser } = useAuth();
  const [recentMessages, setRecentMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser?.uid) return;

    // Упрощенный запрос без orderBy для избежания составных индексов
    // Фильтрация и сортировка на клиенте
    const q = query(
      collection(db, 'messages'),
      where('isRead', '==', false)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const messages = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // Фильтруем на клиенте: только чужие сообщения
        if (data.senderId !== currentUser.uid) {
          messages.push({
            id: doc.id,
            ...data,
            timestamp: data.timestamp?.toDate() || new Date(),
            timestampMs: data.timestamp?.toDate()?.getTime() || 0,
            timeString: data.timestamp?.toDate()?.toLocaleString('ru-RU') || 'Только что'
          });
        }
      });

      // Сортируем на клиенте по времени (новые первыми)
      messages.sort((a, b) => b.timestampMs - a.timestampMs);

      setRecentMessages(messages.slice(0, 10)); // Показываем только последние 10
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser]);

  if (loading) {
    return (
      <div className="p-4 text-center">
        <div className="w-6 h-6 animate-spin border-2 border-blue-200 border-t-blue-600 rounded-full mx-auto"></div>
      </div>
    );
  }

  if (recentMessages.length === 0) {
    return (
      <div className="p-4 text-center text-gray-500">
        <div className="text-2xl mb-2">💬</div>
        <p className="text-sm">Нет новых сообщений</p>
      </div>
    );
  }

  return (
    <div className="max-w-sm">
      <div className="p-3 border-b border-gray-200">
        <h3 className="font-semibold text-gray-900">Новые сообщения</h3>
      </div>
      
      <div className="max-h-80 overflow-y-auto">
        {recentMessages.map((message) => (
          <div
            key={message.id}
            className="p-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0"
            onClick={() => {
              if (onMessageClick) {
                onMessageClick(message);
              }
              if (onClose) {
                onClose();
              }
            }}
          >
            <div className="flex items-start space-x-3">
              <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white text-sm font-semibold">
                {message.senderName?.charAt(0)?.toUpperCase() || '?'}
              </div>
              
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {message.senderName}
                </p>
                
                <p className="text-sm text-gray-600 truncate">
                  {message.type === 'text' && message.message}
                  {message.type === 'image' && '📷 Изображение'}
                  {message.type === 'file' && `📎 ${message.fileName}`}
                </p>
                
                <p className="text-xs text-gray-400 mt-1">
                  {message.timeString}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
      
      {recentMessages.length > 0 && (
        <div className="p-3 border-t border-gray-200 text-center">
          <button 
            onClick={onClose}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            Закрыть
          </button>
        </div>
      )}
    </div>
  );
};

export default ChatNotifications;
