import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  sendMessage, 
  sendImage, 
  sendFile, 
  subscribeToMessages, 
  markMessagesAsRead,
  getMessages,
  getChats,
  formatFileSize,
  getFileIcon
} from '../services/chatService';
import { getAllUsers } from '../services/userService';
import { uploadImage, uploadChatFile } from '../services/uploadService';
import { getOrderById, getCategoryText } from '../services/orderService';

const MessengerPage = () => {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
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
  const [uploadingFile, setUploadingFile] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (!currentUser) return;
    loadChats();
  }, [currentUser]);

  useEffect(() => {
    if (!selectedChat) {
      setMessages([]);
      return;
    }
    
    // Загружаем сообщения при открытии чата
    const loadChatMessages = async () => {
      try {
        const messagesList = await getMessages(selectedChat.orderId, { limit: 100 });
        setMessages(Array.isArray(messagesList) ? messagesList : []);
      scrollToBottom();
      } catch (error) {
        console.error('❌ Ошибка загрузки сообщений:', error);
        setMessages([]);
      }
    };

    loadChatMessages();
    
    // Подписываемся на новые сообщения через WebSocket
    const unsubscribe = subscribeToMessages(selectedChat.orderId, (newMessage) => {
      console.log('📨 Получено новое сообщение в компоненте:', newMessage);
      // Если пришло одно сообщение, добавляем его к существующим
      if (newMessage && typeof newMessage === 'object' && !Array.isArray(newMessage)) {
        setMessages(prev => {
          // Проверяем, нет ли уже такого сообщения
          const messageId = newMessage.id;
          const exists = prev.some(msg => (msg.id || msg.message_id) === messageId);
          if (exists) {
            console.log('⚠️ Сообщение уже существует, пропускаем');
            return prev;
          }
          console.log('✅ Добавляем новое сообщение в список');
          return [...prev, newMessage];
        });
        scrollToBottom();
      } else if (Array.isArray(newMessage)) {
        // Если пришел массив сообщений, заменяем весь список
        console.log('📋 Получен массив сообщений, заменяем список');
        setMessages(newMessage);
        scrollToBottom();
      }
    });

    // Помечаем сообщения как прочитанные и обновляем список чатов
    // НЕ помечаем как прочитанные для админа в direct чатах (чтобы не мешать пользователю)
    const isAdminDirectChat = currentUser.role === 'admin' && 
                               (selectedChat.isDirect || selectedChat.orderId?.startsWith('direct_'));
    
    if (!isAdminDirectChat) {
      markMessagesAsRead(selectedChat.orderId, currentUser.id).then(() => {
        // Даем время на обновление, затем перезагружаем список чатов
        setTimeout(() => {
          loadChats();
        }, 500);
      });
    }
    
    return () => unsubscribe();
  }, [selectedChat, currentUser]);

  // Загружаем детали заказа когда выбран чат (не direct)
  useEffect(() => {
    if (!selectedChat || selectedChat.isDirect || !selectedChat.orderId || selectedChat.orderId.startsWith('direct_')) {
      setOrderDetails(null);
      return;
    }
    
    // Используем только orderId для предотвращения бесконечного цикла
    const orderId = selectedChat.orderId;
    if (orderId) {
      loadOrderDetails(orderId);
    }
  }, [selectedChat?.orderId]);

  const loadChats = async () => {
    try {
      
      const chatList = await getChats();
      
      // Преобразуем данные чатов в формат, ожидаемый компонентом
      const formattedChats = chatList.map(chat => ({
        id: chat.id || chat.orderId,
        orderId: chat.orderId || chat.id,
        isDirect: chat.isDirect || chat.is_direct || false,
        chatPartnerName: chat.chatPartnerName || chat.chat_partner_name || 'Неизвестный',
        lastMessage: chat.lastMessage || chat.last_message || '',
        lastMessageAt: chat.lastMessageAt || chat.last_message_at,
        lastSenderId: chat.lastSenderId || chat.last_sender_id,
        lastSenderName: chat.lastSenderName || chat.last_sender_name,
        lastSenderRole: chat.lastSenderRole || chat.last_sender_role,
        lastMessageType: chat.lastMessageType || chat.last_message_type || 'text',
        unreadCount: chat.unreadCount || chat.unread_count || 0
      }));
      
      console.log('✅ Итого чатов для отображения:', formattedChats.length);
      setChats(formattedChats);
      setLoading(false);
      
      // После загрузки чатов проверяем location.state
      if (location.state?.orderId) {
        const orderId = location.state.orderId;
        const manufacturerId = location.state.manufacturerId;
        const manufacturerName = location.state.manufacturerName;
        
        // Ищем чат для этого заказа
        let chat = formattedChats.find(c => c.orderId === orderId);
        
        if (chat) {
          // Если чат найден, используем его, но обновляем имя производителя если нужно
          if (manufacturerName && (chat.chatPartnerName === 'Неизвестный' || !chat.chatPartnerName)) {
            chat.chatPartnerName = manufacturerName;
          }
          setSelectedChat({ ...chat });
        } else if (manufacturerId) {
          // Если чат не найден, но есть manufacturerId, создаем временный чат
          // Загружаем детали заказа, чтобы получить актуальную информацию
          try {
            const orderData = await getOrderById(orderId);
            // Пробуем получить имя производителя из разных источников
            let finalManufacturerName = manufacturerName;
            
            if (!finalManufacturerName) {
              finalManufacturerName = orderData.selectedManufacturerName || 
                                     orderData.selected_manufacturer_name;
            }
            
            // Если не нашли в заказе, ищем в откликах
            if (!finalManufacturerName && orderData.responses && orderData.responses.length > 0) {
              const response = orderData.responses.find(r => 
                (r.manufacturer_id || r.manufacturerId) === manufacturerId
              );
              if (response) {
                finalManufacturerName = response.manufacturer_name || response.manufacturerName;
              }
            }
            
            setSelectedChat({
              id: orderId,
              orderId: orderId,
              isDirect: false,
              chatPartnerName: finalManufacturerName || 'Производитель',
              manufacturerId: manufacturerId
            });
          } catch (error) {
            console.error('Ошибка загрузки заказа для чата:', error);
            // Используем данные из location.state как fallback
            setSelectedChat({
              id: orderId,
              orderId: orderId,
              isDirect: false,
              chatPartnerName: manufacturerName || 'Производитель',
              manufacturerId: manufacturerId
            });
          }
        } else {
          // Если только orderId, пытаемся найти чат
          const foundChat = formattedChats.find(c => c.orderId === orderId);
          if (foundChat) {
            setSelectedChat(foundChat);
          }
        }
      }
    } catch (error) {
      console.error('❌ Ошибка загрузки чатов:', error);
      setChats([]);
      setLoading(false);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  /**
   * Получает часовой пояс пользователя из браузера
   * Использует Intl.DateTimeFormat().resolvedOptions().timeZone
   * @returns {string} Часовой пояс (например, 'Europe/Moscow', 'Asia/Bishkek')
   */
  const getUserTimezone = () => {
    try {
      // Получаем часовой пояс из браузера через Intl API
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return timeZone || 'UTC';
    } catch (error) {
      console.warn('Не удалось определить часовой пояс:', error);
      return 'UTC';
    }
  };

  /**
   * Получает дату в указанном часовом поясе в формате YYYY-MM-DD
   * @param {Date} date - Дата для форматирования
   * @param {string} timeZone - Часовой пояс
   * @returns {string} Дата в формате YYYY-MM-DD
   */
  const getDateInTimezone = (date, timeZone) => {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return formatter.format(date);
  };

  /**
   * Форматирует timestamp в локальное время пользователя с учетом часового пояса
   * Использует Intl.DateTimeFormat().resolvedOptions().timeZone для получения часового пояса
   * @param {string|Date} timestamp - Временная метка (UTC из базы данных)
   * @returns {string} Отформатированное время в локальном формате пользователя
   */
  const formatMessageTime = (timestamp) => {
    if (!timestamp) return '';
    try {
      const date = new Date(timestamp);
      if (isNaN(date.getTime())) {
        console.warn('Неверный timestamp:', timestamp);
        return '';
      }

      // Получаем часовой пояс пользователя через Intl API
      const timezone = getUserTimezone();
      
      // Получаем текущую дату в часовом поясе пользователя
      const now = new Date();
      const todayStr = getDateInTimezone(now, timezone);
      const messageDateStr = getDateInTimezone(date, timezone);
      
      // Если сообщение отправлено сегодня - показываем только время
      if (messageDateStr === todayStr) {
        return date.toLocaleTimeString('ru-RU', {
          timeZone: timezone,
          hour: '2-digit',
          minute: '2-digit'
          });
      }
      
      // Если сообщение отправлено вчера
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = getDateInTimezone(yesterday, timezone);
      
      if (messageDateStr === yesterdayStr) {
        return `Вчера, ${date.toLocaleTimeString('ru-RU', {
          timeZone: timezone,
          hour: '2-digit',
          minute: '2-digit'
        })}`;
      }
      
      // Если сообщение старше - показываем дату и время
      const messageYear = parseInt(messageDateStr.split('-')[0]);
      const todayYear = parseInt(todayStr.split('-')[0]);
      
      return date.toLocaleString('ru-RU', {
        timeZone: timezone,
        day: '2-digit',
        month: '2-digit',
        year: messageYear !== todayYear ? 'numeric' : undefined,
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (error) {
      console.error('Ошибка форматирования времени:', error);
      return '';
    }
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
        messageText
      );
      // Обновляем список чатов после отправки сообщения
      setTimeout(() => {
        loadChats();
      }, 500);
    } catch (error) {
      console.error('Ошибка отправки сообщения:', error);
      alert('Не удалось отправить сообщение: ' + error.message);
      setNewMessage(messageText);
    } finally {
      setSending(false);
    }
  };

  /**
   * Обработчик выбора изображения
   */
  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        alert('Выберите файл изображения');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        alert('Размер файла не должен превышать 10MB');
        return;
      }
      setSelectedImage(file);
      setSelectedFile(null);
    }
  };

  /**
   * Обработчик выбора файла
   */
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        alert('Размер файла не должен превышать 10MB');
        return;
      }
      setSelectedFile(file);
      setSelectedImage(null);
    }
  };

  /**
   * Отправка изображения
   */
  const handleSendImage = async () => {
    if (!selectedImage || !selectedChat || uploadingFile) return;

    setUploadingFile(true);
    try {
      // Загружаем изображение
      const uploadResult = await uploadImage(selectedImage);
      const imageUrl = uploadResult.url || uploadResult.data?.url;
      const imageFileName = selectedImage.name;
      const imageSize = selectedImage.size;

      if (!imageUrl) {
        throw new Error('Не удалось получить URL загруженного изображения');
      }

      // Отправляем изображение в чат
      await sendImage(
        selectedChat.orderId,
        imageUrl,
        imageFileName,
        imageSize,
        newMessage.trim() || ''
      );

      setSelectedImage(null);
      setNewMessage('');
      
      // Обновляем список чатов после отправки
      setTimeout(() => {
        loadChats();
      }, 500);
    } catch (error) {
      console.error('Ошибка отправки изображения:', error);
      alert('Не удалось отправить изображение: ' + error.message);
    } finally {
      setUploadingFile(false);
    }
  };

  /**
   * Отправка файла
   */
  const handleSendFile = async () => {
    if (!selectedFile || !selectedChat || uploadingFile) return;

    setUploadingFile(true);
    try {
      // Загружаем файл
      const uploadResult = await uploadChatFile(selectedFile);
      // API возвращает данные в формате { success: true, data: {...}, message: "..." }
      const responseData = uploadResult.data || uploadResult;
      const fileUrl = responseData.url || responseData.data?.url;
      const fileName = selectedFile.name;
      const fileSize = selectedFile.size;
      const fileType = selectedFile.type;

      if (!fileUrl) {
        throw new Error('Не удалось получить URL загруженного файла');
      }

      // Отправляем файл в чат
      await sendFile(
        selectedChat.orderId,
        fileUrl,
        fileName,
        fileSize,
        fileType
      );

      setSelectedFile(null);
      setNewMessage('');
      
      // Обновляем список чатов после отправки
      setTimeout(() => {
        loadChats();
      }, 500);
    } catch (error) {
      console.error('Ошибка отправки файла:', error);
      alert('Не удалось отправить файл: ' + error.message);
    } finally {
      setUploadingFile(false);
    }
  };

  /**
   * Отмена выбора файла/изображения
   */
  const handleCancelAttachment = () => {
    setSelectedImage(null);
    setSelectedFile(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  /**
   * Загружает детали заказа по ID через API
   */
  const loadOrderDetails = async (orderId) => {
    try {
      setLoadingOrderDetails(true);
      const orderData = await getOrderById(orderId);
      
      if (orderData) {
        setOrderDetails(orderData);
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
      // Загружаем всех пользователей через API
      const users = await getAllUsers('all');
      // Фильтруем текущего пользователя
      const filteredUsers = users.filter(user => user.id !== currentUser?.id);
      setAllUsers(filteredUsers);
      setLoadingUsers(false);
    } catch (error) {
      console.error('❌ Ошибка загрузки пользователей:', error);
      setAllUsers([]);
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

  /**
   * Форматирует время для списка чатов с учетом часового пояса пользователя
   * Использует Intl.DateTimeFormat().resolvedOptions().timeZone
   * @param {string|Date} dateString - Временная метка
   * @returns {string} Отформатированное время
   */
  const formatTime = (dateString) => {
    if (!dateString) return '';
    try {
      const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
      if (isNaN(date.getTime())) {
        console.warn('Неверная дата:', dateString);
        return '';
      }

      // Получаем часовой пояс пользователя через Intl API
      const timezone = getUserTimezone();
      
      // Получаем текущую дату в часовом поясе пользователя
    const now = new Date();
      const todayStr = getDateInTimezone(now, timezone);
      const messageDateStr = getDateInTimezone(date, timezone);
    
      // Если сегодня - показываем только время
      if (messageDateStr === todayStr) {
        return date.toLocaleTimeString('ru-RU', { 
          timeZone: timezone,
          hour: '2-digit', 
          minute: '2-digit' 
        });
      }
      
      // Если вчера
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = getDateInTimezone(yesterday, timezone);
      
      if (messageDateStr === yesterdayStr) {
        return 'Вчера';
      }
      
      // Если на этой неделе - показываем день недели
      const messageDate = new Date(messageDateStr + 'T00:00:00');
      const todayDate = new Date(todayStr + 'T00:00:00');
      const diffDays = Math.floor((todayDate - messageDate) / (1000 * 60 * 60 * 24));
      
      if (diffDays < 7 && diffDays > 1) {
        // Получаем день недели в часовом поясе пользователя
        const dayOfWeek = date.toLocaleDateString('ru-RU', {
          timeZone: timezone,
          weekday: 'short'
        });
        return dayOfWeek;
      }
      
      // Если старше - показываем дату
      return date.toLocaleDateString('ru-RU', { 
        timeZone: timezone,
        day: 'numeric', 
        month: 'short' 
      });
    } catch (error) {
      console.error('Ошибка форматирования времени:', error);
      return '';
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
                    {(() => {
                      const name = (chat.chatPartnerName || chat.otherPartyName || '').trim();
                      return name ? name.charAt(0).toUpperCase() : '?';
                    })()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="font-semibold text-gray-900 truncate">
                        {(chat.chatPartnerName || chat.otherPartyName || 'Неизвестный').trim()}
                      </h3>
                      <span className="text-xs text-gray-500 flex-shrink-0">
                        {chat.lastMessageAt ? formatTime(new Date(chat.lastMessageAt)) : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-gray-600 truncate">
                        {chat.lastMessageType === 'image' ? '📷 Изображение' : 
                         chat.lastMessageType === 'file' ? '📎 Файл' : 
                         (chat.lastMessage || 'Нет сообщений')}
                      </p>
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
                  {(() => {
                    const name = (selectedChat.chatPartnerName || selectedChat.otherPartyName || '').trim();
                    return name ? name.charAt(0).toUpperCase() : '?';
                  })()}
                </div>
                <div>
                  <h2 className="font-semibold text-gray-900">
                    {(selectedChat.chatPartnerName || selectedChat.otherPartyName || 'Неизвестный').trim()}
                  </h2>
                  <p className="text-sm text-gray-500">{selectedChat.title || ''}</p>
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
              {Array.isArray(messages) && messages.map((msg) => {
                const isOwn = (msg.senderId || msg.sender_id) === currentUser.id;
                const isAdminMessage = (msg.senderRole || msg.sender_role) === 'admin';
                const isCurrentUserAdmin = currentUser.role === 'admin';
                
                // Определяем цвет и позицию сообщения
                let messageColor = '';
                let textColor = '';
                let timeColor = '';
                let showSenderName = false;
                let senderNameText = '';
                
                if (isCurrentUserAdmin) {
                  // Для админа:
                  if (isOwn) {
                    // Сообщения админа: оранжевый, справа
                    messageColor = 'bg-orange-500';
                    textColor = 'text-white';
                    timeColor = 'text-orange-100';
                  } else {
                    // Сообщения пользователей: голубой или серый, слева
                    // Чередуем цвета для разных пользователей
                    const senderId = msg.senderId || msg.sender_id;
                    const colorIndex = parseInt(senderId?.slice(-1) || '0', 16) % 2;
                    if (colorIndex === 0) {
                      messageColor = 'bg-blue-500';
                      textColor = 'text-white';
                      timeColor = 'text-blue-100';
                    } else {
                      messageColor = 'bg-gray-300';
                      textColor = 'text-gray-900';
                      timeColor = 'text-gray-600';
                    }
                    showSenderName = true;
                    senderNameText = msg.senderName || msg.sender_name || 'Пользователь';
                  }
                } else {
                  // Для обычных пользователей:
                  if (isAdminMessage) {
                    // Сообщения администратора: оранжевый, слева, с подписью
                    messageColor = 'bg-orange-500';
                    textColor = 'text-white';
                    timeColor = 'text-orange-100';
                    showSenderName = true;
                    senderNameText = 'Администратор';
                  } else if (isOwn) {
                    // Свои сообщения: голубой, справа
                    messageColor = 'bg-blue-600';
                    textColor = 'text-white';
                    timeColor = 'text-blue-100';
                  } else {
                    // Сообщения других пользователей: серый, слева
                    messageColor = 'bg-gray-300';
                    textColor = 'text-gray-900';
                    timeColor = 'text-gray-600';
                    showSenderName = true;
                    senderNameText = msg.senderName || msg.sender_name || 'Пользователь';
                  }
                }
                
                return (
                  <div key={msg.id} className={`mb-4 flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-xs lg:max-w-md ${messageColor} ${textColor} rounded-lg px-4 py-2 shadow`}>
                      {showSenderName && (
                        <p className={`text-xs font-semibold mb-1 ${timeColor}`}>
                          {senderNameText}
                        </p>
                      )}
                      {(msg.messageType === 'text' || msg.type === 'text') && msg.message && (
                        <p className="break-words">{msg.message}</p>
                      )}
                      {(msg.messageType === 'image' || msg.type === 'image') && (
                        <div>
                          <a
                            href={msg.imageUrl || msg.image_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block"
                          >
                            <img 
                              src={msg.imageUrl || msg.image_url} 
                              alt="Изображение" 
                              className="rounded mb-2 max-w-full cursor-pointer hover:opacity-90 transition-opacity" 
                            />
                          </a>
                          {msg.message && <p className="break-words">{msg.message}</p>}
                        </div>
                      )}
                      {(msg.messageType === 'file' || msg.type === 'file') && (
                        <a
                          href={msg.fileUrl || msg.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
                        >
                          <span className="text-2xl">{getFileIcon(msg.fileName || msg.file_name)}</span>
                          <div>
                            <p className="font-medium underline">{msg.fileName || msg.file_name}</p>
                            <p className={`text-xs ${timeColor} opacity-70`}>{formatFileSize(msg.fileSize || msg.file_size)}</p>
                          </div>
                        </a>
                      )}
                      <p className={`text-xs mt-1 ${timeColor}`}>
                        {formatMessageTime(msg.timestamp || msg.timeString)}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="bg-white border-t border-gray-200 p-4">
              {/* Превью выбранного изображения */}
              {selectedImage && (
                <div className="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Изображение:</span>
                    <button
                      type="button"
                      onClick={handleCancelAttachment}
                      className="text-red-500 hover:text-red-700 text-sm"
                    >
                      ✕ Отмена
                    </button>
                  </div>
                  <img 
                    src={URL.createObjectURL(selectedImage)} 
                    alt="Превью" 
                    className="max-w-xs max-h-48 rounded mb-2"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder="Добавить подпись к изображению..."
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500 text-sm"
                      disabled={uploadingFile}
                    />
                    <button
                      type="button"
                      onClick={handleSendImage}
                      disabled={uploadingFile}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {uploadingFile ? '⏳' : '📤 Отправить'}
                    </button>
                  </div>
                </div>
              )}

              {/* Превью выбранного файла */}
              {selectedFile && (
                <div className="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Файл:</span>
                    <button
                      type="button"
                      onClick={handleCancelAttachment}
                      className="text-red-500 hover:text-red-700 text-sm"
                    >
                      ✕ Отмена
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{getFileIcon(selectedFile.name)}</span>
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{selectedFile.name}</p>
                      <p className="text-xs text-gray-500">{formatFileSize(selectedFile.size)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSendFile}
                      disabled={uploadingFile}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {uploadingFile ? '⏳' : '📤 Отправить'}
                    </button>
                  </div>
                </div>
              )}

              {/* Форма отправки текстового сообщения */}
              {!selectedImage && !selectedFile && (
                <div className="flex items-center gap-2">
                  {/* Скрытые input для выбора файлов */}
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
                  
                  {/* Кнопки выбора файлов */}
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={sending || uploadingFile}
                    className="w-10 h-10 bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                    title="Отправить изображение"
                  >
                    📷
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sending || uploadingFile}
                    className="w-10 h-10 bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                    title="Отправить файл"
                  >
                    📎
                  </button>
                  
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Написать сообщение..."
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:border-blue-500"
                    disabled={sending || uploadingFile}
                  />
                  <button
                    type="submit"
                    disabled={!newMessage.trim() || sending || uploadingFile}
                    className="w-10 h-10 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  >
                    ➤
                  </button>
                </div>
              )}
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
                {(() => {
                  const name = (selectedChat.chatPartnerName || selectedChat.otherPartyName || '').trim();
                  return name ? name.charAt(0).toUpperCase() : '?';
                })()}
              </div>
              <div>
                <h2 className="font-semibold text-gray-900">
                  {(selectedChat.chatPartnerName || selectedChat.otherPartyName || 'Неизвестный').trim()}
                </h2>
                <p className="text-sm text-gray-500">{selectedChat.title || ''}</p>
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
            {Array.isArray(messages) && messages.map((msg) => {
              const isOwn = (msg.senderId || msg.sender_id) === currentUser.id;
              const isAdminMessage = (msg.senderRole || msg.sender_role) === 'admin';
              const isCurrentUserAdmin = currentUser.role === 'admin';
              
              // Определяем цвет и позицию сообщения
              let messageColor = '';
              let textColor = '';
              let timeColor = '';
              let showSenderName = false;
              let senderNameText = '';
              
              if (isCurrentUserAdmin) {
                // Для админа:
                if (isOwn) {
                  // Сообщения админа: оранжевый, справа
                  messageColor = 'bg-orange-500';
                  textColor = 'text-white';
                  timeColor = 'text-orange-100';
                } else {
                  // Сообщения пользователей: голубой или серый, слева
                  // Чередуем цвета для разных пользователей
                  const senderId = msg.senderId || msg.sender_id;
                  const colorIndex = parseInt(senderId?.slice(-1) || '0', 16) % 2;
                  if (colorIndex === 0) {
                    messageColor = 'bg-blue-500';
                    textColor = 'text-white';
                    timeColor = 'text-blue-100';
                  } else {
                    messageColor = 'bg-gray-300';
                    textColor = 'text-gray-900';
                    timeColor = 'text-gray-600';
                  }
                  showSenderName = true;
                  senderNameText = msg.senderName || msg.sender_name || 'Пользователь';
                }
              } else {
                // Для обычных пользователей:
                if (isAdminMessage) {
                  // Сообщения администратора: оранжевый, слева, с подписью
                  messageColor = 'bg-orange-500';
                  textColor = 'text-white';
                  timeColor = 'text-orange-100';
                  showSenderName = true;
                  senderNameText = 'Администратор';
                } else if (isOwn) {
                  // Свои сообщения: голубой, справа
                  messageColor = 'bg-blue-600';
                  textColor = 'text-white';
                  timeColor = 'text-blue-100';
                } else {
                  // Сообщения других пользователей: серый, слева
                  messageColor = 'bg-gray-300';
                  textColor = 'text-gray-900';
                  timeColor = 'text-gray-600';
                  showSenderName = true;
                  senderNameText = msg.senderName || msg.sender_name || 'Пользователь';
                }
              }
              
              return (
                <div key={msg.id} className={`mb-4 flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-xs ${messageColor} ${textColor} rounded-lg px-4 py-2 shadow`}>
                    {showSenderName && (
                      <p className={`text-xs font-semibold mb-1 ${timeColor}`}>
                        {senderNameText}
                      </p>
                    )}
                    {(msg.messageType === 'text' || msg.type === 'text') && msg.message && (
                      <p className="break-words">{msg.message}</p>
                    )}
                    {(msg.messageType === 'image' || msg.type === 'image') && (
                      <div>
                        <a
                          href={msg.imageUrl || msg.image_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <img 
                            src={msg.imageUrl || msg.image_url} 
                            alt="Изображение" 
                            className="rounded mb-2 max-w-full cursor-pointer hover:opacity-90 transition-opacity" 
                          />
                        </a>
                        {msg.message && <p className="break-words">{msg.message}</p>}
                      </div>
                    )}
                    {(msg.messageType === 'file' || msg.type === 'file') && (
                      <a
                        href={msg.fileUrl || msg.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 hover:opacity-80 transition-opacity"
                      >
                        <span className="text-2xl">{getFileIcon(msg.fileName || msg.file_name)}</span>
                        <div>
                          <p className="font-medium underline">{msg.fileName || msg.file_name}</p>
                          <p className={`text-xs ${timeColor} opacity-70`}>{formatFileSize(msg.fileSize || msg.file_size)}</p>
                        </div>
                      </a>
                    )}
                    <p className={`text-xs mt-1 ${timeColor}`}>
                      {formatMessageTime(msg.timestamp || msg.timeString)}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSendMessage} className="bg-white border-t border-gray-200 p-4">
            {/* Превью выбранного изображения */}
            {selectedImage && (
              <div className="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">Изображение:</span>
                  <button
                    type="button"
                    onClick={handleCancelAttachment}
                    className="text-red-500 hover:text-red-700 text-sm"
                  >
                    ✕ Отмена
                  </button>
                </div>
                <img 
                  src={URL.createObjectURL(selectedImage)} 
                  alt="Превью" 
                  className="max-w-xs max-h-48 rounded mb-2"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Добавить подпись к изображению..."
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500 text-sm"
                    disabled={uploadingFile}
                  />
                  <button
                    type="button"
                    onClick={handleSendImage}
                    disabled={uploadingFile}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {uploadingFile ? '⏳' : '📤 Отправить'}
                  </button>
                </div>
              </div>
            )}

            {/* Превью выбранного файла */}
            {selectedFile && (
              <div className="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">Файл:</span>
                  <button
                    type="button"
                    onClick={handleCancelAttachment}
                    className="text-red-500 hover:text-red-700 text-sm"
                  >
                    ✕ Отмена
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{getFileIcon(selectedFile.name)}</span>
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{selectedFile.name}</p>
                    <p className="text-xs text-gray-500">{formatFileSize(selectedFile.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendFile}
                    disabled={uploadingFile}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {uploadingFile ? '⏳' : '📤 Отправить'}
                  </button>
                </div>
              </div>
            )}

            {/* Форма отправки текстового сообщения */}
            {!selectedImage && !selectedFile && (
              <div className="flex items-center gap-2">
                {/* Скрытые input для выбора файлов */}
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
                
                {/* Кнопки выбора файлов */}
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={sending || uploadingFile}
                  className="w-10 h-10 bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  title="Отправить изображение"
                >
                  📷
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending || uploadingFile}
                  className="w-10 h-10 bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  title="Отправить файл"
                >
                  📎
                </button>
                
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Написать сообщение..."
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:border-blue-500"
                  disabled={sending || uploadingFile}
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim() || sending || uploadingFile}
                  className="w-10 h-10 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  ➤
                </button>
              </div>
            )}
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
                            {(() => {
                              const name = (user.name || '').trim();
                              return name ? name.charAt(0).toUpperCase() : '?';
                            })()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-gray-900 truncate">{(user.name || 'Неизвестный').trim()}</p>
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
        {(order.imageUrls || order.images) && (order.imageUrls || order.images).length > 0 && (
          <div className="bg-white rounded-lg p-3 shadow-sm">
            <h4 className="text-sm font-semibold text-gray-700 mb-3">📸 Фотографии ({(order.imageUrls || order.images || []).length})</h4>
            <div className="grid grid-cols-2 gap-2">
              {(order.imageUrls || order.images || []).map((img, index) => {
                // Формируем полный URL, если это относительный путь
                let imageUrl = img;
                if (img && typeof img === 'string' && !img.startsWith('http') && !img.startsWith('data:')) {
                  // Убираем /api из URL для статических файлов
                  const apiBaseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';
                  const baseUrlForStatic = apiBaseUrl.endsWith('/api') ? apiBaseUrl.slice(0, -4) : apiBaseUrl;
                  imageUrl = img.startsWith('/') ? `${baseUrlForStatic}${img}` : `${baseUrlForStatic}${img}`;
                }
                return (
                  <img
                    key={index}
                    src={imageUrl}
                    alt={`Фото ${index + 1}`}
                    className="w-full h-24 object-cover rounded border border-gray-200 hover:scale-105 transition-transform cursor-pointer"
                    onClick={() => window.open(imageUrl, '_blank')}
                    onError={(e) => {
                      console.error('Ошибка загрузки изображения:', img, 'URL:', imageUrl);
                      e.target.style.display = 'none';
                    }}
                  />
                );
              })}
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
              <p className="text-sm text-gray-700">{getCategoryText(order.category)}</p>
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
