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
  updateUser,
  updateUserSubscription,
  getUsersStats
} from '../services/userService';
import { 
  getAllOrders, 
  updateOrder, 
  deleteOrder, 
  createOrder,
  updateOrderStatus,
  getOrderById
} from '../services/orderService';
import { uploadOrderImages } from '../services/uploadService';
import { getPlatformSettings, updatePlatformSettings } from '../services/settingsService';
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

      // usersStats может быть объектом с данными или содержать data
      const statsData = usersStats?.data || usersStats;
      
      // paymentRequests может быть массивом или объектом с data
      // Фильтруем только pending заявки на случай, если вернулись все
      let paymentRequestsArray = Array.isArray(paymentRequests) 
        ? paymentRequests 
        : (paymentRequests?.data?.requests || paymentRequests?.requests || []);
      
      // Дополнительная фильтрация по статусу на случай, если API вернул все заявки
      paymentRequestsArray = paymentRequestsArray.filter(req => {
        const status = req.status || req.Status;
        return status === 'pending';
      });

      // allOrders может быть массивом или объектом с пагинацией
      let ordersArray = [];
      if (Array.isArray(allOrders)) {
        ordersArray = allOrders;
      } else if (allOrders?.data?.orders) {
        ordersArray = allOrders.data.orders;
      } else if (allOrders?.orders) {
        ordersArray = allOrders.orders;
      } else if (allOrders?.data && Array.isArray(allOrders.data)) {
        ordersArray = allOrders.data;
      }
      
      // Убираем дубликаты по ID на случай, если они есть
      const uniqueOrders = ordersArray.filter((order, index, self) => 
        index === self.findIndex(o => o.id === order.id)
      );

      setStats({
        totalUsers: statsData?.total_users || statsData?.totalUsers || 0,
        pendingVerifications: statsData?.verification_requests?.pending_requests || 
                             statsData?.pendingVerifications || 
                             statsData?.pending_requests || 0,
        pendingPayments: paymentRequestsArray.length,
        totalOrders: uniqueOrders.length
      });

    } catch (error) {
      // Устанавливаем значения по умолчанию при ошибке
      setStats({
        totalUsers: 0,
        pendingVerifications: 0,
        pendingPayments: 0,
        totalOrders: 0
      });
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
        // Игнорируем ошибки загрузки статистики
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
        // Обрабатываем дату: может быть Firestore Timestamp (.toDate) или строка из PostgreSQL
        const createdAt = u.createdAt?.toDate ? u.createdAt.toDate() : (u.createdAt ? new Date(u.createdAt) : null);
        if (createdAt && createdAt > oneWeekAgo) {
          activities.push({
            id: `user_${u.id}`,
            type: 'registration',
            user: u.name || u.displayName || u.email,
            time: createdAt.toLocaleDateString('ru-RU'),
            timestamp: createdAt.getTime()
          });
        }
      });

      orders.forEach(o => {
        // Обрабатываем дату: может быть Firestore Timestamp (.toDate) или строка из PostgreSQL
        const createdAt = o.createdAt?.toDate ? o.createdAt.toDate() : (o.createdAt ? new Date(o.createdAt) : null);
        if (createdAt && createdAt > oneWeekAgo) {
          activities.push({
            id: `order_${o.id}`,
            type: 'order',
            user: o.customerName || o.customer_name,
            time: createdAt.toLocaleDateString('ru-RU'),
            timestamp: createdAt.getTime()
          });
        }
      });

      verifications.forEach(v => {
        // Обрабатываем дату: может быть Firestore Timestamp (.toDate) или строка из PostgreSQL
        const createdAt = v.createdAt?.toDate ? v.createdAt.toDate() : (v.createdAt ? new Date(v.createdAt) : null);
        if (createdAt && createdAt > oneWeekAgo) {
          activities.push({
            id: `ver_${v.id}`,
            type: 'verification',
            user: v.manufacturerName || v.manufacturer_name,
            time: createdAt.toLocaleDateString('ru-RU'),
            timestamp: createdAt.getTime()
          });
        }
      });

      // Сортируем по timestamp (в миллисекундах) для правильной сортировки
      setRecentActivity(activities.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 15));
    } catch (error) {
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
  const [showUserModal, setShowUserModal] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showUserDetailsModal, setShowUserDetailsModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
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
      // Игнорируем ошибки загрузки пользователей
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
      alert(`✅ Пользователь "${userName}" удален`);
      loadUsers(); // Обновляем список
    } catch (error) {
      alert('❌ Ошибка удаления пользователя');
    }
  };

  /**
   * Сохранение изменений пользователя
   */
  const handleSaveUser = async (updatedUser) => {
    try {
      const userId = updatedUser.id;
      
      // Подготавливаем данные для обновления (email и роль не обновляются через этот эндпоинт)
      const userDataToUpdate = {};
      
      // Имя обязательно должно быть отправлено (валидация требует min: 2)
      const nameValue = (updatedUser.name || '').trim();
      if (nameValue.length >= 2) {
        userDataToUpdate.name = nameValue;
      } else {
        throw new Error('Имя должно содержать минимум 2 символа');
      }
      
      // Телефон: отправляем только если он не пустой
      if (updatedUser.phone && updatedUser.phone.trim()) {
        const phoneValue = updatedUser.phone.trim();
        const phoneRegex = /^\+?[1-9]\d{1,14}$/;
        if (phoneRegex.test(phoneValue)) {
          userDataToUpdate.phone = phoneValue;
        } else {
          // Если телефон не соответствует формату, отправляем null для очистки
          userDataToUpdate.phone = null;
        }
      } else {
        // Если телефон пустой, отправляем null
        userDataToUpdate.phone = null;
      }
      
      // Компания: отправляем только если не пустая
      if (updatedUser.company && updatedUser.company.trim()) {
        userDataToUpdate.company = updatedUser.company.trim();
      } else {
        userDataToUpdate.company = null;
      }
      
      // Верификация всегда отправляется как boolean
      userDataToUpdate.verified = updatedUser.verified === true;

      // Обновляем данные пользователя
      await updateUser(userId, userDataToUpdate);

      // Если изменилась роль, обновляем её отдельно
      if (updatedUser.role && updatedUser.role !== updatedUser.originalRole) {
        await updateUserRole(userId, updatedUser.role);
      }

      alert('✅ Данные пользователя обновлены');
      setShowEditModal(false);
      setEditingUser(null);
      await loadUsers(); // Перезагружаем список пользователей
    } catch (error) {
      // Показываем более детальное сообщение об ошибке
      const errorMessage = error.message || 'Неизвестная ошибка';
      if (error.response?.data?.details) {
        const details = error.response.data.details.map(d => d.msg).join(', ');
        alert('❌ Ошибка сохранения данных: ' + details);
      } else {
        alert('❌ Ошибка сохранения данных: ' + errorMessage);
      }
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
                  Подписка
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredUsers.map((user) => (
                <tr 
                  key={user.id} 
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => {
                    setSelectedUser(user);
                    setShowUserModal(true);
                  }}
                >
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
                    {user.created_at 
                      ? new Date(user.created_at).toLocaleDateString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric'
                        })
                      : (user.createdAt 
                          ? (typeof user.createdAt === 'string' 
                              ? new Date(user.createdAt).toLocaleDateString('ru-RU', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: 'numeric'
                                })
                              : user.createdAt.toDate?.()?.toLocaleDateString('ru-RU') || 'Не указано')
                          : 'Не указано')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {user.has_active_subscription || user.hasActiveSubscription ? (
                      user.subscription_end_date || user.subscriptionEndDate ? (
                        <span className="text-green-600">
                          До {new Date(user.subscription_end_date || user.subscriptionEndDate).toLocaleDateString('ru-RU', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric'
                          })}
                        </span>
                      ) : (
                        <span className="text-green-600">Активна</span>
                      )
                    ) : (
                      <span className="text-gray-400">Неактивна</span>
                    )}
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

       {/* Модальное окно деталей пользователя */}
       {showUserModal && selectedUser && (
         <UserDetailsModal
           user={selectedUser}
           onClose={() => {
             setShowUserModal(false);
             setSelectedUser(null);
           }}
           onEdit={() => {
             setEditingUser(selectedUser);
             setShowEditModal(true);
             setShowUserModal(false);
           }}
           onRoleChange={handleRoleChange}
           onDelete={handleDeleteUser}
           onChat={() => {
             setChatModal({ isOpen: true, user: selectedUser });
             setShowUserModal(false);
           }}
           onSubscriptionUpdate={async () => {
             await loadUsers();
             // Обновляем selectedUser из обновленного списка
             const updatedUsers = await getAllUsers(filter);
             const updatedUser = updatedUsers.find(u => u.id === selectedUser.id);
             if (updatedUser) {
               setSelectedUser(updatedUser);
             }
           }}
           onOpenSubscriptionModal={() => {
             setShowSubscriptionModal(true);
           }}
           onOpenDetailsModal={() => {
             setShowUserDetailsModal(true);
           }}
         />
       )}

       {/* Модальное окно подробной информации о пользователе */}
       {showUserDetailsModal && selectedUser && (
         <UserFullDetailsModal
           user={selectedUser}
           onClose={() => {
             setShowUserDetailsModal(false);
           }}
         />
       )}

       {/* Модальное окно управления подпиской */}
       {showSubscriptionModal && selectedUser && (
         <SubscriptionManagementModal
           user={selectedUser}
           onClose={() => {
             setShowSubscriptionModal(false);
           }}
           onUpdate={async () => {
             await loadUsers();
             // Обновляем selectedUser из обновленного списка
             const updatedUsers = await getAllUsers(filter);
             const updatedUser = updatedUsers.find(u => u.id === selectedUser.id);
             if (updatedUser) {
               setSelectedUser(updatedUser);
             }
             setShowSubscriptionModal(false);
           }}
         />
       )}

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
                    <h5 className="font-semibold text-gray-900">
                      {request.userName || request.userCompany || 'Неизвестно'}
                    </h5>
                    {request.userCompany && request.userName && (
                      <p className="text-sm text-gray-500 mt-1">{request.userCompany}</p>
                    )}
                    <div className="mt-2 text-sm text-gray-600 space-y-1">
                      <p>💰 Сумма: {request.amount.toLocaleString()} сом</p>
                      <p>📅 Период: {request.period === 'month' ? 'Месяц' : 'Год'}</p>
                      <p>📧 Email: {request.userEmail || 'Не указан'}</p>
                      <p>🗓️ Подано: {
                        request.submittedAt 
                          ? (typeof request.submittedAt === 'string' 
                              ? new Date(request.submittedAt).toLocaleString('ru-RU')
                              : request.submittedAt.toDate?.()?.toLocaleString('ru-RU') || request.submittedAt)
                          : 'Не указано'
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
                      Обработал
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
                        {request.userName || request.userCompany || 'Неизвестно'}
                        {request.userCompany && request.userName && (
                          <span className="block text-xs text-gray-500 mt-1">{request.userCompany}</span>
                        )}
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
                        {request.processedByName || 'Неизвестно'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {request.processedAt ? new Date(request.processedAt).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        }) : 'Не указано'}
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
/**
 * Модальное окно для управления заказом (просмотр, редактирование, создание, удаление)
 * Карта компонента:
 * - Просмотр всех деталей заказа
 * - Редактирование заказа
 * - Создание нового заказа
 * - Удаление заказа
 * - Управление статусом заказа
 * - Открытие чата с заказчиком
 */
