import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { getCustomerOrders, getStatusText, getStatusStyles, updateOrder } from '../services/orderService';
import CreateOrderForm from './CreateOrderForm';
import ChatModal from './ChatModal';
import EditOrderModal from './EditOrderModal';
import ResponsesModal from './ResponsesModal';

/**
 * Дашборд для заказчиков (покупателей, продавцов WB)
 * Основные функции:
 * - Просмотр активных и завершенных заказов
 * - Создание новых заказов на пошив
 * - Поиск и просмотр верифицированных производителей
 * - Статистика по заказам и тратам
 */
const CustomerDashboard = () => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState('');
  const [chatModal, setChatModal] = useState({ isOpen: false, order: null });
  const [editModal, setEditModal] = useState({ isOpen: false, order: null });
  const [responsesModal, setResponsesModal] = useState({ isOpen: false, order: null });

  // Загружаем заказы при монтировании компонента
  useEffect(() => {
    loadOrders();
  }, [currentUser]);

  /**
   * Загружает заказы пользователя из Firestore
   */
  const loadOrders = async () => {
    if (!currentUser?.uid) return;
    
    try {
      setLoading(true);
      const customerOrders = await getCustomerOrders(currentUser.uid);
      setOrders(customerOrders);
    } catch (error) {
      console.error('Ошибка загрузки заказов:', error);
    } finally {
      setLoading(false);
    }
  };

  // Вычисляем статистику на основе реальных данных
  const stats = {
    activeOrders: orders.filter(o => o.status === 'open' || o.status === 'in_progress').length,
    completedOrders: orders.filter(o => o.status === 'completed').length,
    totalSpent: orders
      .filter(o => o.status === 'completed' && o.selectedResponse?.proposedPrice)
      .reduce((sum, o) => sum + o.selectedResponse.proposedPrice, 0)
  };

  return (
    <div>
      {/* Welcome Section */}
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          Добро пожаловать, {currentUser?.name}!
        </h2>
        <p className="text-gray-600">
          Управляйте своими заказами на пошив одежды
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="card">
          <div className="flex items-center">
            <div className="text-3xl mr-4">📋</div>
            <div>
              <p className="text-sm font-medium text-gray-600">Активные заказы</p>
              <p className="text-2xl font-bold text-gray-900">{stats.activeOrders}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="text-3xl mr-4">✅</div>
            <div>
              <p className="text-sm font-medium text-gray-600">Выполнено заказов</p>
              <p className="text-2xl font-bold text-gray-900">{stats.completedOrders}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="text-3xl mr-4">💰</div>
            <div>
              <p className="text-sm font-medium text-gray-600">Общая сумма</p>
              <p className="text-2xl font-bold text-gray-900">{stats.totalSpent.toLocaleString()} сом</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'orders', name: 'Мои заказы', icon: '📋' },
            { id: 'messages', name: 'Сообщения', icon: '💬' },
            { id: 'create', name: 'Создать заказ', icon: '➕' },
            { id: 'manufacturers', name: 'Производители', icon: '🏭' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm flex items-center transition duration-200`}
            >
              <span className="mr-2">{tab.icon}</span>
              {tab.name}
            </button>
          ))}
        </nav>
      </div>

      {/* Сообщение об успехе */}
      {successMessage && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
          <div className="flex items-center">
            <div className="text-green-600 text-xl mr-3">✅</div>
            <div>
              <h3 className="text-lg font-medium text-green-800">Успешно!</h3>
              <p className="text-green-700 mt-1">{successMessage}</p>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content */}
      <div>
        {activeTab === 'orders' && (
          <OrdersList 
            orders={orders} 
            loading={loading} 
            onRefresh={loadOrders}
            onOpenChat={(order) => setChatModal({ isOpen: true, order })}
            onEditOrder={(order) => setEditModal({ isOpen: true, order })}
            onViewResponses={(order) => setResponsesModal({ isOpen: true, order })}
          />
        )}
        {activeTab === 'messages' && (
          <Messages 
            orders={orders}
            loading={loading}
            onOpenChat={(order) => setChatModal({ isOpen: true, order })}
          />
        )}
        {activeTab === 'create' && (
          <CreateOrderForm 
            onSuccess={(message) => {
              setSuccessMessage(message);
              setActiveTab('orders');
              loadOrders();
              // Убираем сообщение через 10 секунд
              setTimeout(() => setSuccessMessage(''), 10000);
            }}
          />
        )}
        {activeTab === 'manufacturers' && <ManufacturersList />}
      </div>

      {/* Модальное окно чата */}
      <ChatModal
        isOpen={chatModal.isOpen}
        onClose={() => setChatModal({ isOpen: false, order: null })}
        orderId={chatModal.order?.id}
        orderData={chatModal.order}
      />

      {/* Модальное окно редактирования заказа */}
      {editModal.isOpen && editModal.order && (
        <EditOrderModal
          isOpen={editModal.isOpen}
          onClose={() => setEditModal({ isOpen: false, order: null })}
          order={editModal.order}
          onSuccess={() => {
            loadOrders();
            setEditModal({ isOpen: false, order: null });
          }}
        />
      )}

      {/* Модальное окно просмотра откликов */}
      {responsesModal.isOpen && responsesModal.order && (
        <ResponsesModal
          isOpen={responsesModal.isOpen}
          onClose={() => setResponsesModal({ isOpen: false, order: null })}
          order={responsesModal.order}
          onSuccess={() => {
            loadOrders();
            setResponsesModal({ isOpen: false, order: null });
          }}
          onOpenChat={(order) => {
            setResponsesModal({ isOpen: false, order: null });
            setChatModal({ isOpen: true, order });
          }}
        />
      )}
    </div>
  );
};

/**
 * Компонент списка заказов для заказчика
 * Отображает все заказы пользователя с их статусами, ценами и сроками
 * Интегрирован с реальной системой заказов из Firestore
 * @param {Array} orders - Список заказов пользователя
 * @param {boolean} loading - Состояние загрузки
 * @param {Function} onRefresh - Функция обновления списка
 * @param {Function} onOpenChat - Функция открытия чата
 */
const OrdersList = ({ orders, loading, onRefresh, onOpenChat, onEditOrder, onViewResponses }) => {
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

  if (orders.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-6xl mb-4">📋</div>
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Пока нет заказов</h3>
        <p className="text-gray-600 mb-4">
          Создайте ваш первый заказ, чтобы найти производителя
        </p>
        <button onClick={onRefresh} className="btn-secondary">
          🔄 Обновить
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-900">
          Мои заказы ({orders.length})
        </h3>
        <button onClick={onRefresh} className="btn-secondary text-sm">
          🔄 Обновить
        </button>
      </div>

      {orders.map((order) => (
        <div key={order.id} className="card hover:shadow-lg transition duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h3 className="text-base sm:text-lg font-semibold text-gray-900">{order.title}</h3>
                {order.priority === 'high' && (
                  <span className="px-2 py-1 bg-red-100 text-red-600 text-xs rounded-full whitespace-nowrap">
                    ⚡ Срочно
                  </span>
                )}
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4 text-xs sm:text-sm text-gray-600 mb-2">
                <p><strong>Количество:</strong> {order.quantity} шт.</p>
                <p><strong>Категория:</strong> {order.category}</p>
                <p><strong>Регион:</strong> {order.region}</p>
                <p><strong>Срок:</strong> {order.deadline}</p>
              </div>

              {order.selectedManufacturerName && (
                <p className="text-xs sm:text-sm text-gray-600 mb-2">
                  <strong>Производитель:</strong> {order.selectedManufacturerName}
                </p>
              )}

              <p className="text-xs sm:text-sm text-gray-600">
                <strong>Откликов:</strong> {order.responseCount}
              </p>
            </div>
            
            <div className="flex flex-col items-end space-y-2">
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusStyles(order.status)}`}>
                {getStatusText(order.status)}
              </span>
              
              {order.selectedResponse?.proposedPrice && (
                <span className="text-lg font-bold text-gray-900">
                  {order.selectedResponse.proposedPrice.toLocaleString()} сом
                </span>
              )}
              
              {order.budget && !order.selectedResponse && (
                <span className="text-sm text-gray-500">
                  Бюджет: {order.budget.toLocaleString()} сом
                </span>
              )}
              
              <div className="flex flex-col space-y-2">
                {/* Показываем кнопку чата только если есть выбранный производитель */}
                {order.selectedManufacturerId && (
                  <button 
                    onClick={() => onOpenChat(order)}
                    className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm"
                  >
                    💬 Открыть чат
                  </button>
                )}
                {/* Показываем кнопку редактирования только для открытых заказов */}
                {order.status === 'open' && onEditOrder && (
                  <button 
                    onClick={() => onEditOrder(order)}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm"
                  >
                    ✏️ Редактировать
                  </button>
                )}
                {/* Показываем кнопку откликов только для заказов с откликами */}
                {order.responseCount > 0 && onViewResponses && (
                  <button 
                    onClick={() => onViewResponses(order)}
                    className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm"
                  >
                    📩 Отклики ({order.responseCount})
                  </button>
                )}
                <button className="btn-primary text-sm">
                  📋 Подробнее
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

