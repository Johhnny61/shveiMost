import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { 
  sendMessage, 
  sendImage, 
  sendFile, 
  subscribeToMessages, 
  markMessagesAsRead,
  formatFileSize,
  getFileIcon
} from '../services/chatService';
import { collection, query, where, onSnapshot, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

const MessengerPage = () => {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [chats, setChats] = useState([]);
  const [selectedChat, setSelectedChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (!currentUser) return;
    loadChats();
  }, [currentUser]);

  useEffect(() => {
    if (!selectedChat) return;
    
    const unsubscribe = subscribeToMessages(selectedChat.orderId, (newMessages) => {
      setMessages(newMessages);
      scrollToBottom();
    });

    markMessagesAsRead(selectedChat.orderId, currentUser.uid);
    return () => unsubscribe();
  }, [selectedChat, currentUser]);

  const loadChats = async () => {
    try {
      const chatList = [];

      // Загружаем чаты по заказам (для заказчиков)
      if (currentUser.role === 'customer' || currentUser.role === 'tester_customer') {
        const ordersQuery = query(
          collection(db, 'orders'),
          where('customerId', '==', currentUser.uid)
        );
        const ordersSnapshot = await getDocs(ordersQuery);
        
        ordersSnapshot.forEach(doc => {
          const data = doc.data();
          if (data.status === 'in_progress' || data.status === 'completed') {
            chatList.push({
              id: doc.id,
              orderId: doc.id,
              title: data.title,
              otherPartyName: data.selectedManufacturerName || 'Производитель',
              lastMessage: data.lastMessage?.text || 'Нет сообщений',
              lastMessageAt: data.lastMessageAt?.toDate() || new Date(),
              unreadCount: data.unreadCount || 0
            });
          }
        });
      }

      // Загружаем чаты по заказам (для производителей)
      if (currentUser.role === 'manufacturer' || currentUser.role === 'tester_manufacturer') {
        const manufacturerQuery = query(
          collection(db, 'orders'),
          where('selectedManufacturerId', '==', currentUser.uid)
        );
        const manufacturerSnapshot = await getDocs(manufacturerQuery);
        
        manufacturerSnapshot.forEach(doc => {
          const data = doc.data();
          if (data.status === 'in_progress' || data.status === 'completed') {
            chatList.push({
              id: doc.id,
              orderId: doc.id,
              title: data.title,
              otherPartyName: data.customerName || 'Заказчик',
              lastMessage: data.lastMessage?.text || 'Нет сообщений',
              lastMessageAt: data.lastMessageAt?.toDate() || new Date(),
              unreadCount: data.unreadCount || 0
            });
          }
        });
      }

      // Загружаем direct чаты (для всех ролей)
      const directChatId = currentUser.role === 'admin' 
        ? null // Админ видит все direct чаты
        : `direct_admin_${currentUser.uid}`; // Обычные пользователи видят только свой чат с админом

      if (directChatId) {
        // Для обычных пользователей - загружаем их чат с админом
        const messagesQuery = query(
          collection(db, 'messages'),
          where('orderId', '==', directChatId)
        );
        const messagesSnapshot = await getDocs(messagesQuery);
        
        if (messagesSnapshot.size > 0) {
          // Находим последнее сообщение
          let lastMsg = null;
          messagesSnapshot.forEach(doc => {
            const msg = doc.data();
            if (!lastMsg || msg.timestamp?.toDate() > lastMsg.timestamp?.toDate()) {
              lastMsg = msg;
            }
          });

          chatList.push({
            id: directChatId,
            orderId: directChatId,
            title: '💬 Чат с администратором',
            otherPartyName: 'Администратор',
            lastMessage: lastMsg?.text || 'Нет сообщений',
            lastMessageAt: lastMsg?.timestamp?.toDate() || new Date(),
            unreadCount: 0, // TODO: реализовать подсчет непрочитанных для direct чатов
            isDirect: true
          });
        }
      } else if (currentUser.role === 'admin') {
        // Для админа - загружаем все direct чаты
        const allDirectQuery = query(
          collection(db, 'messages'),
          where('orderId', '>=', 'direct_admin_'),
          where('orderId', '<', 'direct_admin_' + '\uf8ff')
        );
        const allDirectSnapshot = await getDocs(allDirectQuery);
        
        // Группируем сообщения по orderId
        const directChatsMap = new Map();
        allDirectSnapshot.forEach(doc => {
          const msg = doc.data();
          const orderId = msg.orderId;
          
          if (!directChatsMap.has(orderId)) {
            directChatsMap.set(orderId, []);
          }
          directChatsMap.get(orderId).push(msg);
        });

        // Создаем чаты для каждого orderId
        for (const [orderId, msgs] of directChatsMap.entries()) {
          const userId = orderId.replace('direct_admin_', '');
          
          // Находим последнее сообщение
          const lastMsg = msgs.reduce((latest, msg) => {
            return (!latest || msg.timestamp?.toDate() > latest.timestamp?.toDate()) ? msg : latest;
          }, null);

          chatList.push({
            id: orderId,
            orderId: orderId,
            title: `💬 Прямой чат`,
            otherPartyName: lastMsg?.senderName || 'Пользователь',
            lastMessage: lastMsg?.text || 'Нет сообщений',
            lastMessageAt: lastMsg?.timestamp?.toDate() || new Date(),
            unreadCount: 0,
            isDirect: true,
            userId: userId
          });
        }
      }

      chatList.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
      setChats(chatList);
      setLoading(false);
    } catch (error) {
      console.error('Ошибка загрузки чатов:', error);
      setLoading(false);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || sending || !selectedChat) return;

    const messageText = newMessage.trim();
    setNewMessage('');
    setSending(true);

    try {
      await sendMessage(
        selectedChat.orderId,
        currentUser.uid,
        currentUser.name || currentUser.displayName || currentUser.email,
        messageText,
        currentUser.role
      );
    } catch (error) {
      console.error('Ошибка отправки сообщения:', error);
      alert('Не удалось отправить сообщение');
      setNewMessage(messageText);
    } finally {
      setSending(false);
    }
  };

  const formatTime = (date) => {
    if (!date) return '';
    const now = new Date();
    const diff = now - date;
    
    if (diff < 86400000) {
      return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } else if (diff < 604800000) {
      const days = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
      return days[date.getDay()];
    } else {
      return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    }
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка сообщений...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-white">
      <div className="w-full md:w-96 border-r border-gray-200 flex flex-col">
        <div className="bg-blue-600 text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate(-1)} className="hover:bg-blue-700 p-2 rounded-lg">
              ←
            </button>
            <h1 className="text-xl font-semibold">Сообщения</h1>
          </div>
          <button className="hover:bg-blue-700 p-2 rounded-lg">🔍</button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {chats.length === 0 ? (
            <div className="text-center py-12 px-4">
              <div className="text-6xl mb-4">💬</div>
              <p className="text-gray-600">Нет активных чатов</p>
            </div>
          ) : (
            chats.map(chat => (
              <div
                key={chat.id}
                onClick={() => setSelectedChat(chat)}
                className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 ${
                  selectedChat?.id === chat.id ? 'bg-blue-50' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-semibold flex-shrink-0">
                    {chat.otherPartyName.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="font-semibold text-gray-900 truncate">{chat.otherPartyName}</h3>
                      <span className="text-xs text-gray-500 flex-shrink-0">
                        {formatTime(chat.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-gray-600 truncate">{chat.lastMessage}</p>
                      {chat.unreadCount > 0 && (
                        <span className="bg-blue-600 text-white text-xs rounded-full px-2 py-0.5 ml-2">
                          {chat.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col hidden md:flex">
        {selectedChat ? (
          <>
            <div className="bg-white border-b border-gray-200 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-semibold">
                  {selectedChat.otherPartyName.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h2 className="font-semibold text-gray-900">{selectedChat.otherPartyName}</h2>
                  <p className="text-sm text-gray-500">{selectedChat.title}</p>
                </div>
              </div>
              <div className="relative">
                <button 
                  onClick={() => setShowMenu(!showMenu)}
                  className="p-2 hover:bg-gray-100 rounded-lg text-gray-600"
                >
                  ⋮
                </button>
                {showMenu && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-10">
                    <button 
                      onClick={() => {
                        alert('Функция жалобы будет добавлена позже');
                        setShowMenu(false);
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-gray-50 text-gray-700"
                    >
                      🚨 Пожаловаться
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              {messages.map((msg) => {
                const isOwn = msg.senderId === currentUser.uid;
                return (
                  <div key={msg.id} className={`mb-4 flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-xs lg:max-w-md ${isOwn ? 'bg-blue-600 text-white' : 'bg-white'} rounded-lg px-4 py-2 shadow`}>
                      {!isOwn && (
                        <p className="text-xs font-semibold mb-1 text-blue-600">{msg.senderName}</p>
                      )}
                      {msg.type === 'text' && <p className="break-words">{msg.message}</p>}
                      {msg.type === 'image' && (
                        <div>
                          <img src={msg.imageUrl} alt="Изображение" className="rounded mb-2 max-w-full" />
                          {msg.message && <p className="break-words">{msg.message}</p>}
                        </div>
                      )}
                      {msg.type === 'file' && (
                        <div className="flex items-center gap-2">
                          <span className="text-2xl">{getFileIcon(msg.fileName)}</span>
                          <div>
                            <p className="font-medium">{msg.fileName}</p>
                            <p className="text-xs opacity-70">{formatFileSize(msg.fileSize)}</p>
                          </div>
                        </div>
                      )}
                      <p className={`text-xs mt-1 ${isOwn ? 'text-blue-100' : 'text-gray-500'}`}>
                        {msg.timeString}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="bg-white border-t border-gray-200 p-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Написать сообщение..."
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:border-blue-500"
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim() || sending}
                  className="w-10 h-10 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  ➤
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center bg-gray-50">
            <div className="text-center">
              <div className="text-6xl mb-4">💬</div>
              <p className="text-gray-600 text-lg">Выберите чат для начала общения</p>
            </div>
          </div>
        )}
      </div>

      {selectedChat && (
        <div className="md:hidden fixed inset-0 bg-white z-50 flex flex-col">
          <div className="bg-white border-b border-gray-200 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={() => setSelectedChat(null)} className="p-2 hover:bg-gray-100 rounded-lg">
                ←
              </button>
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-semibold">
                {selectedChat.otherPartyName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="font-semibold text-gray-900">{selectedChat.otherPartyName}</h2>
                <p className="text-sm text-gray-500">{selectedChat.title}</p>
              </div>
            </div>
            <div className="relative">
              <button 
                onClick={() => setShowMenu(!showMenu)}
                className="p-2 hover:bg-gray-100 rounded-lg text-gray-600"
              >
                ⋮
              </button>
              {showMenu && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-10">
                  <button 
                    onClick={() => {
                      alert('Функция жалобы будет добавлена позже');
                      setShowMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left hover:bg-gray-50 text-gray-700"
                  >
                    🚨 Пожаловаться
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
            {messages.map((msg) => {
              const isOwn = msg.senderId === currentUser.uid;
              return (
                <div key={msg.id} className={`mb-4 flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-xs ${isOwn ? 'bg-blue-600 text-white' : 'bg-white'} rounded-lg px-4 py-2 shadow`}>
                    {!isOwn && (
                      <p className="text-xs font-semibold mb-1 text-blue-600">{msg.senderName}</p>
                    )}
                    {msg.type === 'text' && <p className="break-words">{msg.message}</p>}
                    {msg.type === 'image' && (
                      <div>
                        <img src={msg.imageUrl} alt="Изображение" className="rounded mb-2 max-w-full" />
                        {msg.message && <p className="break-words">{msg.message}</p>}
                      </div>
                    )}
                    {msg.type === 'file' && (
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{getFileIcon(msg.fileName)}</span>
                        <div>
                          <p className="font-medium">{msg.fileName}</p>
                          <p className="text-xs opacity-70">{formatFileSize(msg.fileSize)}</p>
                        </div>
                      </div>
                    )}
                    <p className={`text-xs mt-1 ${isOwn ? 'text-blue-100' : 'text-gray-500'}`}>
                      {msg.timeString}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSendMessage} className="bg-white border-t border-gray-200 p-4">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Написать сообщение..."
                className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:border-blue-500"
                disabled={sending}
              />
              <button
                type="submit"
                disabled={!newMessage.trim() || sending}
                className="w-10 h-10 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                ➤
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default MessengerPage;