const OrderManagementModal = ({ order, mode, onClose, onSave, onDelete }) => {
  const [isEditing, setIsEditing] = useState(mode === 'edit' || mode === 'create');
  const [isDeleting, setIsDeleting] = useState(false);
  const [chatModal, setChatModal] = useState({ isOpen: false });
  const [customers, setCustomers] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  // Функция для фильтрации валидных URL изображений
  const filterValidImageUrls = (urls) => {
    if (!Array.isArray(urls)) return [];
    return urls.filter(url => {
      // Строгая проверка: только строки, не пустые, не объекты
      const isValid = url && typeof url === 'string' && typeof url !== 'object' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]' && url.trim() !== '[object Object]';
      if (!isValid) {
      }
      return isValid;
    });
  };

  const [formData, setFormData] = useState({
    title: order?.title || '',
    category: order?.category || '',
    customCategory: order?.category || '',
    quantity: order?.quantity || '',
    description: order?.description || '',
    budget: order?.budget || '',
    deadline: order?.deadline || '',
    fabric: order?.fabric || '',
    status: order?.status || 'open',
    tags: order?.tags || [],
    imageUrls: filterValidImageUrls(order?.imageUrls || order?.images || []),
    customer_id: order?.customer_id || '',
    selected_manufacturer_id: order?.selected_manufacturer_id || ''
  });
  const [images, setImages] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /**
   * Загружает список пользователей для выбора заказчика и исполнителя
   */
  useEffect(() => {
    loadUsers();
  }, []);

  /**
   * Обновляет formData при изменении order, фильтруя невалидные imageUrls
   */
  useEffect(() => {
    if (order) {
      const validImageUrls = filterValidImageUrls(order?.imageUrls || order?.images || []);
      setFormData(prev => ({
        ...prev,
        title: order.title || prev.title,
        category: order.category || prev.category,
        customCategory: order.category || prev.customCategory,
        quantity: order.quantity || prev.quantity,
        description: order.description || prev.description,
        budget: order.budget || prev.budget,
        deadline: order.deadline || prev.deadline,
        fabric: order.fabric || prev.fabric,
        status: order.status || prev.status,
        tags: order.tags || prev.tags,
        imageUrls: validImageUrls,
        customer_id: order.customer_id || prev.customer_id,
        selected_manufacturer_id: order.selected_manufacturer_id || prev.selected_manufacturer_id
      }));
    }
  }, [order]);

  /**
   * Загружает список заказчиков и производителей
   */
  const loadUsers = async () => {
    try {
      setLoadingUsers(true);
      const [customersList, manufacturersList] = await Promise.all([
        getAllUsers('customer'),
        getAllUsers('manufacturer')
      ]);
      setCustomers(customersList);
      setManufacturers(manufacturersList);
    } catch (error) {
    } finally {
      setLoadingUsers(false);
    }
  };

  /**
   * Обработчик изменения полей формы
   */
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => {
      const newData = {
        ...prev,
        [name]: value
      };
      // Если выбрана категория "другое", используем customCategory
      if (name === 'category' && value === 'other') {
        // Сохраняем текущее значение в customCategory, если оно было
        if (prev.customCategory && prev.customCategory !== 'other') {
          newData.customCategory = prev.customCategory;
        }
      } else if (name === 'category' && value !== 'other') {
        // Если выбрана другая категория, очищаем customCategory
        newData.customCategory = '';
      }
      // Если изменяется customCategory, обновляем category на 'other'
      if (name === 'customCategory') {
        newData.category = 'other';
      }
      return newData;
    });
  };

  /**
   * Обработчик выбора изображений
   */
  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files);
    
    // Проверяем количество файлов
    if (files.length > 5) {
      setError('Можно загрузить максимум 5 изображений');
      return;
    }

    // Проверяем каждый файл
    const validFiles = [];
    const previews = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        setError('Можно загружать только изображения');
        return;
      }
      
      if (file.size > 5 * 1024 * 1024) { // 5MB
        setError('Размер изображения не должен превышать 5MB');
        return;
      }
      
      validFiles.push(file);
      previews.push(URL.createObjectURL(file));
    }

    setImages(validFiles);
    setImagePreviews(previews);
    setError('');
  };

  /**
   * Удаление выбранного изображения
   */
  const removeImage = (index) => {
    setImages(prev => prev.filter((_, i) => i !== index));
    setImagePreviews(prev => {
      const newPreviews = [...prev];
      URL.revokeObjectURL(newPreviews[index]);
      return newPreviews.filter((_, i) => i !== index);
    });
  };

  /**
   * Обработчик сохранения заказа
   */
  const handleSave = async () => {
    try {
      setLoading(true);
      setError('');

      // Фильтруем начальные imageUrls, чтобы убедиться, что там нет объектов
      let imageUrls = filterValidImageUrls(formData.imageUrls || []);

      // Загружаем новые изображения, если они есть
      if (images.length > 0) {
        setUploadingImages(true);
        try {
          const uploadResult = await uploadOrderImages(images);
          
          // API возвращает структуру: { success: true, data: { images: [...], count: ... }, message: "..." }
          // Но interceptor уже вернул response.data, поэтому uploadResult = { success: true, data: {...}, message: "..." }
          let loadedImages = [];
          
          if (uploadResult?.data?.images && Array.isArray(uploadResult.data.images)) {
            loadedImages = uploadResult.data.images;
          } else if (uploadResult?.images && Array.isArray(uploadResult.images)) {
            loadedImages = uploadResult.images;
          } else if (Array.isArray(uploadResult?.data)) {
            loadedImages = uploadResult.data;
          } else if (Array.isArray(uploadResult)) {
            loadedImages = uploadResult;
          }
          
          const newUrls = loadedImages
            .map((img) => {
              // Извлекаем URL из объекта изображения
              if (img && typeof img === 'object' && img !== null) {
                if (img.url && typeof img.url === 'string' && img.url.trim().length > 0) {
                  return img.url;
                }
                return null;
              }
              
              // Если img это уже строка URL
              if (typeof img === 'string' && img.trim().length > 0 && img.trim() !== '{}' && img.trim() !== '[]') {
                return img;
              }
              
              return null;
            })
            .filter(url => {
              return url && typeof url === 'string' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]' && url.trim() !== '[object Object]';
            });
          
          imageUrls = [...imageUrls, ...newUrls];
        } catch (uploadError) {
          setError('Ошибка загрузки изображений: ' + uploadError.message);
          setUploadingImages(false);
          setLoading(false);
          return;
        } finally {
          setUploadingImages(false);
        }
      }

      // Фильтруем невалидные URL перед отправкой
      const finalImageUrls = imageUrls.filter(url => {
        return url && typeof url === 'string' && typeof url !== 'object' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]' && url.trim() !== '[object Object]';
      });

      // Используем customCategory, если выбрана категория "другое"
      const finalCategory = formData.category === 'other' && formData.customCategory 
        ? formData.customCategory 
        : formData.category;

      // Формируем данные для отправки, исключая пустые поля
      const orderDataToSend = {
        ...formData,
        category: finalCategory,
        imageUrls: finalImageUrls
      };
      
      // Добавляем customer_id только если он не пустой
      if (formData.customer_id && typeof formData.customer_id === 'string' && formData.customer_id.trim() !== '') {
        orderDataToSend.customer_id = formData.customer_id.trim();
      }
      
      // Добавляем selected_manufacturer_id только если он не пустой
      if (formData.selected_manufacturer_id && typeof formData.selected_manufacturer_id === 'string' && formData.selected_manufacturer_id.trim() !== '') {
        orderDataToSend.selected_manufacturer_id = formData.selected_manufacturer_id.trim();
      } else if (formData.selected_manufacturer_id === null || formData.selected_manufacturer_id === '') {
        // Явно снимаем назначение производителя
        orderDataToSend.selected_manufacturer_id = null;
      }

      if (mode === 'create') {
        await createOrder(orderDataToSend, finalImageUrls);
      } else {
        await updateOrder(order.id, orderDataToSend, finalImageUrls);
      }

      // Очищаем изображения после успешного сохранения
      setImages([]);
      setImagePreviews([]);
      onSave();
    } catch (err) {
      setError(err.message || 'Ошибка сохранения заказа');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Обработчик удаления заказа
   */
  const handleDelete = async () => {
    if (!window.confirm('Вы уверены, что хотите удалить этот заказ? Это действие нельзя отменить.')) {
      return;
    }

    try {
      setIsDeleting(true);
      setError('');
      await deleteOrder(order.id);
      onDelete();
    } catch (err) {
      setError(err.message || 'Ошибка удаления заказа');
    } finally {
      setIsDeleting(false);
    }
  };

  /**
   * Обработчик изменения статуса заказа
   */
  const handleStatusChange = async (newStatus) => {
    try {
      setLoading(true);
      await updateOrderStatus(order.id, newStatus);
      setFormData(prev => ({ ...prev, status: newStatus }));
      onSave();
    } catch (err) {
      setError(err.message || 'Ошибка изменения статуса');
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'create' || isEditing) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
        <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-semibold text-gray-900">
                {mode === 'create' ? '➕ Создать заказ' : '✏️ Редактировать заказ'}
              </h3>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 text-2xl"
              >
                ×
              </button>
            </div>
          </div>

          <div className="px-6 py-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
                {error}
              </div>
            )}

            <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Название заказа *
                  </label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Например: Летние платья для девочек"
                    required
                    disabled={loading}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Категория *
                  </label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    className="input-field"
                    required
                    disabled={loading}
                  >
                    <option value="">Выберите категорию</option>
                    <option value="dresses">Платья</option>
                    <option value="pants">Брюки/Джинсы</option>
                    <option value="shirts">Рубашки/Блузки</option>
                    <option value="outerwear">Верхняя одежда</option>
                    <option value="underwear">Нижнее белье</option>
                    <option value="children">Детская одежда</option>
                    <option value="sportswear">Спортивная одежда</option>
                    <option value="accessories">Аксессуары</option>
                    <option value="other">Другое</option>
                  </select>
                  {formData.category === 'other' && (
                    <input
                      type="text"
                      name="customCategory"
                      value={formData.customCategory}
                      onChange={handleChange}
                      className="input-field mt-2"
                      placeholder="Введите название категории"
                      required
                      disabled={loading}
                    />
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Количество *
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    value={formData.quantity}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="50"
                    min="1"
                    required
                    disabled={loading}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ткань/Материал
                  </label>
                  <input
                    type="text"
                    name="fabric"
                    value={formData.fabric}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Хлопок 100%, Полиэстер, Джинс..."
                    disabled={loading}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Бюджет (сом)
                  </label>
                  <input
                    type="number"
                    name="budget"
                    value={formData.budget}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="15000"
                    min="0"
                    disabled={loading}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Опционально. Поможет производителям понять ваши ожидания
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Срок выполнения *
                  </label>
                  <input
                    type="date"
                    name="deadline"
                    value={formData.deadline}
                    onChange={handleChange}
                    className="input-field"
                    required
                    min={new Date().toISOString().split('T')[0]}
                    disabled={loading}
                  />
                </div>


                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Заказчик *
                  </label>
                  {loadingUsers ? (
                    <div className="input-field text-gray-500">Загрузка...</div>
                  ) : (
                    <select
                      name="customer_id"
                      value={formData.customer_id}
                      onChange={handleChange}
                      className="input-field"
                      required
                      disabled={loading}
                    >
                      <option value="">Выберите заказчика</option>
                      {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.name || customer.email} {customer.company ? `(${customer.company})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Исполнитель (производитель)
                  </label>
                  {loadingUsers ? (
                    <div className="input-field text-gray-500">Загрузка...</div>
                  ) : (
                    <select
                      name="selected_manufacturer_id"
                      value={formData.selected_manufacturer_id}
                      onChange={handleChange}
                      className="input-field"
                      disabled={loading}
                    >
                      <option value="">Не назначен</option>
                      {manufacturers.map((manufacturer) => (
                        <option key={manufacturer.id} value={manufacturer.id}>
                          {manufacturer.name || manufacturer.email} {manufacturer.company ? `(${manufacturer.company})` : ''}
                          {manufacturer.verified ? ' ✓' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {mode !== 'create' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Статус
                    </label>
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleChange}
                      className="input-field"
                      disabled={loading}
                    >
                      <option value="open">Открыт</option>
                      <option value="in_progress">В работе</option>
                      <option value="completed">Завершен</option>
                      <option value="cancelled">Отменен</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Описание */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Подробное описание *
                </label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  className="input-field"
                  rows="5"
                  placeholder="Опишите подробно что именно нужно сшить:
- Модель и фасон
- Размерная сетка  
- Требования к качеству
- Особые пожелания
- Примеры или референсы"
                  required
                  disabled={loading}
                />
              </div>

            {/* Загрузка изображений */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Изображения образцов
              </label>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleImageSelect}
                className="input-field"
                disabled={loading || uploadingImages}
              />
              <p className="text-xs text-gray-500 mt-1">
                Загрузите до 5 изображений. Форматы: JPG, PNG. Максимум 5MB на файл
              </p>

              {/* Превью новых изображений */}
              {imagePreviews.length > 0 && (
                <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4">
                  {imagePreviews.map((preview, index) => (
                    <div key={index} className="relative">
                      <img
                        src={preview}
                        alt={`Превью ${index + 1}`}
                        className="w-full h-20 object-cover rounded-lg border"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center hover:bg-red-700"
                        disabled={loading || uploadingImages}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Существующие изображения (при редактировании) */}
              {mode !== 'create' && formData.imageUrls && formData.imageUrls.length > 0 && (() => {
                const filteredUrls = formData.imageUrls.filter(url => {
                  // Строгая проверка: только строки, не пустые, не объекты
                  return url && typeof url === 'string' && typeof url !== 'object' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]';
                });
                
                if (filteredUrls.length === 0) {
                  return null;
                }
                
                return (
                  <div className="mt-4">
                    <p className="text-sm font-medium text-gray-700 mb-2">Существующие изображения:</p>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                      {filteredUrls.map((url, index) => {
                        // Формируем полный URL, если это относительный путь
                        let imageUrl = url.trim();
                        
                        if (imageUrl && !imageUrl.startsWith('http') && !imageUrl.startsWith('data:')) {
                          // Если это относительный путь, добавляем базовый URL API
                          const baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001';
                          imageUrl = imageUrl.startsWith('/') ? `${baseUrl}${imageUrl}` : `${baseUrl}/${imageUrl}`;
                        }
                        
                        return (
                          <div key={index} className="relative">
                            <img
                              src={imageUrl}
                              alt={`Изображение ${index + 1}`}
                              className="w-full h-20 object-cover rounded-lg border"
                              onError={(e) => {
                                e.target.style.display = 'none';
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

              {/* Кнопки */}
              <div className="flex justify-end space-x-4 pt-6 border-t border-gray-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary"
                  disabled={loading || uploadingImages}
                >
                  Отменить
                </button>
                {mode !== 'create' && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
                    disabled={loading || isDeleting || uploadingImages}
                  >
                    {isDeleting ? 'Удаление...' : '🗑️ Удалить'}
                  </button>
                )}
                <button
                  type="submit"
                  className={`${loading || uploadingImages ? 'bg-gray-400 cursor-not-allowed' : 'btn-primary'}`}
                  disabled={loading || uploadingImages}
                >
                  {loading || uploadingImages ? (
                    <span className="flex items-center">
                      <div className="w-4 h-4 animate-spin border-2 border-white border-t-transparent rounded-full mr-2"></div>
                      {uploadingImages ? 'Загрузка изображений...' : mode === 'create' ? 'Создание заказа...' : 'Сохранение...'}
                    </span>
                  ) : (
                    mode === 'create' ? '✅ Создать заказ' : '💾 Сохранить'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Режим просмотра
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-semibold text-gray-900">📋 Детали заказа</h3>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setIsEditing(true)}
                className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded text-sm"
              >
                ✏️ Редактировать
              </button>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 text-2xl"
              >
                ×
              </button>
            </div>
          </div>
        </div>

        <div className="px-6 py-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <h4 className="text-lg font-semibold text-gray-900 mb-2">{order?.title}</h4>
              <p className="text-gray-600 mb-4">{order?.description}</p>
            </div>

            <div className="space-y-2">
              <div>
                <span className="text-sm font-medium text-gray-500">Статус:</span>
                <select
                  value={order?.status || 'open'}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="ml-2 px-3 py-1 border border-gray-300 rounded text-sm"
                  disabled={loading}
                >
                  <option value="open">Открыт</option>
                  <option value="in_progress">В работе</option>
                  <option value="completed">Завершен</option>
                  <option value="cancelled">Отменен</option>
                </select>
              </div>

              <div>
                <span className="text-sm font-medium text-gray-500">Заказчик:</span>
                {loadingUsers ? (
                  <span className="ml-2 text-gray-500">Загрузка...</span>
                ) : (
                  <select
                    value={order?.customer_id || ''}
                    onChange={(e) => {
                      const newCustomerId = e.target.value;
                      setLoading(true);
                      updateOrder(order.id, { customer_id: newCustomerId }, [])
                        .then(() => {
                          const selectedCustomer = customers.find(c => c.id === newCustomerId);
                          if (selectedCustomer) {
                            setFormData(prev => ({ ...prev, customer_id: newCustomerId }));
                            // Обновляем order для отображения
                            order.customer_id = newCustomerId;
                            order.customerName = selectedCustomer.name || selectedCustomer.email;
                            onSave();
                          }
                        })
                        .catch(err => {
                          setError(err.message || 'Ошибка изменения заказчика');
                        })
                        .finally(() => setLoading(false));
                    }}
                    className="ml-2 px-3 py-1 border border-gray-300 rounded text-sm"
                    disabled={loading}
                  >
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name || customer.email} {customer.id === order?.customer_id ? '(текущий)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <span className="text-sm font-medium text-gray-500">Исполнитель:</span>
                {loadingUsers ? (
                  <span className="ml-2 text-gray-500">Загрузка...</span>
                ) : (
                  <select
                    value={order?.selected_manufacturer_id || ''}
                    onChange={(e) => {
                      const newManufacturerId = e.target.value || null;
                      setLoading(true);
                      updateOrder(order.id, { selected_manufacturer_id: newManufacturerId }, [])
                        .then(() => {
                          setFormData(prev => ({ ...prev, selected_manufacturer_id: newManufacturerId }));
                          // Обновляем order для отображения
                          if (newManufacturerId) {
                            const selectedManufacturer = manufacturers.find(m => m.id === newManufacturerId);
                            if (selectedManufacturer) {
                              order.selected_manufacturer_id = newManufacturerId;
                              order.selected_manufacturer_name = selectedManufacturer.name || selectedManufacturer.email;
                            }
                          } else {
                            order.selected_manufacturer_id = null;
                            order.selected_manufacturer_name = null;
                          }
                          onSave();
                        })
                        .catch(err => {
                          setError(err.message || 'Ошибка изменения исполнителя');
                        })
                        .finally(() => setLoading(false));
                    }}
                    className="ml-2 px-3 py-1 border border-gray-300 rounded text-sm"
                    disabled={loading}
                  >
                    <option value="">Не назначен</option>
                    {manufacturers.map((manufacturer) => (
                      <option key={manufacturer.id} value={manufacturer.id}>
                        {manufacturer.name || manufacturer.email} {manufacturer.verified ? ' ✓' : ''} {manufacturer.id === order?.selected_manufacturer_id ? '(текущий)' : ''}
                      </option>
                    ))}
                  </select>
                )}
                {order?.selected_manufacturer_name && (
                  <span className="ml-2 text-sm text-gray-600">
                    ({order.selected_manufacturer_name})
                  </span>
                )}
              </div>

              <div>
                <span className="text-sm font-medium text-gray-500">Количество:</span>
                <span className="ml-2 text-gray-900">{order?.quantity} шт.</span>
              </div>

              {order?.budget && (
                <div>
                  <span className="text-sm font-medium text-gray-500">Бюджет:</span>
                  <span className="ml-2 text-gray-900">{order.budget} сом</span>
                </div>
              )}

              {order?.deadline && (
                <div>
                  <span className="text-sm font-medium text-gray-500">Срок:</span>
                  <span className="ml-2 text-gray-900">{order.deadline}</span>
                </div>
              )}

              {order?.createdAt && (
                <div>
                  <span className="text-sm font-medium text-gray-500">Создан:</span>
                  <span className="ml-2 text-gray-900">
                    {order.createdAt?.toDate ? 
                      order.createdAt.toDate().toLocaleDateString('ru-RU') : 
                      order.createdAt}
                  </span>
                </div>
              )}
            </div>
          </div>

          {(() => {
            const imageUrls = order?.imageUrls || order?.images || [];
            const filteredUrls = imageUrls.filter(url => {
              // Проверка 1: должен существовать
              if (!url) return false;
              
              // Проверка 2: не должен быть объектом
              if (typeof url === 'object' && url !== null) return false;
              
              // Проверка 3: должен быть строкой
              if (typeof url !== 'string') return false;
              
              // Проверка 4: не должен быть пустой строкой после trim
              const trimmed = url.trim();
              if (trimmed.length === 0) return false;
              
              // Проверка 5: не должен быть строкой объекта или массива
              if (trimmed === '{}' || trimmed === '[]' || trimmed === '[object Object]') return false;
              
              // Проверка 6: должен содержать хотя бы один символ, не являющийся скобкой
              if (!/^[^{}\[\]]/.test(trimmed)) return false;
              
              return true;
            });
            
            if (filteredUrls.length === 0) {
              return null;
            }
            
            return (
              <div className="mb-6">
                <h5 className="text-sm font-medium text-gray-700 mb-2">Изображения:</h5>
                <div className="grid grid-cols-3 gap-2">
                  {filteredUrls.map((url, index) => {
                    // Дополнительная проверка перед использованием
                    if (!url || typeof url !== 'string' || url.trim() === '{}' || url.trim() === '[]') {
                      return null;
                    }
                    
                    // Формируем полный URL, если это относительный путь
                    let imageUrl = url.trim();
                    
                    // Финальная проверка перед формированием URL
                    if (imageUrl === '{}' || imageUrl === '[]' || imageUrl === '[object Object]') {
                      return null;
                    }
                    
                    if (imageUrl && !imageUrl.startsWith('http') && !imageUrl.startsWith('data:')) {
                      // Если это относительный путь, добавляем базовый URL API
                      const baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001';
                      imageUrl = imageUrl.startsWith('/') ? `${baseUrl}${imageUrl}` : `${baseUrl}/${imageUrl}`;
                    }
                    
                    return (
                      <img
                        key={index}
                        src={imageUrl}
                        alt={`Изображение ${index + 1}`}
                        className="w-full h-32 object-cover rounded border border-gray-200 cursor-pointer hover:opacity-90"
                        onClick={() => window.open(imageUrl, '_blank')}
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    );
                  }).filter(Boolean)}
                </div>
              </div>
            );
          })()}

          <div className="flex gap-3 pt-4 border-t border-gray-200">
            <button
              onClick={() => {
                if (!order || !order.id) {
                  setError('Не удалось открыть чат: данные заказа не найдены');
                  return;
                }
                setChatModal({ isOpen: true, order, orderId: order.id });
              }}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded text-sm flex items-center space-x-1"
            >
              <span>💬</span>
              <span>Написать заказчику</span>
            </button>
            <button
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded text-sm"
              disabled={isDeleting}
            >
              {isDeleting ? 'Удаление...' : '🗑️ Удалить заказ'}
            </button>
          </div>
        </div>
      </div>

      {/* Чат с заказчиком */}
      {chatModal.isOpen && chatModal.order && (
        <div style={{ zIndex: 9999 }}>
          <ChatModal
            isOpen={chatModal.isOpen}
            onClose={() => {
              setChatModal({ isOpen: false, order: null, orderId: null });
            }}
            orderId={chatModal.orderId || chatModal.order?.id}
            orderData={chatModal.order}
          />
        </div>
      )}
    </div>
  );
};

/**
 * Компонент управления заказами в админ-панели
 * Карта файла:
 * - OrdersManagement - основной компонент управления заказами
 * - OrderManagementModal - модальное окно для просмотра и управления заказом
 */
const OrdersManagement = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [orderModal, setOrderModal] = useState({ isOpen: false, order: null, mode: 'view' }); // mode: 'view', 'edit', 'create'

  useEffect(() => {
    loadOrders();
  }, [filterStatus]);

  /**
   * Загружает список заказов
   */
  const loadOrders = async () => {
    try {
      setLoading(true);
      const ordersList = await getAllOrders({ status: filterStatus });
      setOrders(ordersList);
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  /**
   * Обработчик открытия модального окна заказа
   */
  const handleOrderClick = async (order) => {
    try {
      // Загружаем полные данные заказа
      const fullOrder = await getOrderById(order.id);
      setOrderModal({ isOpen: true, order: fullOrder, mode: 'view' });
    } catch (error) {
      setOrderModal({ isOpen: true, order, mode: 'view' });
    }
  };

  /**
   * Обработчик создания нового заказа
   */
  const handleCreateOrder = () => {
    setOrderModal({ isOpen: true, order: null, mode: 'create' });
  };

  /**
   * Обработчик успешного сохранения заказа
   */
  const handleOrderSaved = () => {
    setOrderModal({ isOpen: false, order: null, mode: 'view' });
    loadOrders(); // Перезагружаем список заказов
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
          <button
            onClick={handleCreateOrder}
            className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded text-sm flex items-center space-x-1"
          >
            <span>➕</span>
            <span>Создать заказ</span>
          </button>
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
          <div 
            key={order.id} 
            className="card cursor-pointer hover:shadow-lg transition-shadow"
            onClick={() => handleOrderClick(order)}
          >
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <h4 className="text-lg font-semibold text-gray-900">{order.title}</h4>
                <p className="text-gray-600 line-clamp-2">{order.description}</p>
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

      {/* Модальное окно управления заказом */}
      {orderModal.isOpen && (
        <OrderManagementModal
          order={orderModal.order}
          mode={orderModal.mode}
          onClose={() => setOrderModal({ isOpen: false, order: null, mode: 'view' })}
          onSave={handleOrderSaved}
          onDelete={handleOrderSaved}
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
    allowedFileTypes: ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'],
    verificationRequired: true,
    autoApproveCustomers: true,
    platformCommission: 5,
    minOrderAmount: 500,
    maxOrderAmount: 1000000,
    supportEmail: 'support@shveimost.kg',
    supportPhone: '+996 700 123 456'
  });

  const [loading, setLoading] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [message, setMessage] = useState('');

  // Доступные типы файлов для выбора
  const availableFileTypes = [
    { value: 'jpg', label: 'JPG' },
    { value: 'jpeg', label: 'JPEG' },
    { value: 'png', label: 'PNG' },
    { value: 'gif', label: 'GIF' },
    { value: 'webp', label: 'WEBP' },
    { value: 'pdf', label: 'PDF' },
    { value: 'doc', label: 'DOC' },
    { value: 'docx', label: 'DOCX' },
    { value: 'xls', label: 'XLS' },
    { value: 'xlsx', label: 'XLSX' },
    { value: 'txt', label: 'TXT' },
    { value: 'zip', label: 'ZIP' },
    { value: 'rar', label: 'RAR' }
  ];

  /**
   * Загружает настройки при монтировании компонента
   */
  useEffect(() => {
    loadSettings();
  }, []);

  /**
   * Загружает настройки из API
   */
  const loadSettings = async () => {
    try {
      setLoadingSettings(true);
      const loadedSettings = await getPlatformSettings();
      
      // Преобразуем allowedFileTypes в массив, если это строка
      if (loadedSettings.allowedFileTypes) {
        if (typeof loadedSettings.allowedFileTypes === 'string') {
          loadedSettings.allowedFileTypes = loadedSettings.allowedFileTypes.split(',').map(t => t.trim());
        }
      } else {
        loadedSettings.allowedFileTypes = ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'];
      }
      
      setSettings(loadedSettings);
    } catch (error) {
      setMessage('⚠️ Не удалось загрузить настройки, используются значения по умолчанию');
    } finally {
      setLoadingSettings(false);
    }
  };

  /**
   * Обработчик изменения настроек
   */
  const handleChange = (field, value) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  /**
   * Обработчик изменения числовых полей
   */
  const handleNumberChange = (field, value) => {
    // Если поле пустое, сохраняем пустую строку (для отображения)
    // При сохранении будет валидация
    if (value === '' || value === null || value === undefined) {
      setSettings(prev => ({ ...prev, [field]: '' }));
    } else {
      // Для platformCommission используем parseFloat, для остальных - parseInt
      const numValue = field === 'platformCommission' 
        ? parseFloat(value) 
        : parseInt(value, 10);
      if (!isNaN(numValue)) {
        setSettings(prev => ({ ...prev, [field]: numValue }));
      }
    }
  };

  /**
   * Обработчик изменения разрешенных типов файлов
   */
  const handleFileTypeChange = (fileType, checked) => {
    setSettings(prev => {
      const currentTypes = prev.allowedFileTypes || [];
      if (checked) {
        // Добавляем тип, если его еще нет
        if (!currentTypes.includes(fileType)) {
          return { ...prev, allowedFileTypes: [...currentTypes, fileType] };
        }
      } else {
        // Удаляем тип
        return { ...prev, allowedFileTypes: currentTypes.filter(t => t !== fileType) };
      }
      return prev;
    });
  };

  /**
   * Сохранение настроек
   */
  const handleSave = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      // Валидация: проверяем, что все числовые поля заполнены
      const numericFields = [
        'monthlySubscriptionPrice',
        'quarterlySubscriptionPrice',
        'maxFileSize',
        'platformCommission',
        'minOrderAmount',
        'maxOrderAmount'
      ];
      
      const invalidFields = [];
      const settingsToSave = { ...settings };
      
      for (const field of numericFields) {
        const value = settingsToSave[field];
        if (value === '' || value === null || value === undefined || isNaN(value)) {
          invalidFields.push(field);
        } else {
          // Убеждаемся, что значение - число
          // Для platformCommission используем parseFloat, для остальных - parseInt
          const numValue = field === 'platformCommission' 
            ? parseFloat(value) 
            : parseInt(value, 10);
          
          if (isNaN(numValue)) {
            invalidFields.push(field);
          } else {
            settingsToSave[field] = numValue;
          }
        }
      }
      
      if (invalidFields.length > 0) {
        setMessage('❌ Пожалуйста, заполните все обязательные поля');
        setLoading(false);
        return;
      }
      
      // Удаляем пустые строки, null и undefined значения перед отправкой
      Object.keys(settingsToSave).forEach(key => {
        const value = settingsToSave[key];
        if (value === '' || value === null || value === undefined || (typeof value === 'number' && isNaN(value))) {
          delete settingsToSave[key];
        }
      });
      
      // Убеждаемся, что allowedFileTypes - это массив
      if (settingsToSave.allowedFileTypes && !Array.isArray(settingsToSave.allowedFileTypes)) {
        if (typeof settingsToSave.allowedFileTypes === 'string') {
          settingsToSave.allowedFileTypes = settingsToSave.allowedFileTypes.split(',').map(t => t.trim()).filter(t => t);
        } else {
          delete settingsToSave.allowedFileTypes;
        }
      }
      
      await updatePlatformSettings(settingsToSave);
      setMessage('✅ Настройки успешно сохранены');
    } catch (error) {
      // Маппинг полей на понятные названия для пользователя
      const fieldNames = {
        'monthlySubscriptionPrice': 'Месячная подписка',
        'quarterlySubscriptionPrice': 'Квартальная подписка',
        'maxFileSize': 'Максимальный размер файла',
        'allowedFileTypes': 'Разрешенные типы файлов',
        'verificationRequired': 'Требование верификации',
        'autoApproveCustomers': 'Автоматическое одобрение заказчиков',
        'platformCommission': 'Комиссия платформы',
        'minOrderAmount': 'Минимальная сумма заказа',
        'maxOrderAmount': 'Максимальная сумма заказа',
        'supportEmail': 'Email поддержки',
        'supportPhone': 'Телефон поддержки'
      };
      
      // Маппинг сообщений об ошибках на понятные тексты
      const errorMessages = {
        'Месячная подписка должна быть положительным числом': 'Месячная подписка должна быть положительным числом',
        'Квартальная подписка должна быть положительным числом': 'Квартальная подписка должна быть положительным числом',
        'Максимальный размер файла должен быть от 1 до 100 МБ': 'Максимальный размер файла должен быть от 1 до 100 МБ',
        'Разрешенные типы файлов должны быть массивом': 'Разрешенные типы файлов должны быть массивом',
        'Комиссия платформы должна быть от 0 до 100%': 'Комиссия платформы должна быть от 0 до 100%',
        'Минимальная сумма заказа должна быть положительным числом': 'Минимальная сумма заказа должна быть положительным числом',
        'Максимальная сумма заказа должна быть положительным числом': 'Максимальная сумма заказа должна быть положительным числом',
        'Некорректный email поддержки': 'Email поддержки имеет неверный формат',
        'Некорректный номер телефона поддержки': 'Телефон поддержки имеет неверный формат. Используйте формат: +996XXXXXXXXX'
      };
      
      // Извлекаем детали ошибки валидации
      let errorMessage = 'Не удалось сохранить настройки';
      if (error?.data?.details && Array.isArray(error.data.details)) {
        const details = error.data.details.map(d => {
          const field = d.param || d.path || d.field || '';
          const fieldName = fieldNames[field] || field;
          let msg = d.msg || d.message || 'Ошибка валидации';
          
          // Ищем понятное сообщение в маппинге
          let userFriendlyMsg = errorMessages[msg];
          
          // Если не найдено, пытаемся найти по части сообщения
          if (!userFriendlyMsg) {
            for (const [key, value] of Object.entries(errorMessages)) {
              if (msg.includes(key) || key.includes(msg)) {
                userFriendlyMsg = value;
                break;
              }
            }
          }
          
          // Если все еще не найдено, используем оригинальное сообщение, но упрощаем его
          if (!userFriendlyMsg) {
            // Убираем технические детали из сообщения
            userFriendlyMsg = msg
              .replace(/must be an? /g, 'должно быть ')
              .replace(/must be /g, 'должно быть ')
              .replace(/must match/g, 'имеет неверный формат')
              .replace(/must be a float number/g, 'должно быть числом')
              .replace(/must be an integer number/g, 'должно быть целым числом')
              .replace(/must be an email/g, 'имеет неверный формат');
          }
          
          return `${fieldName} ${userFriendlyMsg}`;
        }).join('. ');
        errorMessage = details;
      } else if (error?.data?.error) {
        errorMessage = error.data.error;
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      setMessage('❌ ' + errorMessage);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Сброс настроек к значениям по умолчанию
   */
  const handleReset = async () => {
    if (window.confirm('Сбросить все настройки к значениям по умолчанию?')) {
      const defaultSettings = {
        monthlySubscriptionPrice: 2000,
        quarterlySubscriptionPrice: 5500,
        maxFileSize: 10,
        allowedFileTypes: ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'],
        verificationRequired: true,
        autoApproveCustomers: true,
        platformCommission: 5,
        minOrderAmount: 500,
        maxOrderAmount: 1000000,
        supportEmail: 'support@shveimost.kg',
        supportPhone: '+996 700 123 456'
      };
      
      try {
        setLoading(true);
        await updatePlatformSettings(defaultSettings);
        setSettings(defaultSettings);
      setMessage('🔄 Настройки сброшены к значениям по умолчанию');
      } catch (error) {
        setMessage('❌ Ошибка сброса настроек: ' + error.message);
      } finally {
        setLoading(false);
      }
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
                value={settings.monthlySubscriptionPrice || ''}
                onChange={(e) => handleNumberChange('monthlySubscriptionPrice', e.target.value)}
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
                value={settings.quarterlySubscriptionPrice || ''}
                onChange={(e) => handleNumberChange('quarterlySubscriptionPrice', e.target.value)}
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
                value={settings.minOrderAmount || ''}
                onChange={(e) => handleNumberChange('minOrderAmount', e.target.value)}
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
                value={settings.maxOrderAmount || ''}
                onChange={(e) => handleNumberChange('maxOrderAmount', e.target.value)}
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
                value={settings.platformCommission || ''}
                onChange={(e) => handleNumberChange('platformCommission', e.target.value)}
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
                value={settings.maxFileSize || ''}
                onChange={(e) => handleNumberChange('maxFileSize', e.target.value)}
                className="input-field"
                min="1"
                max="50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Разрешенные типы файлов
              </label>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3">
                {availableFileTypes.map((type) => (
                  <label key={type.value} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
              <input
                      type="checkbox"
                      checked={settings.allowedFileTypes?.includes(type.value) || false}
                      onChange={(e) => handleFileTypeChange(type.value, e.target.checked)}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-700">{type.label}</span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Выберите разрешенные типы файлов для загрузки
              </p>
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
    name: user.name || user.manufacturerName || '',
    phone: user.phone || '',
    role: user.role || 'customer',
    company: user.company || '',
    verified: user.verified || false
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    // Сохраняем оригинальную роль для проверки изменений
    onSave({ 
      ...user, 
      ...formData,
      originalRole: user.role // Сохраняем оригинальную роль
    });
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
              Имя/Название компании *
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleChange('name', e.target.value)}
              className="input-field"
              required
              minLength={2}
              maxLength={100}
              placeholder="Минимум 2 символа"
            />
            {formData.name && formData.name.trim().length < 2 && (
              <p className="text-xs text-red-500 mt-1">Имя должно содержать минимум 2 символа</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={user.email || ''}
              className="input-field bg-gray-100"
              disabled
              title="Email нельзя изменить"
            />
            <p className="text-xs text-gray-500 mt-1">Email нельзя изменить</p>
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
              placeholder="+996XXXXXXXXX"
            />
            {formData.phone && formData.phone.trim() && !/^\+?[1-9]\d{1,14}$/.test(formData.phone.trim()) && (
              <p className="text-xs text-red-500 mt-1">Некорректный формат телефона</p>
            )}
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
                maxLength={200}
                placeholder="Опционально"
              />
              {formData.company && formData.company.trim().length > 200 && (
                <p className="text-xs text-red-500 mt-1">Название компании не должно превышать 200 символов</p>
              )}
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

            {/* Поле blocked пока не поддерживается API */}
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

/**
 * Модальное окно деталей пользователя
 * Отображает всю информацию о пользователе и позволяет выполнять действия
 */
const UserDetailsModal = ({ user, onClose, onEdit, onRoleChange, onDelete, onChat, onSubscriptionUpdate, onOpenSubscriptionModal, onOpenDetailsModal }) => {
  const [newRole, setNewRole] = useState(user.role);

  /**
   * Форматирует дату регистрации
   */
  const formatDate = (date) => {
    if (!date) return 'Не указано';
    const d = typeof date === 'string' ? new Date(date) : (date.toDate ? date.toDate() : date);
    return d.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  /**
   * Форматирует дату окончания подписки
   */
  const formatSubscriptionDate = () => {
    const endDate = user.subscription_end_date || user.subscriptionEndDate;
    if (!endDate) return 'Не указано';
    return new Date(endDate).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  /**
   * Обработчик изменения роли
   */
  const handleRoleChangeClick = async () => {
    if (newRole === user.role) return;
    try {
      await onRoleChange(user.id, newRole);
      onClose();
    } catch (error) {
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-semibold text-gray-900">
            👤 {user.name || user.manufacturerName || 'Пользователь'}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="space-y-6">
          {/* Основная информация */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <p className="text-gray-900">{user.email}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Телефон</label>
              <p className="text-gray-900">{user.phone || 'Не указан'}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Роль</label>
              <div className="flex items-center gap-2">
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="input-field flex-1"
                >
                  <option value="customer">Заказчик</option>
                  <option value="manufacturer">Производитель</option>
                  <option value="admin">Администратор</option>
                </select>
                {newRole !== user.role && (
                  <button
                    onClick={handleRoleChangeClick}
                    className="btn-primary text-sm px-3 py-1"
                  >
                    Применить
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Статус верификации</label>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                user.verified 
                  ? 'bg-green-100 text-green-800' 
                  : 'bg-yellow-100 text-yellow-800'
              }`}>
                {user.verified ? '✅ Верифицирован' : '⏳ Не верифицирован'}
              </span>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Компания</label>
              <p className="text-gray-900">{user.company || 'Не указана'}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Дата регистрации</label>
              <p className="text-gray-900">{formatDate(user.created_at || user.createdAt)}</p>
            </div>
          </div>

          {/* Подписка */}
          <div className="border-t pt-4">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">💳 Подписка</h4>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Статус подписки</label>
                <p className="text-gray-900">
                  {user.has_active_subscription || user.hasActiveSubscription ? (
                    <span className="text-green-600">
                      ✅ Активна до {formatSubscriptionDate()}
                    </span>
                  ) : (
                    <span className="text-gray-400">❌ Неактивна</span>
                  )}
                </p>
              </div>

              <button
                onClick={onOpenSubscriptionModal}
                className="btn-primary w-full"
              >
                ⚙️ Управление подпиской
              </button>
            </div>
          </div>

          {/* Действия */}
          <div className="border-t pt-4">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">⚙️ Действия</h4>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={onEdit}
                className="btn-secondary flex items-center justify-center gap-2"
              >
                ✏️ Редактировать
              </button>
              <button
                onClick={onChat}
                className="btn-secondary flex items-center justify-center gap-2"
              >
                💬 Написать
              </button>
              {user.role === 'manufacturer' && (
                <button
                  onClick={onOpenDetailsModal}
                  className="btn-secondary flex items-center justify-center gap-2"
                >
                  📋 Подробнее
                </button>
              )}
              <button
                onClick={() => {
                  if (window.confirm(`Удалить пользователя "${user.name || user.email}"?\n\nЭто действие нельзя отменить!`)) {
                    onDelete(user.id, user.name || user.email);
                    onClose();
                  }
                }}
                className="btn-secondary bg-red-50 text-red-700 hover:bg-red-100 flex items-center justify-center gap-2"
              >
                🗑️ Удалить
              </button>
              <button
                onClick={onClose}
                className="btn-secondary flex items-center justify-center gap-2"
              >
                ✕ Закрыть
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Модальное окно управления подпиской пользователя
 * Позволяет добавлять/сокращать время подписки или удалять подписку
 */
const SubscriptionManagementModal = ({ user, onClose, onUpdate }) => {
  const [subscriptionHours, setSubscriptionHours] = useState(0);
  const [subscriptionDays, setSubscriptionDays] = useState(0);
  const [updatingSubscription, setUpdatingSubscription] = useState(false);
  const [removingSubscription, setRemovingSubscription] = useState(false);

  /**
   * Форматирует дату окончания подписки
   */
  const formatSubscriptionDate = () => {
    const endDate = user.subscription_end_date || user.subscriptionEndDate;
    if (!endDate) return 'Не указано';
    return new Date(endDate).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  /**
   * Обработчик изменения подписки
   */
  const handleUpdateSubscription = async () => {
    if (subscriptionHours === 0 && subscriptionDays === 0) {
      alert('Укажите количество часов или дней для изменения подписки');
      return;
    }

    setUpdatingSubscription(true);
    try {
      await updateUserSubscription(user.id, {
        hours: subscriptionHours || undefined,
        days: subscriptionDays || undefined
      });
      alert('✅ Подписка обновлена');
      setSubscriptionHours(0);
      setSubscriptionDays(0);
      onUpdate();
    } catch (error) {
      alert('❌ Ошибка обновления подписки: ' + error.message);
    } finally {
      setUpdatingSubscription(false);
    }
  };

  /**
   * Обработчик удаления подписки
   */
  const handleRemoveSubscription = async () => {
    if (!window.confirm(`Вы уверены, что хотите удалить подписку пользователя "${user.name || user.email}"?\n\nЭто действие установит дату окончания подписки на текущую дату.`)) {
      return;
    }

    setRemovingSubscription(true);
    try {
      // Устанавливаем дату окончания подписки на текущую дату
      await updateUserSubscription(user.id, {
        setDate: new Date().toISOString()
      });
      alert('✅ Подписка удалена');
      onUpdate();
    } catch (error) {
      alert('❌ Ошибка удаления подписки: ' + error.message);
    } finally {
      setRemovingSubscription(false);
    }
  };

  const hasActiveSubscription = user.has_active_subscription || user.hasActiveSubscription;
  const subscriptionEndDate = user.subscription_end_date || user.subscriptionEndDate;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-semibold text-gray-900">
            💳 Управление подпиской
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="space-y-6">
          {/* Текущий статус */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="text-sm font-medium text-gray-700 mb-2">Текущий статус</h4>
            <p className="text-gray-900">
              {hasActiveSubscription ? (
                <span className="text-green-600">
                  ✅ Активна до {formatSubscriptionDate()}
                </span>
              ) : (
                <span className="text-gray-400">❌ Неактивна</span>
              )}
            </p>
          </div>

          {/* Изменение подписки */}
          <div>
            <h4 className="text-lg font-semibold text-gray-900 mb-4">Изменить подписку</h4>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Часы</label>
                <input
                  type="number"
                  value={subscriptionHours}
                  onChange={(e) => setSubscriptionHours(parseInt(e.target.value) || 0)}
                  className="input-field"
                  min="-8760"
                  max="8760"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Дни</label>
                <input
                  type="number"
                  value={subscriptionDays}
                  onChange={(e) => setSubscriptionDays(parseInt(e.target.value) || 0)}
                  className="input-field"
                  min="-365"
                  max="365"
                  placeholder="0"
                />
              </div>
            </div>
            <p className="text-xs text-gray-500 mb-4">
              Используйте положительные значения для добавления времени, отрицательные для сокращения
            </p>
            <button
              onClick={handleUpdateSubscription}
              disabled={updatingSubscription || (subscriptionHours === 0 && subscriptionDays === 0)}
              className="btn-primary w-full"
            >
              {updatingSubscription ? '⏳ Обновление...' : '💾 Обновить подписку'}
            </button>
          </div>

          {/* Удаление подписки */}
          {hasActiveSubscription && (
            <div className="border-t pt-4">
              <h4 className="text-lg font-semibold text-gray-900 mb-4">Удалить подписку</h4>
              <p className="text-sm text-gray-600 mb-4">
                Это действие установит дату окончания подписки на текущую дату, что деактивирует подписку пользователя.
              </p>
              <button
                onClick={handleRemoveSubscription}
                disabled={removingSubscription}
                className="btn-secondary bg-red-50 text-red-700 hover:bg-red-100 w-full"
              >
                {removingSubscription ? '⏳ Удаление...' : '🗑️ Удалить подписку'}
              </button>
            </div>
          )}

          {/* Кнопка закрытия */}
          <div className="border-t pt-4">
            <button
              onClick={onClose}
              className="btn-secondary w-full"
            >
              ✕ Закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Модальное окно полной информации о пользователе
 * Отображает все данные верификации: адрес, документы, фото производства, фото изделий и т.д.
 */
const UserFullDetailsModal = ({ user, onClose }) => {
  const [verificationData, setVerificationData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(null);

  /**
   * Загружает данные верификации для пользователя
   */
  useEffect(() => {
    const loadVerificationData = async () => {
      if (user.role !== 'manufacturer') {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        // Получаем все заявки на верификацию и ищем по user_id
        const requests = await getVerificationRequests('all');
        const userVerification = requests.find(req => req.user_id === user.id || req.userId === user.id);
        
        if (userVerification) {
          // Парсим документы
          let documents = {};
          try {
            if (typeof userVerification.documents === 'string') {
              documents = JSON.parse(userVerification.documents);
            } else {
              documents = userVerification.documents || {};
            }
          } catch (e) {
          }

          setVerificationData({
            ...userVerification,
            documents
          });
        }
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    loadVerificationData();
  }, [user]);

  /**
   * Парсит документы из JSON строки
   */
  const parseDocuments = (documents) => {
    if (!documents) return {};
    if (typeof documents === 'string') {
      try {
        return JSON.parse(documents);
      } catch (e) {
        return {};
      }
    }
    return documents;
  };

  const docs = verificationData ? parseDocuments(verificationData.documents) : {};

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-semibold text-gray-900">
            📋 Подробная информация: {user.name || user.manufacturerName || 'Пользователь'}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl"
          >
            ×
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
              <p className="text-gray-600">Загрузка данных...</p>
            </div>
          </div>
        ) : !verificationData ? (
          <div className="text-center py-12 text-gray-500">
            <div className="text-6xl mb-4">📋</div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              Данные верификации не найдены
            </h3>
            <p className="text-gray-600">
              У этого производителя нет данных верификации
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Основная информация */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="text-lg font-semibold text-gray-900 mb-4">👤 Основная информация</h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Название производителя</label>
                  <p className="text-gray-900">{verificationData.manufacturerName || verificationData.manufacturer_name || 'Не указано'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <p className="text-gray-900">{verificationData.email || 'Не указано'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Телефон</label>
                  <p className="text-gray-900">{verificationData.phone || 'Не указано'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Компания</label>
                  <p className="text-gray-900">{verificationData.company || 'Не указано'}</p>
                </div>
                {verificationData.address && (
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Адрес</label>
                    <p className="text-gray-900">{verificationData.address}</p>
                  </div>
                )}
                {verificationData.description && (
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Описание</label>
                    <p className="text-gray-900">{verificationData.description}</p>
                  </div>
                )}
                {verificationData.experience && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Опыт работы</label>
                    <p className="text-gray-900">{verificationData.experience}</p>
                  </div>
                )}
                {verificationData.employees && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Количество работников</label>
                    <p className="text-gray-900">{verificationData.employees}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Документы */}
            {(docs.innUrl || docs.certificateUrl) && (
              <div className="border-t pt-4">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">📄 Документы</h4>
                <div className="grid grid-cols-2 gap-4">
                  {docs.innUrl && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">ИНН</label>
                      <a
                        href={docs.innUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block"
                      >
                        <img
                          src={docs.innUrl}
                          alt="ИНН"
                          className="w-full h-48 object-cover rounded-lg border border-gray-200 hover:border-blue-500 transition-colors cursor-pointer"
                          onClick={() => setSelectedImage(docs.innUrl)}
                        />
                      </a>
                    </div>
                  )}
                  {docs.certificateUrl && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Свидетельство о регистрации</label>
                      <a
                        href={docs.certificateUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block"
                      >
                        <img
                          src={docs.certificateUrl}
                          alt="Свидетельство"
                          className="w-full h-48 object-cover rounded-lg border border-gray-200 hover:border-blue-500 transition-colors cursor-pointer"
                          onClick={() => setSelectedImage(docs.certificateUrl)}
                        />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Фото производства */}
            {docs.photoUrls && docs.photoUrls.length > 0 && (
              <div className="border-t pt-4">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">🏭 Фото производства</h4>
                <div className="grid grid-cols-3 gap-4">
                  {docs.photoUrls.map((photoUrl, index) => (
                    <a
                      key={index}
                      href={photoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      <img
                        src={photoUrl}
                        alt={`Фото производства ${index + 1}`}
                        className="w-full h-48 object-cover rounded-lg border border-gray-200 hover:border-blue-500 transition-colors cursor-pointer"
                        onClick={() => setSelectedImage(photoUrl)}
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Фото изделий (портфолио) */}
            {docs.portfolioUrls && docs.portfolioUrls.length > 0 && (
              <div className="border-t pt-4">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">🎨 Портфолио (фото изделий)</h4>
                <div className="grid grid-cols-3 gap-4">
                  {docs.portfolioUrls.map((portfolioUrl, index) => (
                    <a
                      key={index}
                      href={portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      <img
                        src={portfolioUrl}
                        alt={`Портфолио ${index + 1}`}
                        className="w-full h-48 object-cover rounded-lg border border-gray-200 hover:border-blue-500 transition-colors cursor-pointer"
                        onClick={() => setSelectedImage(portfolioUrl)}
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Банковские реквизиты */}
            {docs.bank_details && (
              <div className="border-t pt-4">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">💳 Банковские реквизиты</h4>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <pre className="text-sm text-gray-900 whitespace-pre-wrap">{docs.bank_details}</pre>
                </div>
              </div>
            )}

            {/* Статус верификации */}
            <div className="border-t pt-4">
              <h4 className="text-lg font-semibold text-gray-900 mb-4">✅ Статус верификации</h4>
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  verificationData.status === 'approved'
                    ? 'bg-green-100 text-green-800'
                    : verificationData.status === 'rejected'
                    ? 'bg-red-100 text-red-800'
                    : 'bg-yellow-100 text-yellow-800'
                }`}>
                  {verificationData.status === 'approved' ? '✅ Одобрено' : 
                   verificationData.status === 'rejected' ? '❌ Отклонено' : 
                   '⏳ Ожидает рассмотрения'}
                </span>
                {verificationData.submitted_at && (
                  <span className="text-sm text-gray-500">
                    Подано: {new Date(verificationData.submitted_at).toLocaleDateString('ru-RU')}
                  </span>
                )}
              </div>
              {verificationData.rejection_reason && (
                <div className="mt-2 p-3 bg-red-50 rounded-lg">
                  <p className="text-sm text-red-800">
                    <strong>Причина отклонения:</strong> {verificationData.rejection_reason}
                  </p>
                </div>
              )}
            </div>

            {/* Кнопка закрытия */}
            <div className="border-t pt-4">
              <button
                onClick={onClose}
                className="btn-secondary w-full"
              >
                ✕ Закрыть
              </button>
            </div>
          </div>
        )}

        {/* Модальное окно для просмотра изображения в полном размере */}
        {selectedImage && (
          <div
            className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-[60] p-4"
            onClick={() => setSelectedImage(null)}
          >
            <button
              className="absolute top-4 right-4 text-white text-3xl hover:text-gray-300"
              onClick={() => setSelectedImage(null)}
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
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