// CreateOrder компонент перенесен в отдельный файл CreateOrderForm.js

/**
 * Компонент списка верифицированных производителей
 * Показывает каталог доступных швейных цехов с их:
 * - Рейтингами и отзывами
 * - Специализацией
 * - Количеством выполненных заказов
 * Позволяет связаться с производителем или посмотреть детальный профиль
 */
const ManufacturersList = () => {
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadManufacturers();
  }, []);

  const loadManufacturers = async () => {
    try {
      setLoading(true);
      const { getAllUsers } = await import('../services/userService');
      const users = await getAllUsers('manufacturer');
      // Фильтруем только верифицированных производителей
      const verifiedManufacturers = users.filter(u => u.verified || u.isVerified);
      setManufacturers(verifiedManufacturers);
    } catch (error) {
      console.error('Ошибка загрузки производителей:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка производителей...</p>
        </div>
      </div>
    );
  }

  if (manufacturers.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-6xl mb-4">🏭</div>
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Нет верифицированных производителей</h3>
        <p className="text-gray-600">
          Производители появятся после верификации администратором
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">
        Верифицированные производители ({manufacturers.length})
      </h3>
      
      {manufacturers.map((manufacturer) => (
        <div key={manufacturer.id} className="card hover:shadow-lg transition duration-200">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="flex items-center mb-2">
                <h3 className="text-lg font-semibold text-gray-900">
                  {manufacturer.name || manufacturer.company || 'Без названия'}
                </h3>
                {(manufacturer.verified || manufacturer.isVerified) && (
                  <span className="ml-2 text-green-600" title="Верифицирован">✅</span>
                )}
              </div>
              
              {manufacturer.company && manufacturer.name !== manufacturer.company && (
                <p className="text-gray-600 mb-2">🏢 {manufacturer.company}</p>
              )}
              
              <p className="text-sm text-gray-500 mb-2">📧 {manufacturer.email}</p>
              
              {manufacturer.phone && (
                <p className="text-sm text-gray-500 mb-2">📞 {manufacturer.phone}</p>
              )}
              
              <div className="flex items-center space-x-4 text-xs text-gray-500">
                {manufacturer.hasActiveSubscription && (
                  <span className="text-green-600">💳 Активная подписка</span>
                )}
                <span>📅 Зарегистрирован: {manufacturer.createdAt}</span>
              </div>
            </div>
            
            <div className="flex flex-col space-y-2">
              <div className="text-sm text-gray-500 text-center px-4 py-2 bg-gray-50 rounded-lg">
                💡 Напишите производителю через отклик на заказ
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Компонент вкладки сообщений
 * Показывает список чатов по активным заказам
 */
const Messages = ({ orders, loading, onOpenChat }) => {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка сообщений...</p>
        </div>
      </div>
    );
  }

  // Фильтруем только заказы где выбран производитель (есть чат)
  const ordersWithChat = orders.filter(order => order.selectedManufacturerId);

  if (ordersWithChat.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-6xl mb-4">💬</div>
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Нет активных чатов</h3>
        <p className="text-gray-600">
          Чаты появятся когда вы выберете производителя для заказа
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-xl font-semibold text-gray-900 mb-4">💬 Активные чаты</h3>
      
      {ordersWithChat.map(order => (
        <div key={order.id} className="card hover:shadow-lg transition-shadow cursor-pointer" onClick={() => onOpenChat(order)}>
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="flex items-center mb-2">
                <h4 className="text-lg font-semibold text-gray-900 mr-2">{order.title}</h4>
                <span className={`text-xs px-2 py-1 rounded-full ${getStatusStyles(order.status)}`}>
                  {getStatusText(order.status)}
                </span>
              </div>
              <p className="text-sm text-gray-600 mb-1">👤 Производитель: {order.selectedManufacturerName}</p>
              <p className="text-sm text-gray-500">📅 Создан: {order.createdAt}</p>
            </div>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onOpenChat(order);
              }}
              className="btn-primary ml-4"
            >
              💬 Открыть чат
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default CustomerDashboard;
