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
import { collection, query, where, onSnapshot, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

const MessengerPage = () => {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [chats, setChats] = useState([]);
  const [selectedChat, setSelectedChat] = useState(null);
  const [orderDetails, setOrderDetails] = useState(null);
  const [loadingOrderDetails, setLoadingOrderDetails] = useState(false);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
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

    // Помечаем сообщения как прочитанные и обновляем список чатов
    // НЕ помечаем как прочитанные для админа в direct чатах (чтобы не мешать пользователю)
    const isAdminDirectChat = currentUser.role === 'admin' && 
                               (selectedChat.isDirect || selectedChat.orderId?.startsWith('direct_'));
    
    if (!isAdminDirectChat) {
      markMessagesAsRead(selectedChat.orderId, currentUser.uid).then(() => {
        // Даем время на обновление в Firestore, затем перезагружаем список чатов
        setTimeout(() => {
          loadChats();
        }, 500);
      });
    }
    
    return () => unsubscribe();
  }, [selectedChat, currentUser]);

  // Загружаем детали заказа когда выбран чат (не direct)
  useEffect(() => {
    if (!selectedChat || selectedChat.isDirect || selectedChat.orderId.startsWith('direct_')) {
      setOrderDetails(null);
      return;
    }
    
    loadOrderDetails(selectedChat.orderId);
  }, [selectedChat]);

  const loadChats = async () => {
    try {
      console.log('🔍 Загрузка чатов для пользователя:', currentUser.uid, currentUser.role);
      
      const chatMap = new Map();
      
      // 1. Загружаем заказы пользователя
      const ordersQuery = currentUser.role === 'admin' || currentUser.role === 'tester_customer' || currentUser.role === 'tester_manufacturer'
        ? query(collection(db, 'orders'))
        : query(
            collection(db, 'orders'),
            where('customerId', '==', currentUser.uid)
          );
      
      const ordersSnapshot = await getDocs(ordersQuery);
      const ordersMap = new Map();
      const orderIds = [];
      
      ordersSnapshot.forEach(doc => {
        const data = { id: doc.id, ...doc.data() };
        ordersMap.set(doc.id, data);
        
        // Собираем orderId для всех заказов где пользователь участник
        if (data.customerId === currentUser.uid || 
            data.selectedManufacturerId === currentUser.uid ||
            currentUser.role === 'admin' ||
            currentUser.role === 'tester_customer' ||
            currentUser.role === 'tester_manufacturer') {
          orderIds.push(doc.id);
        }
      });
      
      // 2. Для производителей - добавляем заказы где они выбраны
      if (currentUser.role === 'manufacturer' || currentUser.role === 'tester_manufacturer') {
        const manufacturerOrdersQuery = query(
          collection(db, 'orders'),
          where('selectedManufacturerId', '==', currentUser.uid)
        );
        const manufacturerSnapshot = await getDocs(manufacturerOrdersQuery);
        manufacturerSnapshot.forEach(doc => {
          const data = { id: doc.id, ...doc.data() };
          if (!ordersMap.has(doc.id)) {
            ordersMap.set(doc.id, data);
            orderIds.push(doc.id);
          }
        });
      }
      
      console.log('📦 Загружено заказов:', ordersMap.size, 'из них релевантных:', orderIds.length);
      
      // 3. Загружаем сообщения для всех релевантных orderIds
      for (const orderId of orderIds) {
        const messagesQuery = query(
          collection(db, 'messages'),
          where('orderId', '==', orderId)
        );
        const messagesSnapshot = await getDocs(messagesQuery);
        
        if (messagesSnapshot.size > 0) {
          const msgs = [];
          messagesSnapshot.forEach(doc => {
            msgs.push(doc.data());
          });
          chatMap.set(orderId, msgs);
        }
      }
      
      // 4. Загружаем direct чаты
      if (currentUser.role === 'admin') {
        // Админ видит все direct чаты
        const allDirectQuery = query(
          collection(db, 'messages'),
          where('orderId', '>=', 'direct_admin_'),
          where('orderId', '<', 'direct_admin_' + '\uf8ff')
        );
        const allDirectSnapshot = await getDocs(allDirectQuery);
        
        allDirectSnapshot.forEach(doc => {
          const msg = doc.data();
          const orderId = msg.orderId;
          
          if (!chatMap.has(orderId)) {
            chatMap.set(orderId, []);
          }
          chatMap.get(orderId).push(msg);
        });
      } else {
        // Обычные пользователи видят только свой чат с админом
        const directChatId = `direct_admin_${currentUser.uid}`;
        const directMessagesQuery = query(
          collection(db, 'messages'),
          where('orderId', '==', directChatId)
        );
        const directSnapshot = await getDocs(directMessagesQuery);
        
        if (directSnapshot.size > 0) {
          const msgs = [];
          directSnapshot.forEach(doc => {
            msgs.push(doc.data());
          });
          chatMap.set(directChatId, msgs);
        }
      }
      
      console.log('💬 Найдено уникальных чатов:', chatMap.size);
      
      // 5. Создаем список чатов
      const chatList = [];
      
      for (const [orderId, msgs] of chatMap.entries()) {
        const lastMsg = msgs.reduce((latest, msg) => {
          return (!latest || msg.timestamp?.toDate() > latest.timestamp?.toDate()) ? msg : latest;
        }, null);
        
        const unreadCount = msgs.filter(msg => 
          msg.senderId !== currentUser.uid && !msg.isRead && !msg.read
        ).length;
        
        if (orderId.startsWith('direct_admin_')) {
          // Direct чат
          chatList.push({
            id: orderId,
            orderId: orderId,
            title: currentUser.role === 'admin' ? '💬 Прямой чат' : '💬 Чат с администратором',
            otherPartyName: currentUser.role === 'admin' 
              ? (lastMsg?.senderName || 'Пользователь')
              : 'Администратор',
            lastMessage: lastMsg?.message || lastMsg?.text || 'Нет сообщений',
            lastMessageAt: lastMsg?.timestamp?.toDate() || new Date(),
            unreadCount: unreadCount,
            isDirect: true
          });
        } else {
          // Обычный чат по заказу
          const order = ordersMap.get(orderId);
          
          if (order) {
            const isCustomer = order.customerId === currentUser.uid;
            
            chatList.push({
              id: orderId,
              orderId: orderId,
              title: order.title,
              otherPartyName: isCustomer 
                ? (order.selectedManufacturerName || 'Производитель')
                : (order.customerName || 'Заказчик'),
              lastMessage: lastMsg?.message || lastMsg?.text || 'Нет сообщений',
              lastMessageAt: lastMsg?.timestamp?.toDate() || new Date(),
              unreadCount: unreadCount,
              status: order.status
            });
          }
        }
      }
      
      chatList.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
      
      console.log('✅ Итого чатов для отображения:', chatList.length);
      console.log('📋 Список чатов:', chatList.map(c => ({ title: c.title, unread: c.unreadCount })));
      setChats(chatList);
      setLoading(false);
    } catch (error) {
      console.error('❌ Ошибка загрузки чатов:', error);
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

  const loadOrderDetails = async (orderId) => {
    try {
      setLoadingOrderDetails(true);
      const orderDoc = await getDoc(doc(db, 'orders', orderId));
      
      if (orderDoc.exists()) {
        const orderData = orderDoc.data();
        setOrderDetails({
          id: orderDoc.id,
          ...orderData
        });
      } else {
        setOrderDetails(null);
      }
      setLoadingOrderDetails(false);
    } catch (error) {
      console.error('Ошибка загрузки деталей заказа:', error);
      setOrderDetails(null);
      setLoadingOrderDetails(false);
    }
  };

  const loadAllUsers = async () => {
    try {
      setLoadingUsers(true);
      const usersQuery = query(collection(db, 'users'));
      const usersSnapshot = await getDocs(usersQuery);
      
      const users = [];
      usersSnapshot.forEach(doc => {
        const userData = doc.data();
        // Исключаем текущего пользователя (админа)
        if (doc.id !== currentUser.uid) {
          users.push({
            id: doc.id,
            name: userData.manufacturerName || userData.name || userData.email,
            email: userData.email,
            role: userData.role
          });
        }
      });
      
      setAllUsers(users);
      setLoadingUsers(false);
    } catch (error) {
      console.error('Ошибка загрузки пользователей:', error);
      setLoadingUsers(false);
    }
  };

  const startChatWithUser = (user) => {
    const directChatId = `direct_admin_${user.id}`;
    
    // Создаем объект чата
    const newChat = {
      id: directChatId,
      orderId: directChatId,
      title: '💬 Прямой чат',
      otherPartyName: user.name,
      lastMessage: 'Начните беседу...',
      lastMessageAt: new Date(),
      unreadCount: 0,
      isDirect: true
    };
    
    setSelectedChat(newChat);
    setShowNewChatModal(false);
    
    // Если чата нет в списке, добавляем его
    if (!chats.find(c => c.id === directChatId)) {
      setChats([newChat, ...chats]);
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
          <div className="flex items-center gap-2">
            {currentUser?.role === 'admin' && (
              <button 
                onClick={() => {
                  setShowNewChatModal(true);
                  loadAllUsers();
                }}
                className="hover:bg-blue-700 px-3 py-2 rounded-lg text-sm font-medium"
                title="Новый чат"
              >
                ➕ Новый чат
              </button>
            )}
            <button className="hover:bg-blue-700 p-2 rounded-lg">🔍</button>
          </div>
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

      <div className="flex-1 flex hidden md:flex">
        <div className="flex-1 flex flex-col">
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
                const isAdminChat = selectedChat?.isDirect || selectedChat?.orderId?.startsWith('direct_');
                const isAdminMessage = msg.senderRole === 'admin' || msg.senderId === currentUser.uid && currentUser.role === 'admin';
                
                // В админ-чатах: синий для админа, серый для пользователя
                // В обычных чатах: синий для своих, белый для чужих
                const messageColor = isAdminChat
                  ? (isAdminMessage ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-900')
                  : (isOwn ? 'bg-blue-600 text-white' : 'bg-white');
                
                return (
                  <div key={msg.id} className={`mb-4 flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-xs lg:max-w-md ${messageColor} rounded-lg px-4 py-2 shadow`}>
                      {!isOwn && (
                        <p className={`text-xs font-semibold mb-1 ${isAdminMessage ? 'text-blue-100' : 'text-blue-600'}`}>{msg.senderName}</p>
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
        
        {/* Панель с деталями заказа */}
        {selectedChat && !selectedChat.isDirect && !selectedChat.orderId?.startsWith('direct_') && (
          <OrderDetailsPanel order={orderDetails} loading={loadingOrderDetails} />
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
              const isAdminChat = selectedChat?.isDirect || selectedChat?.orderId?.startsWith('direct_');
              const isAdminMessage = msg.senderRole === 'admin' || msg.senderId === currentUser.uid && currentUser.role === 'admin';
              
              // В админ-чатах: синий для админа, серый для пользователя
              // В обычных чатах: синий для своих, белый для чужих
              const messageColor = isAdminChat
                ? (isAdminMessage ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-900')
                : (isOwn ? 'bg-blue-600 text-white' : 'bg-white');
              
              return (
                <div key={msg.id} className={`mb-4 flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-xs ${messageColor} rounded-lg px-4 py-2 shadow`}>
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

      {/* Модальное окно выбора пользователя (только для админа) */}
      {showNewChatModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[80vh] flex flex-col">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-900">Новый чат</h2>
              <button
                onClick={() => setShowNewChatModal(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl"
              >
                ×
              </button>
            </div>
            
            {loadingUsers ? (
              <div className="flex-1 flex items-center justify-center p-8">
                <div className="text-center">
                  <div className="w-12 h-12 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
                  <p className="text-gray-600">Загрузка пользователей...</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4">
                {allUsers.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-gray-500">Нет пользователей</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {allUsers.map(user => (
                      <button
                        key={user.id}
                        onClick={() => startChatWithUser(user)}
                        className="w-full p-3 rounded-lg hover:bg-gray-50 border border-gray-200 text-left transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-semibold flex-shrink-0">
                            {user.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-gray-900 truncate">{user.name}</p>
                            <p className="text-sm text-gray-500 truncate">{user.email}</p>
                            <p className="text-xs text-gray-400">
                              {user.role === 'customer' && '👤 Заказчик'}
                              {user.role === 'manufacturer' && '🏭 Производитель'}
                              {user.role === 'tester_customer' && '🧪 Тестер - Заказчик'}
                              {user.role === 'tester_manufacturer' && '🧪 Тестер - Производитель'}
                            </p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Компонент панели с деталями заказа
const OrderDetailsPanel = ({ order, loading }) => {
  if (loading) {
    return (
      <div className="w-80 border-l border-gray-200 bg-gray-50 p-4 overflow-y-auto hidden lg:block">
        <div className="text-center py-8">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600 text-sm">Загрузка...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return null;
  }

  const formatDeadline = (timestamp) => {
    if (!timestamp) return 'Не указан';
    if (timestamp.toDate) {
      return timestamp.toDate().toLocaleDateString('ru-RU');
    }
    return 'Не указан';
  };

  return (
    <div className="w-80 border-l border-gray-200 bg-gray-50 overflow-y-auto hidden lg:block">
      <div className="sticky top-0 bg-white border-b border-gray-200 p-4">
        <h3 className="font-semibold text-gray-900">Детали заказа</h3>
      </div>
      
      <div className="p-4 space-y-4">
        {/* Фотографии заказа */}
        {order.images && order.images.length > 0 && (
          <div className="bg-white rounded-lg p-3 shadow-sm">
            <h4 className="text-sm font-semibold text-gray-700 mb-3">📸 Фотографии ({order.images.length})</h4>
            <div className="grid grid-cols-2 gap-2">
              {order.images.map((img, index) => (
                <img
                  key={index}
                  src={img}
                  alt={`Фото ${index + 1}`}
                  className="w-full h-24 object-cover rounded border border-gray-200 hover:scale-105 transition-transform cursor-pointer"
                  onClick={() => window.open(img, '_blank')}
                />
              ))}
            </div>
          </div>
        )}

        {/* Основная информация */}
        <div className="bg-white rounded-lg p-3 shadow-sm space-y-3">
          <div>
            <p className="text-xs text-gray-500 mb-1">Название</p>
            <p className="font-semibold text-gray-900">{order.title}</p>
          </div>

          {order.description && (
            <div>
              <p className="text-xs text-gray-500 mb-1">Описание</p>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{order.description}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-gray-500 mb-1">💰 Бюджет</p>
              <p className="font-semibold text-gray-900">{order.budget?.toLocaleString()} сом</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">📦 Количество</p>
              <p className="font-semibold text-gray-900">{order.quantity || 'Н/Д'}</p>
            </div>
          </div>

          <div>
            <p className="text-xs text-gray-500 mb-1">📅 Срок</p>
            <p className="font-semibold text-gray-900">{formatDeadline(order.deadline)}</p>
          </div>

          {order.category && (
            <div>
              <p className="text-xs text-gray-500 mb-1">🏷️ Категория</p>
              <p className="text-sm text-gray-700">{order.category}</p>
            </div>
          )}

          <div>
            <p className="text-xs text-gray-500 mb-1">📊 Статус</p>
            <span className={`inline-block px-2 py-1 text-xs font-medium rounded ${
              order.status === 'completed' ? 'bg-green-100 text-green-800' :
              order.status === 'in_progress' ? 'bg-blue-100 text-blue-800' :
              order.status === 'open' ? 'bg-yellow-100 text-yellow-800' :
              'bg-gray-100 text-gray-800'
            }`}>
              {order.status === 'completed' ? 'Завершен' :
               order.status === 'in_progress' ? 'В работе' :
               order.status === 'open' ? 'Открыт' :
               order.status}
            </span>
          </div>
        </div>

        {/* Принятый отклик (если есть) */}
        {order.selectedResponse && (
          <div className="bg-blue-50 rounded-lg p-3 shadow-sm space-y-2">
            <h4 className="text-sm font-semibold text-blue-900 mb-2">✅ Принятый отклик</h4>
            <div>
              <p className="text-xs text-blue-700 mb-1">Цена</p>
              <p className="font-semibold text-blue-900">{order.selectedResponse.proposedPrice?.toLocaleString()} сом</p>
            </div>
            <div>
              <p className="text-xs text-blue-700 mb-1">Срок</p>
              <p className="font-semibold text-blue-900">{formatDeadline(order.selectedResponse.proposedDeadline)}</p>
            </div>
            {(order.selectedResponse.message || order.selectedResponse.comments) && (
              <div>
                <p className="text-xs text-blue-700 mb-1">Сообщение</p>
                <p className="text-sm text-blue-800">{order.selectedResponse.message || order.selectedResponse.comments}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MessengerPage;
