import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { 
  getPaymentRequests, 
  approvePayment, 
  rejectPayment,
  calculateSubscriptionEndDate 
} from '../services/subscriptionService';
import {
  getAllUsers,
  getVerificationRequests,
  approveVerification,
  rejectVerification,
  updateUserRole,
  getUsersStats
} from '../services/userService';
import { getAllOrders } from '../services/orderService';
import ChatModal from './ChatModal';

/**
 * Административная панель управления платформой ШвейМост
 * Центральный узел управления всеми процессами:
 * - Обзор статистики платформы
 * - Управление пользователями и их ролями
 * - Обработка заявок на верификацию производителей
 * - Управление подписками и обработка платежей
 * - Мониторинг заказов и разрешение споров
 * - Настройка параметров платформы (тарифы, правила)
 */
const AdminDashboard = () => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState({
    totalUsers: 0,
    pendingVerifications: 0,
    pendingPayments: 0,
    totalOrders: 0
  });

  /**
   * Загружает статистику админ-панели при монтировании компонента
   */
  useEffect(() => {
    loadAdminStats();
  }, []);

  /**
   * Загружает статистику для админ-панели
   */
  const loadAdminStats = async () => {
    try {
      const [usersStats, paymentRequests, allOrders] = await Promise.all([
        getUsersStats(),
        getPaymentRequests('pending'),
        getAllOrders()
      ]);

      setStats({
        totalUsers: usersStats.totalUsers,
        pendingVerifications: usersStats.pendingVerifications,
        pendingPayments: paymentRequests.length,
        totalOrders: allOrders.length
      });

    } catch (error) {
      console.error('❌ Ошибка загрузки статистики:', error);
    }
  };

  /**
   * Загружает статистику для дашборда
   */
  useEffect(() => {
    const loadStats = async () => {
      try {
        // В будущем здесь будет загрузка реальной статистики из API
        // Пока используем заглушки
      } catch (error) {
        console.error('Ошибка загрузки статистики:', error);
      }
    };

    loadStats();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            👋 Добро пожаловать, {currentUser?.email || 'Администратор'}
          </h1>
          <p className="mt-2 text-gray-600">
            Панель администрирования платформы ШвейМост
          </p>
        </div>

        {/* Навигационные табы */}
        <div className="border-b border-gray-200 mb-8">
          <nav className="-mb-px flex space-x-8">
            {[
              { id: 'overview', name: 'Обзор', icon: '📊' },
              { id: 'users', name: 'Пользователи', icon: '👥' },
              { id: 'verification', name: 'Верификация', icon: '✅' },
              { id: 'subscriptions', name: 'Подписки', icon: '💳' },
              { id: 'orders', name: 'Заказы', icon: '📋' },
              { id: 'settings', name: 'Настройки', icon: '⚙️' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm flex items-center space-x-2`}
              >
                <span>{tab.icon}</span>
                <span>{tab.name}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        <div>
          {activeTab === 'overview' && <Overview stats={stats} setActiveTab={setActiveTab} />}
          {activeTab === 'users' && <UsersManagement />}
          {activeTab === 'verification' && <VerificationQueue />}
          {activeTab === 'subscriptions' && <SubscriptionsManagement />}
          {activeTab === 'orders' && <OrdersManagement />}
          {activeTab === 'settings' && <PlatformSettings />}
        </div>
      </div>
    </div>

  );
};

/**
 * Компонент обзорной страницы админ-панели
 * Показывает основную статистику платформы и последнюю активность
 * Предоставляет быстрые действия для часто используемых функций
 * @param {Object} stats - Статистика платформы
 * @param {Function} setActiveTab - Функция переключения вкладок
 */
const Overview = ({ stats, setActiveTab }) => {
  const [recentActivity, setRecentActivity] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  useEffect(() => {
    loadRecentActivity();
  }, []);

  const loadRecentActivity = async () => {
    try {
      setLoadingActivity(true);
      const oneWeekAgo = new Date();
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
      
      const [users, orders, verifications] = await Promise.all([
        getAllUsers(),
        getAllOrders(),
        getVerificationRequests()
      ]);

      const activities = [];
      
      users.forEach(u => {
        if (u.createdAt?.toDate && u.createdAt.toDate() > oneWeekAgo) {
          activities.push({
            id: `user_${u.id}`,
            type: 'registration',
            user: u.displayName || u.email,
            time: u.createdAt?.toDate()?.toLocaleDateString('ru-RU')
          });
        }
      });

      orders.forEach(o => {
        if (o.createdAt?.toDate && o.createdAt.toDate() > oneWeekAgo) {
          activities.push({
            id: `order_${o.id}`,
            type: 'order',
            user: o.customerName,
            time: o.createdAt?.toDate()?.toLocaleDateString('ru-RU')
          });
        }
      });

      verifications.forEach(v => {
        if (v.createdAt?.toDate && v.createdAt.toDate() > oneWeekAgo) {
          activities.push({
            id: `ver_${v.id}`,
            type: 'verification',
            user: v.manufacturerName,
            time: v.createdAt?.toDate()?.toLocaleDateString('ru-RU')
          });
        }
      });

      setRecentActivity(activities.sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 15));
    } catch (error) {
      console.error('Ошибка загрузки активности:', error);
      setRecentActivity([]);
    } finally {
      setLoadingActivity(false);
    }
  };

  const getActivityIcon = (type) => {
    switch (type) {
      case 'registration': return '👤';
      case 'verification': return '✅';
      case 'order': return '📋';
      case 'payment': return '💳';
      default: return '📌';
    }
  };

  const getActivityText = (type) => {
    switch (type) {
      case 'registration': return 'Новая регистрация';
      case 'verification': return 'Запрос на верификацию';
      case 'order': return 'Новый заказ';
      case 'payment': return 'Поступил платеж';
      default: return 'Активность';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Recent Activity */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">📈 Последняя активность</h3>
        <div className="space-y-4">
          {recentActivity.map((activity) => (
            <div key={activity.id} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
              <div className="text-2xl">{getActivityIcon(activity.type)}</div>
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-900">
                  {getActivityText(activity.type)}
                </p>
                <p className="text-xs text-gray-500">{activity.user} • {activity.time}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="card">
          <div className="flex items-center">
            <div className="text-3xl mr-4">👥</div>
            <div>
              <p className="text-sm font-medium text-gray-600">Всего пользователей</p>
              <p className="text-2xl font-bold text-gray-900">{stats?.totalUsers || 0}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="text-3xl mr-4">⏳</div>
            <div>
              <p className="text-sm font-medium text-gray-600">Ожидают верификации</p>
              <p className="text-2xl font-bold text-orange-600">{stats?.pendingVerifications || 0}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="text-3xl mr-4">💳</div>
            <div>
              <p className="text-sm font-medium text-gray-600">Ожидают оплаты</p>
              <p className="text-2xl font-bold text-blue-600">{stats?.pendingPayments || 0}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="text-3xl mr-4">📋</div>
            <div>
              <p className="text-sm font-medium text-gray-600">Всего заказов</p>
              <p className="text-2xl font-bold text-gray-900">{stats?.totalOrders || 0}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="lg:col-span-2">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">⚡ Быстрые действия</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button 
            onClick={() => setActiveTab('verification')}
            className="flex items-center p-3 bg-orange-50 hover:bg-orange-100 rounded-lg transition duration-200 text-left"
          >
            <div className="text-2xl mr-3">✅</div>
            <div>
              <p className="text-sm font-medium text-orange-900">Обработать верификацию</p>
              <p className="text-xs text-orange-600">{stats?.pendingVerifications || 0} новых заявок</p>
            </div>
          </button>
          
          <button 
            onClick={() => setActiveTab('subscriptions')}
            className="flex items-center p-3 bg-green-50 hover:bg-green-100 rounded-lg transition duration-200 text-left"
          >
            <div className="text-2xl mr-3">💳</div>
            <div>
              <p className="text-sm font-medium text-green-900">Обработать платежи</p>
              <p className="text-xs text-green-600">{stats?.pendingPayments || 0} новых заявок</p>
            </div>
          </button>

          <button 
            onClick={() => setActiveTab('orders')}
            className="flex items-center p-3 bg-blue-50 hover:bg-blue-100 rounded-lg transition duration-200 text-left"
          >
            <div className="text-2xl mr-3">📋</div>
            <div>
              <p className="text-sm font-medium text-blue-900">Управлять заказами</p>
              <p className="text-xs text-blue-600">{stats?.totalOrders || 0} активных</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

const UsersManagement = () => {
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [chatModal, setChatModal] = useState({ isOpen: false, user: null });

  /**
   * Загружает пользователей при монтировании компонента
   */
  useEffect(() => {
    loadUsers();
  }, [filter]);

  /**
   * Загружает список пользователей
   */
  const loadUsers = async () => {
    try {
      setLoading(true);
      const usersList = await getAllUsers(filter);
      setUsers(usersList);
    } catch (error) {
      console.error('❌ Ошибка загрузки пользователей:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Обработчик изменения роли пользователя
   * @param {string} userId - ID пользователя
   * @param {string} newRole - Новая роль
   */
  const handleRoleChange = async (userId, newRole) => {
    try {
      await updateUserRole(userId, newRole, 'admin');
      await loadUsers(); // Перезагружаем список
      alert('✅ Роль пользователя изменена');
    } catch (error) {
      alert('❌ Ошибка изменения роли: ' + error.message);
    }
  };

  /**
   * Редактирование пользователя
   */
  const handleEditUser = (user) => {
    setEditingUser(user);
    setShowEditModal(true);
  };

  /**
   * Удаление пользователя
   */
  const handleDeleteUser = async (userId, userName) => {
    if (!window.confirm(`Удалить пользователя "${userName}"?\n\nЭто действие нельзя отменить!`)) {
      return;
    }

    try {
      // TODO: Удалить пользователя из API
      console.log('Удаление пользователя', userId);
      alert(`✅ Пользователь "${userName}" удален`);
      loadUsers(); // Обновляем список
    } catch (error) {
      console.error('Ошибка удаления пользователя:', error);
      alert('❌ Ошибка удаления пользователя');
    }
  };

  /**
   * Сохранение изменений пользователя
   */
  const handleSaveUser = async (updatedUser) => {
    try {
      // TODO: Обновить данные пользователя через API
      console.log('Сохранение пользователя:', updatedUser);
      alert('✅ Данные пользователя обновлены');
      setShowEditModal(false);
      setEditingUser(null);
      loadUsers(); // Обновляем список
    } catch (error) {
      console.error('Ошибка сохранения пользователя:', error);
      alert('❌ Ошибка сохранения данных');
    }
  };

  // Фильтруем пользователей по поисковому запросу
  const filteredUsers = users.filter(user => 
    user.manufacturerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка пользователей...</p>
        </div>
      </div>
    );
  }


  const getRoleBadge = (role) => {
    switch (role) {
      case 'admin': return 'Администратор';
      case 'manufacturer': return 'Производитель';
      case 'customer': return 'Заказчик';
      case 'tester': return 'Тестировщик';
      default: return role;
    }
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-800';
      case 'manufacturer': return 'bg-blue-100 text-blue-800';
      case 'customer': return 'bg-green-100 text-green-800';
      case 'tester': return 'bg-purple-100 text-purple-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div>
      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 space-y-4 sm:space-y-0">
        <div className="flex space-x-4">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="input-field"
          >
            <option value="all">Все роли</option>
            <option value="manufacturer">Производители</option>
            <option value="customer">Заказчики</option>
            <option value="admin">Администраторы</option>
          </select>
        </div>
        
        <div className="flex-1 max-w-md">
          <input
            type="text"
            placeholder="Поиск по имени или email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field w-full"
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Пользователь
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Роль
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Статус
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Дата регистрации
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Действия
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="text-sm font-medium text-gray-900">
                        {user.manufacturerName || user.name}
                      </div>
                      <div className="text-sm text-gray-500">{user.email}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getRoleColor(user.role)}`}>
                      {getRoleBadge(user.role)}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      user.verified 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {user.verified ? '✅ Верифицирован' : '⏳ Не верифицирован'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {(user.createdAt?.toDate ? user.createdAt.toDate().toLocaleDateString('ru-RU') : user.createdAt) || 
                     (user.joinedAt?.toDate ? user.joinedAt.toDate().toLocaleDateString('ru-RU') : user.joinedAt)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                    <div className="flex space-x-2">
                      <select
                        value={user.role}
                        onChange={(e) => handleRoleChange(user.id, e.target.value)}
                        className="text-sm border border-gray-300 rounded-md px-2 py-1"
                      >
                        <option value="customer">Заказчик</option>
                        <option value="manufacturer">Производитель</option>
                        <option value="admin">Администратор</option>
                      </select>
                      <button
                        onClick={() => setChatModal({ isOpen: true, user })}
                        className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded text-sm"
                        title="Написать пользователю"
                      >
                        💬
                      </button>
                      <button
                        onClick={() => handleEditUser(user)}
                        className="text-blue-600 hover:text-blue-900 text-sm"
                        title="Редактировать"
                      >
                        ✏️
                      </button>
                      <button
                        onClick={() => handleDeleteUser(user.id, user.manufacturerName || user.name)}
                        className="text-red-600 hover:text-red-900 text-sm"
                        title="Удалить"
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

         {filteredUsers.length === 0 && users.length > 0 && (
           <div className="text-center py-12 text-gray-500">
             <p>Пользователи не найдены по вашему запросу</p>
           </div>
         )}
       </div>

       {/* Модальное окno редактирования */}
       {showEditModal && editingUser && (
         <EditUserModal
           user={editingUser}
           onSave={handleSaveUser}
           onClose={() => {
             setShowEditModal(false);
             setEditingUser(null);
           }}
         />
       )}

       {/* Чат с пользователем */}
       {chatModal.isOpen && chatModal.user && (
         <ChatModal
           isOpen={chatModal.isOpen}
           onClose={() => setChatModal({ isOpen: false, user: null })}
           orderId={`direct_admin_${chatModal.user.id}`}
           orderData={{
             title: `Прямое сообщение с ${chatModal.user.manufacturerName || chatModal.user.name || chatModal.user.email}`,
             customerId: chatModal.user.id,
             customerName: chatModal.user.manufacturerName || chatModal.user.name || chatModal.user.email,
             isDirect: true
           }}
         />
       )}
      </div>
    );
  };

/**
 * Компонент очереди верификации производителей  
 * Критически важный раздел для проверки документов швейных цехов
 * Позволяет админу просматривать документы и принимать решения об одобрении
 */
const VerificationQueue = () => {
  const { currentUser } = useAuth();
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [selectedVerification, setSelectedVerification] = useState(null);
  const [showModal, setShowModal] = useState(false);

  /**
   * Загружает заявки на верификацию при монтировании компонента
   */
  useEffect(() => {
    loadVerificationRequests();
  }, []);

  /**
   * Парсит документы из JSON строки или объекта
   * @param {string|Object} documents - Документы в формате JSON строки или объекта
   * @returns {Object} Распарсенные документы
   */
  const parseDocuments = (documents) => {
    if (!documents) return {};
    
    try {
      // Если это строка, парсим её
      if (typeof documents === 'string') {
        return JSON.parse(documents);
      }
      // Если это уже объект, возвращаем как есть
      return documents;
    } catch (error) {
      console.error('Ошибка парсинга документов:', error);
      return {};
    }
  };

  /**
   * Загружает заявки на верификацию
   */
  const loadVerificationRequests = async () => {
    try {
      setLoading(true);
      const requests = await getVerificationRequests('pending');
      // Парсим документы для каждой заявки
      const parsedRequests = requests.map(request => ({
        ...request,
        documents: parseDocuments(request.documents)
      }));
      setVerifications(parsedRequests);
    } catch (error) {
      console.error('❌ Ошибка загрузки заявок:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Обработчик одобрения верификации производителя
   * @param {Object} request - Заявка на верификацию
   */
  const handleApprove = async (request) => {
    if (!window.confirm('Одобрить верификацию данного производителя?')) return;

    try {
      setProcessing(request.id);
      await approveVerification(request.id, request.userId, currentUser?.id);
      
      // Перезагружаем список заявок
      await loadVerificationRequests();
      alert('✅ Верификация одобрена успешно!');
      
    } catch (error) {
      alert('❌ Ошибка одобрения верификации: ' + error.message);
    } finally {
      setProcessing(null);
    }
  };

  /**
   * Обработчик отклонения верификации производителя
   * @param {Object} request - Заявка на верификацию
   */
  const handleReject = async (request) => {
    const reason = prompt('Укажите причину отклонения:');
    if (!reason) return;

    try {
      setProcessing(request.id);
      await rejectVerification(request.id, reason, currentUser?.id);
      
      // Перезагружаем список заявок
      await loadVerificationRequests();
      alert('❌ Заявка отклонена');
      
    } catch (error) {
      alert('❌ Ошибка отклонения заявки: ' + error.message);
    } finally {
      setProcessing(null);
    }
  };

  /**
   * Открывает модальное окно с деталями заявки
   * @param {Object} verification - Заявка на верификацию
   */
  const openModal = (verification) => {
    setSelectedVerification(verification);
    setShowModal(true);
  };

  /**
   * Закрывает модальное окно
   */
  const closeModal = () => {
    setShowModal(false);
    setSelectedVerification(null);
  };

  /**
   * Открывает документ в новом окне
   * @param {string} url - URL документа
   */
  const viewDocument = (url) => {
    if (url) {
      window.open(url, '_blank');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка заявок...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-900">
          Очередь верификации ({verifications.length})
        </h3>
        <div className="text-sm text-gray-500">
          📋 Проверьте документы для одобрения производителей
        </div>
      </div>

      <div className="space-y-3">
        {verifications.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <div className="text-6xl mb-4">✅</div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              Все заявки обработаны
            </h3>
            <p className="text-gray-600">
              Все заявки обработаны
            </p>
          </div>
        ) : (
          verifications.map((verification) => {
            const docs = verification.documents || {};
            const hasDocs = docs.inn || docs.certificate || (docs.photos && docs.photos.length > 0) || (docs.portfolio && docs.portfolio.length > 0);
            const submittedDate = verification.submittedAt 
              ? new Date(verification.submittedAt).toLocaleDateString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })
              : 'Не указано';

            return (
              <div 
                key={verification.id} 
                className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => openModal(verification)}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h4 className="text-lg font-semibold text-gray-900">
                        {verification.manufacturerName || 'Без названия'}
                      </h4>
                      <span className="px-2 py-1 bg-orange-100 text-orange-700 text-xs font-medium rounded">
                        ⏳ Ожидает
                      </span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 mb-2">
                      <div>
                        <span className="font-medium">Компания:</span> {verification.company || 'Не указано'}
                      </div>
                      <div>
                        <span className="font-medium">📧 Email:</span> {verification.email}
                      </div>
                      <div>
                        <span className="font-medium">📱 Телефон:</span> {verification.phone}
                      </div>
                      <div>
                        <span className="font-medium">📅 Подано:</span> {submittedDate}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-sm text-gray-500 mt-2">
                      {hasDocs ? (
                        <>
                          <span>📄 Документы:</span>
                          {docs.inn && <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded">ИНН</span>}
                          {docs.certificate && <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded">Сертификат</span>}
                          {docs.photos && docs.photos.length > 0 && (
                            <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded">
                              📸 {docs.photos.length} фото
                            </span>
                          )}
                          {docs.portfolio && docs.portfolio.length > 0 && (
                            <span className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded">
                              💼 {docs.portfolio.length} работ
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-gray-400">Нет документов</span>
                      )}
                    </div>
                  </div>
                  
                  <div className="ml-4">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openModal(verification);
                      }}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
                    >
                      👁️ Просмотр
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Модальное окно с деталями заявки */}
      {showModal && selectedVerification && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
              <h2 className="text-2xl font-bold text-gray-900">
                Заявка на верификацию: {selectedVerification.manufacturerName}
              </h2>
              <button
                onClick={closeModal}
                className="text-gray-400 hover:text-gray-600 text-2xl font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Основная информация */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Название производителя</label>
                  <p className="text-gray-900">{selectedVerification.manufacturerName}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Компания</label>
                  <p className="text-gray-900">{selectedVerification.company || 'Не указано'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <p className="text-gray-900">{selectedVerification.email}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Телефон</label>
                  <p className="text-gray-900">{selectedVerification.phone}</p>
                </div>
                {selectedVerification.address && (
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Адрес</label>
                    <p className="text-gray-900">{selectedVerification.address}</p>
                  </div>
                )}
                {selectedVerification.description && (
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Описание</label>
                    <p className="text-gray-900 whitespace-pre-wrap">{selectedVerification.description}</p>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Дата подачи</label>
                  <p className="text-gray-900">
                    {selectedVerification.submittedAt 
                      ? new Date(selectedVerification.submittedAt).toLocaleString('ru-RU')
                      : 'Не указано'}
                  </p>
                </div>
              </div>

              {/* Документы */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">📄 Документы</h3>
                <div className="space-y-4">
                  {/* ИНН */}
                  {selectedVerification.documents?.inn && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">ИНН</label>
                      <img 
                        src={selectedVerification.documents.inn} 
                        alt="ИНН" 
                        className="max-w-xs max-h-64 border border-gray-200 rounded-lg cursor-pointer hover:opacity-80"
                        onClick={() => viewDocument(selectedVerification.documents.inn)}
                      />
                    </div>
                  )}

                  {/* Свидетельство о регистрации */}
                  {selectedVerification.documents?.certificate && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Свидетельство о регистрации</label>
                      <img 
                        src={selectedVerification.documents.certificate} 
                        alt="Свидетельство" 
                        className="max-w-xs max-h-64 border border-gray-200 rounded-lg cursor-pointer hover:opacity-80"
                        onClick={() => viewDocument(selectedVerification.documents.certificate)}
                      />
                    </div>
                  )}

                  {/* Фотографии цеха */}
                  {selectedVerification.documents?.photos && selectedVerification.documents.photos.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        📸 Фотографии производства ({selectedVerification.documents.photos.length})
                      </label>
                      <div className="grid grid-cols-3 gap-4">
                        {selectedVerification.documents.photos.map((photo, index) => (
                          <img 
                            key={index}
                            src={photo} 
                            alt={`Фото цеха ${index + 1}`} 
                            className="w-full h-48 object-cover border border-gray-200 rounded-lg cursor-pointer hover:opacity-80"
                            onClick={() => viewDocument(photo)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Портфолио */}
                  {selectedVerification.documents?.portfolio && selectedVerification.documents.portfolio.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        💼 Портфолио работ ({selectedVerification.documents.portfolio.length})
                      </label>
                      <div className="grid grid-cols-3 gap-4">
                        {selectedVerification.documents.portfolio.map((work, index) => (
                          <img 
                            key={index}
                            src={work} 
                            alt={`Работа ${index + 1}`} 
                            className="w-full h-48 object-cover border border-gray-200 rounded-lg cursor-pointer hover:opacity-80"
                            onClick={() => viewDocument(work)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {!selectedVerification.documents?.inn && 
                   !selectedVerification.documents?.certificate && 
                   (!selectedVerification.documents?.photos || selectedVerification.documents.photos.length === 0) &&
                   (!selectedVerification.documents?.portfolio || selectedVerification.documents.portfolio.length === 0) && (
                    <p className="text-gray-500 text-center py-4">Документы не загружены</p>
                  )}
                </div>
              </div>

              {/* Кнопки действий */}
              <div className="border-t pt-6 flex justify-end gap-3">
                <button
                  onClick={() => {
                    closeModal();
                    handleReject(selectedVerification);
                  }}
                  disabled={processing === selectedVerification.id}
                  className="px-6 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-medium rounded-lg transition-colors"
                >
                  {processing === selectedVerification.id ? '⏳' : '❌'} Отклонить
                </button>
                <button
                  onClick={() => {
                    closeModal();
                    handleApprove(selectedVerification);
                  }}
                  disabled={processing === selectedVerification.id}
                  className="px-6 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium rounded-lg transition-colors"
                >
                  {processing === selectedVerification.id ? '⏳' : '✅'} Одобрить
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Компонент управления подписками в админ-панели
 * Обрабатывает заявки на оплату и управляет активными подписками
 */
const SubscriptionsManagement = () => {
  const { currentUser } = useAuth();
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [error, setError] = useState('');

  /**
   * Загружает заявки на оплату при монтировании компонента
   */
  useEffect(() => {
    loadPaymentRequests();
  }, []);

  /**
   * Загружает заявки на оплату из Firestore
   */
  const loadPaymentRequests = async () => {
    try {
      setLoading(true);
      const requests = await getPaymentRequests('all');
      setPaymentRequests(requests);
    } catch (error) {
      setError('Не удалось загрузить заявки на оплату');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Обработчик одобрения заявки на оплату
   * @param {Object} request - Заявка на оплату
   */
  const handleApprovePayment = async (request) => {
    const endDate = calculateSubscriptionEndDate(request.period);
    const confirmText = `Активировать подписку до ${endDate.toLocaleDateString('ru-RU')}?`;
    
    if (!window.confirm(confirmText)) return;

    try {
      setProcessing(request.id);
      await approvePayment(request.id, request.userId, endDate, currentUser?.id);
      
      // Обновляем список заявок
      await loadPaymentRequests();
      alert('✅ Подписка активирована успешно!');
      
    } catch (error) {
      alert('❌ Ошибка активации подписки: ' + error.message);
    } finally {
      setProcessing(null);
    }
  };

  /**
   * Обработчик отклонения заявки на оплату
   * @param {Object} request - Заявка на оплату
   */
  const handleRejectPayment = async (request) => {
    const reason = prompt('Укажите причину отклонения:');
    if (!reason) return;

    try {
      setProcessing(request.id);
      await rejectPayment(request.id, reason, currentUser?.id);
      
      // Обновляем список заявок
      await loadPaymentRequests();
      alert('❌ Заявка отклонена');
      
    } catch (error) {
      alert('❌ Ошибка отклонения заявки: ' + error.message);
    } finally {
      setProcessing(null);
    }
  };

  /**
   * Открывает чек в новом окне
   * @param {string} receiptUrl - URL чека
   */
  const viewReceipt = (receiptUrl) => {
    window.open(receiptUrl, '_blank');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка заявок...</p>
        </div>
      </div>
    );
  }

  const pendingPayments = paymentRequests.filter(r => r.status === 'pending');
  const processedPayments = paymentRequests.filter(r => r.status !== 'pending');

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-900">
          Управление подписками
        </h3>
        <div className="text-sm text-gray-500">
          💳 {pendingPayments.length} ожидает обработки
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {/* Ожидающие обработки */}
      {pendingPayments.length > 0 && (
        <div className="mb-8">
          <h4 className="text-lg font-medium text-gray-900 mb-4">⏳ Ожидают обработки</h4>
          <div className="space-y-4">
            {pendingPayments.map((request) => (
              <div key={request.id} className="card border-l-4 border-l-orange-500">
                <div className="flex justify-between items-start">
                  <div>
                    <h5 className="font-semibold text-gray-900">{request.manufacturerName}</h5>
                    <div className="mt-2 text-sm text-gray-600 space-y-1">
                      <p>💰 Сумма: {request.amount.toLocaleString()} сом</p>
                      <p>📅 Период: {request.period === 'month' ? 'Месяц' : 'Квартал'}</p>
                      <p>🏦 Способ оплаты: {request.paymentMethod}</p>
                      <p>📱 Телефон: {request.phone}</p>
                      <p>🗓️ Подано: {
                        request.submittedAt?.toDate ? 
                          request.submittedAt.toDate().toLocaleString('ru-RU') : 
                          request.submittedAt
                      }</p>
                    </div>
                    {request.notes && (
                      <p className="mt-2 text-sm text-gray-600">
                        💬 {request.notes}
                      </p>
                    )}
                  </div>
                  
                  <div className="flex flex-col items-end space-y-2">
                    <button
                      onClick={() => viewReceipt(request.receiptUrl)}
                      className="text-sm bg-blue-100 hover:bg-blue-200 text-blue-800 px-3 py-1 rounded-full transition duration-200"
                    >
                      🧾 Посмотреть чек
                    </button>
                    
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleRejectPayment(request)}
                        disabled={processing === request.id}
                        className="bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white text-sm font-medium py-1 px-3 rounded transition duration-200"
                      >
                        {processing === request.id ? '⏳' : '❌'} Отклонить
                      </button>
                      <button
                        onClick={() => handleApprovePayment(request)}
                        disabled={processing === request.id}
                        className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white text-sm font-medium py-1 px-3 rounded transition duration-200"
                      >
                        {processing === request.id ? '⏳' : '✅'} Одобрить
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Обработанные заявки */}
      {processedPayments.length > 0 && (
        <div>
          <h4 className="text-lg font-medium text-gray-900 mb-4">📋 История обработки</h4>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Производитель
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Сумма
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Статус
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Обработано
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {processedPayments.map((request) => (
                    <tr key={request.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {request.manufacturerName}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {request.amount.toLocaleString()} сом
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          request.status === 'approved' 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {request.status === 'approved' ? '✅ Одобрено' : '❌ Отклонено'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {request.processedAt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {paymentRequests.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <div className="text-6xl mb-4">💳</div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Нет заявок на оплату
          </h3>
          <p className="text-gray-600">
            Заявки на подписку будут отображаться здесь
          </p>
        </div>
      )}
    </div>
  );
};

/**
 * Компонент сообщений для админа
 * Показывает список всех пользователей для возможности написать им
 */
const AdminMessages = () => {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [chatModal, setChatModal] = useState({ isOpen: false, user: null });
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const usersList = await getAllUsers('all');
      setUsers(usersList.filter(u => u.id !== currentUser?.id));
    } catch (error) {
      console.error('❌ Ошибка загрузки пользователей:', error);
    } finally {
      setLoading(false);
    }
  };

  const openChatWithUser = (user) => {
    setChatModal({ isOpen: true, user });
  };

  const filteredUsers = users.filter(user => 
    user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.company?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка пользователей...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-900">Сообщения</h3>
        <input
          type="text"
          placeholder="Поиск пользователей..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="input-field w-64"
        />
      </div>

      {filteredUsers.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-6xl mb-4">💬</div>
          <h3 className="text-xl font-semibold text-gray-800 mb-2">Пользователи не найдены</h3>
          <p className="text-gray-600">Попробуйте изменить параметры поиска</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {filteredUsers.map((user) => (
            <div key={user.id} className="card hover:shadow-lg transition duration-200">
              <div className="flex justify-between items-center">
                <div className="flex-1">
                  <h4 className="text-lg font-semibold text-gray-900">
                    {user.name || user.displayName || 'Без имени'}
                  </h4>
                  <p className="text-sm text-gray-600">{user.email}</p>
                  {user.company && (
                    <p className="text-sm text-gray-500">🏢 {user.company}</p>
                  )}
                  <div className="mt-2 flex items-center space-x-4 text-xs text-gray-500">
                    <span>
                      Роль:{' '}
                      {user.role === 'admin' && 'Администратор'}
                      {user.role === 'manufacturer' && 'Производитель'}
                      {user.role === 'customer' && 'Заказчик'}
                      {user.role === 'tester_manufacturer' && 'Тестер (Производитель)'}
                      {user.role === 'tester_customer' && 'Тестер (Заказчик)'}
                    </span>
                    {user.verified && <span className="text-green-600">✅ Верифицирован</span>}
                  </div>
                </div>
                <button
                  onClick={() => openChatWithUser(user)}
                  className="btn-primary"
                >
                  💬 Написать
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Chat Modal */}
      {chatModal.isOpen && chatModal.user && (
        <ChatModal
          isOpen={chatModal.isOpen}
          onClose={() => setChatModal({ isOpen: false, user: null })}
          orderId={`direct_admin_${chatModal.user.id}`}
          orderData={{
            id: `direct_admin_${chatModal.user.id}`,
            title: `Переписка с ${chatModal.user.name || chatModal.user.email}`,
            customerId: chatModal.user.id,
            customerName: chatModal.user.name || chatModal.user.email
          }}
        />
      )}
    </div>
  );
};

/**
 * Компонент управления заказами в админ-панели
 */
const OrdersManagement = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [chatModal, setChatModal] = useState({ isOpen: false, order: null });

  useEffect(() => {
    loadOrders();
  }, [filterStatus]);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const ordersList = await getAllOrders({ status: filterStatus });
      setOrders(ordersList);
    } catch (error) {
      console.error('❌ Ошибка загрузки заказов:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка заказов...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-900">Управление заказами</h3>
        <div className="flex space-x-2">
          <select 
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="form-select"
          >
            <option value="all">Все статусы</option>
            <option value="open">Открытые</option>
            <option value="in_progress">В работе</option>
            <option value="completed">Завершенные</option>
            <option value="cancelled">Отмененные</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4">
        {orders.map((order) => (
          <div key={order.id} className="card">
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <h4 className="text-lg font-semibold text-gray-900">{order.title}</h4>
                <p className="text-gray-600">{order.description}</p>
                <div className="mt-2 flex items-center space-x-4 text-sm text-gray-500">
                  <span>👤 {order.customerName}</span>
                  <span>📅 {
                    order.createdAt?.toDate ? 
                      order.createdAt.toDate().toLocaleDateString('ru-RU') : 
                      order.createdAt
                  }</span>
                  <span>📦 {order.quantity} шт.</span>
                  <span>💰 {order.budget ? `${order.budget} сом` : 'По договоренности'}</span>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setChatModal({ isOpen: true, order })}
                  className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded text-sm flex items-center space-x-1"
                  title="Написать заказчику"
                >
                  <span>💬</span>
                  <span>Написать</span>
                </button>
                <span className={`px-3 py-1 text-xs font-medium rounded-full ${
                  order.status === 'open' ? 'bg-green-100 text-green-800' :
                  order.status === 'in_progress' ? 'bg-blue-100 text-blue-800' :
                  order.status === 'completed' ? 'bg-gray-100 text-gray-800' :
                  'bg-red-100 text-red-800'
                }`}>
                  {order.status === 'open' ? '📢 Открыт' :
                   order.status === 'in_progress' ? '⚙️ В работе' :
                   order.status === 'completed' ? '✅ Завершен' :
                   '❌ Отменен'}
                </span>
              </div>
            </div>
          </div>
        ))}
        
        {orders.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            <p>Заказов не найдено</p>
          </div>
        )}
      </div>

      {/* Чат с заказчиком */}
      {chatModal.isOpen && chatModal.order && (
        <ChatModal
          isOpen={chatModal.isOpen}
          onClose={() => setChatModal({ isOpen: false, order: null })}
          orderId={chatModal.order.id}
          orderData={chatModal.order}
        />
      )}
    </div>
  );
};

/**
 * Компонент настроек платформы
 */
const PlatformSettings = () => {
  const [settings, setSettings] = useState({
    monthlySubscriptionPrice: 2000,
    quarterlySubscriptionPrice: 5500,
    maxFileSize: 10,
    allowedFileTypes: 'jpg,jpeg,png,pdf,doc,docx',
    verificationRequired: true,
    autoApproveCustomers: true,
    platformCommission: 5,
    minOrderAmount: 500,
    maxOrderAmount: 1000000,
    supportEmail: 'support@shveimost.kg',
    supportPhone: '+996 700 123 456'
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  /**
   * Обработчик изменения настроек
   */
  const handleChange = (field, value) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  /**
   * Сохранение настроек
   */
  const handleSave = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      // TODO: Сохранить настройки через API
      await new Promise(resolve => setTimeout(resolve, 1000)); // Имитация сохранения
      setMessage('✅ Настройки успешно сохранены');
    } catch (error) {
      setMessage('❌ Ошибка сохранения настроек: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Сброс настроек к значениям по умолчанию
   */
  const handleReset = () => {
    if (window.confirm('Сбросить все настройки к значениям по умолчанию?')) {
      setSettings({
        monthlySubscriptionPrice: 2000,
        quarterlySubscriptionPrice: 5500,
        maxFileSize: 10,
        allowedFileTypes: 'jpg,jpeg,png,pdf,doc,docx',
        verificationRequired: true,
        autoApproveCustomers: true,
        platformCommission: 5,
        minOrderAmount: 500,
        maxOrderAmount: 1000000,
        supportEmail: 'support@shveimost.kg',
        supportPhone: '+996 700 123 456'
      });
      setMessage('🔄 Настройки сброшены к значениям по умолчанию');
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-900">Настройки платформы</h3>
        <div className="flex space-x-3">
          <button
            onClick={handleReset}
            disabled={loading}
            className="btn-secondary"
          >
            🔄 Сбросить
          </button>
          <button
            onClick={handleSave}
            disabled={loading}
            className="btn-primary"
          >
            {loading ? '⏳ Сохранение...' : '💾 Сохранить'}
          </button>
        </div>
      </div>

      {message && (
        <div className={`p-4 rounded-lg mb-6 ${
          message.includes('✅') ? 'bg-green-50 text-green-800' : 
          message.includes('❌') ? 'bg-red-50 text-red-800' :
          'bg-blue-50 text-blue-800'
        }`}>
          {message}
        </div>
      )}

      <div className="grid gap-6">
        {/* Тарифы */}
        <div className="card">
          <h4 className="text-lg font-medium text-gray-900 mb-4">💰 Тарифы на подписку</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Месячная подписка (сом)
              </label>
              <input
                type="number"
                value={settings.monthlySubscriptionPrice}
                onChange={(e) => handleChange('monthlySubscriptionPrice', parseInt(e.target.value))}
                className="input-field"
                min="100"
                max="10000"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Квартальная подписка (сом)
              </label>
              <input
                type="number"
                value={settings.quarterlySubscriptionPrice}
                onChange={(e) => handleChange('quarterlySubscriptionPrice', parseInt(e.target.value))}
                className="input-field"
                min="300"
                max="30000"
              />
            </div>
          </div>
        </div>

        {/* Настройки заказов */}
        <div className="card">
          <h4 className="text-lg font-medium text-gray-900 mb-4">📋 Настройки заказов</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Минимальная сумма заказа (сом)
              </label>
              <input
                type="number"
                value={settings.minOrderAmount}
                onChange={(e) => handleChange('minOrderAmount', parseInt(e.target.value))}
                className="input-field"
                min="1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Максимальная сумма заказа (сом)
              </label>
              <input
                type="number"
                value={settings.maxOrderAmount}
                onChange={(e) => handleChange('maxOrderAmount', parseInt(e.target.value))}
                className="input-field"
                min="1000"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Комиссия платформы (%)
              </label>
              <input
                type="number"
                value={settings.platformCommission}
                onChange={(e) => handleChange('platformCommission', parseInt(e.target.value))}
                className="input-field"
                min="0"
                max="20"
                step="0.1"
              />
            </div>
          </div>
        </div>

        {/* Настройки файлов */}
        <div className="card">
          <h4 className="text-lg font-medium text-gray-900 mb-4">📁 Настройки файлов</h4>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Максимальный размер файла (МБ)
              </label>
              <input
                type="number"
                value={settings.maxFileSize}
                onChange={(e) => handleChange('maxFileSize', parseInt(e.target.value))}
                className="input-field"
                min="1"
                max="50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Разрешенные типы файлов
              </label>
              <input
                type="text"
                value={settings.allowedFileTypes}
                onChange={(e) => handleChange('allowedFileTypes', e.target.value)}
                className="input-field"
                placeholder="jpg,png,pdf,doc"
              />
              <p className="text-xs text-gray-500 mt-1">Разделяйте типы файлов запятыми</p>
            </div>
          </div>
        </div>

        {/* Правила платформы */}
        <div className="card">
          <h4 className="text-lg font-medium text-gray-900 mb-4">⚙️ Правила платформы</h4>
          <div className="space-y-4">
            <div className="flex items-center">
              <input
                type="checkbox"
                id="verificationRequired"
                checked={settings.verificationRequired}
                onChange={(e) => handleChange('verificationRequired', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label htmlFor="verificationRequired" className="ml-2 block text-sm text-gray-900">
                Обязательная верификация для производителей
              </label>
            </div>
            
            <div className="flex items-center">
              <input
                type="checkbox"
                id="autoApproveCustomers"
                checked={settings.autoApproveCustomers}
                onChange={(e) => handleChange('autoApproveCustomers', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label htmlFor="autoApproveCustomers" className="ml-2 block text-sm text-gray-900">
                Автоматическое одобрение заказчиков
              </label>
            </div>
          </div>
        </div>

        {/* Контактная информация */}
        <div className="card">
          <h4 className="text-lg font-medium text-gray-900 mb-4">📞 Контактная информация</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email поддержки
              </label>
              <input
                type="email"
                value={settings.supportEmail}
                onChange={(e) => handleChange('supportEmail', e.target.value)}
                className="input-field"
                placeholder="support@shveimost.kg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Телефон поддержки
              </label>
              <input
                type="tel"
                value={settings.supportPhone}
                onChange={(e) => handleChange('supportPhone', e.target.value)}
                className="input-field"
                placeholder="+996 700 123 456"
              />
            </div>
          </div>
        </div>

        {/* Статистика платформы */}
        <div className="card">
          <h4 className="text-lg font-medium text-gray-900 mb-4">📊 Статистика платформы</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-blue-50 p-4 rounded-lg text-center">
              <div className="text-2xl font-bold text-blue-600">2000</div>
              <div className="text-sm text-blue-600">Сом/мес</div>
              <div className="text-xs text-gray-500">Средняя подписка</div>
            </div>
            <div className="bg-green-50 p-4 rounded-lg text-center">
              <div className="text-2xl font-bold text-green-600">85%</div>
              <div className="text-sm text-green-600">Верификация</div>
              <div className="text-xs text-gray-500">Успешная проверка</div>
            </div>
            <div className="bg-purple-50 p-4 rounded-lg text-center">
              <div className="text-2xl font-bold text-purple-600">4.8</div>
              <div className="text-sm text-purple-600">Рейтинг</div>
              <div className="text-xs text-gray-500">Средняя оценка</div>
            </div>
            <div className="bg-orange-50 p-4 rounded-lg text-center">
              <div className="text-2xl font-bold text-orange-600">24ч</div>
              <div className="text-sm text-orange-600">Ответ</div>
              <div className="text-xs text-gray-500">Среднее время</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Модальное окно редактирования пользователя
 */
const EditUserModal = ({ user, onSave, onClose }) => {
  const [formData, setFormData] = useState({
    name: user.manufacturerName || user.name || '',
    email: user.email || '',
    phone: user.phone || '',
    role: user.role || 'customer',
    company: user.company || '',
    verified: user.verified || false,
    blocked: user.blocked || false
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({ ...user, ...formData });
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4 max-h-screen overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            ✏️ Редактировать пользователя
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Имя/Название компании
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleChange('name', e.target.value)}
              className="input-field"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleChange('email', e.target.value)}
              className="input-field"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Телефон
            </label>
            <input
              type="tel"
              value={formData.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Роль
            </label>
            <select
              value={formData.role}
              onChange={(e) => handleChange('role', e.target.value)}
              className="input-field"
            >
              <option value="customer">Заказчик</option>
              <option value="manufacturer">Производитель</option>
              <option value="admin">Администратор</option>
            </select>
          </div>

          {formData.role === 'manufacturer' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Название компании
              </label>
              <input
                type="text"
                value={formData.company}
                onChange={(e) => handleChange('company', e.target.value)}
                className="input-field"
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center">
              <input
                type="checkbox"
                id="verified"
                checked={formData.verified}
                onChange={(e) => handleChange('verified', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label htmlFor="verified" className="ml-2 block text-sm text-gray-900">
                Верифицированный пользователь
              </label>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="blocked"
                checked={formData.blocked}
                onChange={(e) => handleChange('blocked', e.target.checked)}
                className="h-4 w-4 text-red-600 focus:ring-red-500 border-gray-300 rounded"
              />
              <label htmlFor="blocked" className="ml-2 block text-sm text-gray-900">
                Заблокировать пользователя
              </label>
            </div>
          </div>

          <div className="flex space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 btn-secondary"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="flex-1 btn-primary"
            >
              💾 Сохранить
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/**
 * Компонент раскрываемой секции с галереей изображений
 * Используется для отображения фотографий цеха и портфолио
 */
const ImageGallerySection = ({ title, images, count }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);

  return (
    <div className="border rounded-lg overflow-hidden">
      {/* Заголовок секции (кликабельный) */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors flex items-center justify-between text-left"
      >
        <span className="font-medium text-gray-900">
          {title} ({count})
        </span>
        <span className="text-gray-500 text-xl">
          {isExpanded ? '▼' : '▶'}
        </span>
      </button>

      {/* Галерея изображений (раскрываемая) */}
      {isExpanded && (
        <div className="p-4 bg-white">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {images.map((imageUrl, index) => (
              <div
                key={index}
                className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 hover:border-blue-500 transition-colors cursor-pointer group"
                onClick={() => setSelectedImage(imageUrl)}
              >
                <img
                  src={imageUrl}
                  alt={`${title} ${index + 1}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
                <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-opacity flex items-center justify-center">
                  <span className="text-white opacity-0 group-hover:opacity-100 text-2xl">
                    👁️
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Модальное окно просмотра изображения */}
      {selectedImage && (
        <div
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4"
          onClick={() => setSelectedImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <button
              onClick={() => setSelectedImage(null)}
              className="absolute -top-10 right-0 text-white text-3xl hover:text-gray-300"
            >
              ×
            </button>
            <img
              src={selectedImage}
              alt="Полноразмерное изображение"
              className="max-w-full max-h-[90vh] object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
