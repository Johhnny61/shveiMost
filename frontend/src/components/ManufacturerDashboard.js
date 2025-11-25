import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { 
  getAvailableOrders, 
  getManufacturerOrders, 
  submitOrderResponse,
  updateOrderResponse,
  getStatusText,
  getStatusStyles,
  PRODUCTION_STATUSES,
  getProductionStatusText,
  updateProductionStatus
} from '../services/orderService';
import { getMyPaymentRequests } from '../services/userService';
import { getMyVerificationRequest } from '../services/userService';
import { useDialog } from '../contexts/DialogContext';
import { useNavigate } from 'react-router-dom';
import SubscriptionPayment from './SubscriptionPayment';
import VerificationForm from './VerificationForm';
import ChatModal from './ChatModal';
import ManufacturerProfile from './ManufacturerProfile';

/**
 * Дашборд для производителей (швейных цехов)
 * Основные функции:
 * - Лента доступных заказов (только для верифицированных с подпиской)
 * - Управление собственными заказами и их статусами
 * - Процесс верификации и загрузка документов
 * - Управление профилем цеха
 * - Система контроля доступа (верификация + подписка)
 */
const ManufacturerDashboard = () => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('orders');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [availableOrders, setAvailableOrders] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [chatModal, setChatModal] = useState({ isOpen: false, order: null });
  const [showVerificationForm, setShowVerificationForm] = useState(false);
  const [responseModal, setResponseModal] = useState({ isOpen: false, order: null });
  const [profileSection, setProfileSection] = useState('info');
  const [hasPendingPayment, setHasPendingPayment] = useState(false);
  const [hasPendingVerification, setHasPendingVerification] = useState(false);
  
  // Проверяем статус верификации и подписки
  const isVerified = currentUser?.verified || currentUser?.isVerified || currentUser?.role?.includes('tester');
  // Для проверки собственного статуса не передаем userId (используется маршрут без параметра)
  const hasActiveSubscription = currentUser?.has_active_subscription || currentUser?.hasActiveSubscription || false;
  const canAccessOrders = isVerified && hasActiveSubscription;

  // Проверяем наличие pending заявок
  useEffect(() => {
    const checkPendingRequests = async () => {
      try {
        // Проверяем pending заявку на оплату
        const paymentRequests = await getMyPaymentRequests();
        const pendingPayment = paymentRequests?.find(req => req.status === 'pending');
        setHasPendingPayment(!!pendingPayment);

        // Проверяем pending заявку на верификацию
        const verificationRequest = await getMyVerificationRequest();
        if (verificationRequest && verificationRequest.status === 'pending') {
          setHasPendingVerification(true);
        } else {
          setHasPendingVerification(false);
        }
      } catch (error) {
        console.error('Ошибка проверки pending заявок:', error);
      }
    };

    if (currentUser?.id) {
      checkPendingRequests();
      // Перепроверяем каждые 5 секунд, чтобы обновить статус после отправки заявки
      const interval = setInterval(checkPendingRequests, 5000);
      return () => clearInterval(interval);
    }
  }, [currentUser?.id]);

  // Загружаем заказы при изменении доступа или активной вкладки
  useEffect(() => {
    if (canAccessOrders) {
      if (activeTab === 'orders') {
        loadAvailableOrders();
      } else if (activeTab === 'my-orders' || activeTab === 'messages') {
        // Загружаем мои заказы для обеих вкладок (заказы и чаты)
        loadMyOrders();
      }
    }
  }, [canAccessOrders, activeTab, currentUser]);

  /**
   * Загружает доступные заказы для производителя
   */
  const loadAvailableOrders = async () => {
    try {
      setLoadingOrders(true);
      const orders = await getAvailableOrders({ limit: 20 });
      setAvailableOrders(orders);
    } catch (error) {
      console.error('Ошибка загрузки заказов:', error);
    } finally {
      setLoadingOrders(false);
    }
  };

  /**
   * Загружает заказы производителя
   */
  const loadMyOrders = async () => {
    if (!currentUser?.id) return;
    
    try {
      setLoadingOrders(true);
      const orders = await getManufacturerOrders(); // JWT токен автоматически передается
      
      // Дополнительная фильтрация на фронтенде на случай, если бэкенд не применил фильтры
      const filteredOrders = orders.filter(order => {
        const isMyOrder = order.selected_manufacturer_id === currentUser.id;
        const isNotOpen = order.status !== 'open';
        return isMyOrder && isNotOpen;
      });
      setMyOrders(filteredOrders);
    } catch (error) {
      console.error('Ошибка загрузки моих заказов:', error);
    } finally {
      setLoadingOrders(false);
    }
  };

  // Вычисляем статистику на основе реальных данных
  const stats = {
    availableOrders: availableOrders.length,
    myOrders: myOrders.length,
    activeOrders: myOrders.filter(o => o.status === 'in_progress').length,
    completedOrders: myOrders.filter(o => o.status === 'completed').length,
    totalEarned: myOrders
      .filter(o => o.status === 'completed' && (o.selectedResponse?.proposedPrice || o.selected_response?.proposed_price))
      .reduce((sum, o) => {
        const price = o.selectedResponse?.proposedPrice || o.selected_response?.proposed_price || 0;
        const quantity = o.quantity || 1;
        return sum + (price * quantity);
      }, 0)
  };

  return (
    <div>
      {/* Welcome Section */}
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          Добро пожаловать, {currentUser?.company || currentUser?.name}!
        </h2>
        <p className="text-gray-600">
          Панель управления производителя
        </p>
      </div>

      {/* Status Alerts */}
      {!isVerified && (
        <div className={`${hasPendingVerification ? 'bg-orange-50 border-orange-200' : 'bg-yellow-50 border-yellow-200'} border rounded-lg p-4 mb-6`}>
          <div className="flex items-center">
            <div className={`${hasPendingVerification ? 'text-orange-600' : 'text-yellow-600'} text-xl mr-3`}>
              {hasPendingVerification ? '⏳' : '⚠️'}
            </div>
            <div>
              <h3 className={`text-lg font-medium ${hasPendingVerification ? 'text-orange-800' : 'text-yellow-800'}`}>
                {hasPendingVerification ? 'Ожидает подтверждения Администратором' : 'Требуется верификация'}
              </h3>
              <p className={`${hasPendingVerification ? 'text-orange-700' : 'text-yellow-700'} mt-1`}>
                {hasPendingVerification 
                  ? 'Ваша заявка на верификацию находится на рассмотрении. Ожидайте подтверждения администратора.'
                  : 'Для доступа к заказам необходимо пройти верификацию. '
                }
                {!hasPendingVerification && (
                  <button 
                    onClick={() => setShowVerificationForm(true)}
                    className="text-yellow-800 underline ml-1 font-medium"
                  >
                    Подать заявку на верификацию
                  </button>
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {isVerified && !hasActiveSubscription && (
        <div className={`${hasPendingPayment ? 'bg-orange-50 border-orange-200' : 'bg-blue-50 border-blue-200'} border rounded-lg p-4 mb-6`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <div className={`${hasPendingPayment ? 'text-orange-600' : 'text-blue-600'} text-xl mr-3`}>
                {hasPendingPayment ? '⏳' : '💳'}
              </div>
              <div>
                <h3 className={`text-lg font-medium ${hasPendingPayment ? 'text-orange-800' : 'text-blue-800'}`}>
                  {hasPendingPayment ? 'Ожидает подтверждения Администратором' : 'Требуется оплата подписки'}
                </h3>
                <p className={`${hasPendingPayment ? 'text-orange-700' : 'text-blue-700'} mt-1`}>
                  {hasPendingPayment 
                    ? 'Ваша заявка на оплату подписки находится на рассмотрении. Ожидайте подтверждения администратора.'
                    : 'Для доступа к заказам необходимо оплатить подписку'
                  }
                </p>
              </div>
            </div>
            {!hasPendingPayment && (
              <button 
                onClick={() => setShowPaymentModal(true)}
                className="btn-primary whitespace-nowrap"
              >
                💳 Оплатить подписку
              </button>
            )}
          </div>
        </div>
      )}

      {/* Сообщение об успешном отправлении заявки */}
      {successMessage && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
          <div className="flex items-center">
            <div className="text-green-600 text-xl mr-3">✅</div>
            <div>
              <h3 className="text-lg font-medium text-green-800">Заявка отправлена</h3>
              <p className="text-green-700 mt-1">{successMessage}</p>
            </div>
          </div>
        </div>
      )}

      {/* Stats Cards - Компактная версия для мобильных */}
      {canAccessOrders && (
        <div className="flex gap-2 md:gap-4 mb-6 overflow-x-auto pb-2">
          <div className="card flex-shrink-0 min-w-[90px] md:min-w-0 md:flex-1">
            <div className="flex flex-col md:flex-row items-center">
              <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-3">🔧</div>
              <div className="text-center md:text-left">
                <p className="text-xs md:text-sm font-medium text-gray-600">Мои</p>
                <p className="text-lg md:text-2xl font-bold text-gray-900">{myOrders.length}</p>
              </div>
            </div>
          </div>

          <div className="card flex-shrink-0 min-w-[90px] md:min-w-0 md:flex-1">
            <div className="flex flex-col md:flex-row items-center">
              <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-3">✅</div>
              <div className="text-center md:text-left">
                <p className="text-xs md:text-sm font-medium text-gray-600">Готово</p>
                <p className="text-lg md:text-2xl font-bold text-gray-900">
                  {myOrders.filter(o => o.status === 'completed').length}
                </p>
              </div>
            </div>
          </div>

          <div className="card flex-shrink-0 min-w-[90px] md:min-w-0 md:flex-1">
            <div className="flex flex-col md:flex-row items-center">
              <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-3">💰</div>
              <div className="text-center md:text-left">
                <p className="text-xs md:text-sm font-medium text-gray-600">Заработано</p>
                <p className="text-lg md:text-2xl font-bold text-gray-900">{stats.totalEarned.toLocaleString()} сом</p>
              </div>
            </div>
          </div>

          <div className="card flex-shrink-0 min-w-[90px] md:min-w-0 md:flex-1">
            <div className="flex flex-col md:flex-row items-center">
              <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-3">⭐</div>
              <div className="text-center md:text-left">
                <p className="text-xs md:text-sm font-medium text-gray-600">Рейтинг</p>
                <p className="text-lg md:text-2xl font-bold text-gray-900">4.8</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Десктопные табы - скрыты на мобильных */}
      <div className="hidden md:block border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'orders', name: 'Заказы', icon: '📋' },
            { id: 'my-orders', name: 'Мои заказы', icon: '🔧' },
            { id: 'profile', name: 'Профиль', icon: '👤' }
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

      {/* Tab Content */}
      <div className="mb-20 md:mb-0">
        {activeTab === 'orders' && (
          <OrdersFeed 
            canAccess={canAccessOrders} 
            orders={availableOrders}
            loading={loadingOrders}
            onRefresh={loadAvailableOrders}
            currentUser={currentUser}
            onSubmitResponse={(order) => setResponseModal({ isOpen: true, order })}
          />
        )}
        {activeTab === 'my-orders' && (
          <MyOrders 
            canAccess={canAccessOrders}
            orders={myOrders}
            loading={loadingOrders}
            onRefresh={loadMyOrders}
            onOpenChat={(order) => setChatModal({ isOpen: true, order })}
          />
        )}
        {activeTab === 'profile' && (
          <ManufacturerProfile 
            profileSection={profileSection}
            setProfileSection={setProfileSection}
            isVerified={isVerified}
            hasActiveSubscription={hasActiveSubscription}
            setShowVerificationForm={setShowVerificationForm}
            setShowPaymentModal={setShowPaymentModal}
          />
        )}
      </div>

      {/* Мобильный нижний навбар */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50">
        <nav className="flex justify-around">
          {[
            { id: 'orders', name: 'Заказы', icon: '📋' },
            { id: 'my-orders', name: 'Мои заказы', icon: '🔧' },
            { id: 'profile', name: 'Профиль', icon: '👤' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`${
                activeTab === tab.id
                  ? 'text-blue-600'
                  : 'text-gray-500'
              } flex-1 flex flex-col items-center py-2 px-1 transition duration-200`}
            >
              <span className="text-2xl mb-1">{tab.icon}</span>
              <span className="text-xs font-medium">{tab.name}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Модальное окно чата */}
      <ChatModal
        isOpen={chatModal.isOpen}
        onClose={() => setChatModal({ isOpen: false, order: null })}
        orderId={chatModal.order?.id}
        orderData={chatModal.order}
      />

      {/* Модальное окно верификации */}
      {showVerificationForm && (
        <VerificationForm
          onClose={() => setShowVerificationForm(false)}
          onSuccess={() => {
            setShowVerificationForm(false);
            setHasPendingVerification(true); // Обновляем статус pending заявки
            setSuccessMessage('Заявка на верификацию отправлена! Она будет рассмотрена в течение 24-48 часов.');
            setTimeout(() => setSuccessMessage(''), 5000);
          }}
        />
      )}

      {/* Модальное окно оплаты подписки */}
      {showPaymentModal && (
        <SubscriptionPayment
          onClose={() => setShowPaymentModal(false)}
          onSuccess={() => {
            setShowPaymentModal(false);
            setHasPendingPayment(true); // Обновляем статус pending заявки
            setSuccessMessage('Заявка на оплату подписки отправлена! Она будет рассмотрена администратором.');
            setTimeout(() => setSuccessMessage(''), 5000);
          }}
        />
      )}
    </div>
  );
};

/**
 * Компонент ленты доступных заказов для производителей
 * Показывает список открытых заказов от заказчиков
 * Интегрирован с реальной системой заказов из Firestore
 * @param {boolean} canAccess - Флаг доступа к заказам (верификация + подписка)
 * @param {Array} orders - Список доступных заказов
 * @param {boolean} loading - Состояние загрузки
 * @param {Function} onRefresh - Функция обновления
 * @param {Object} currentUser - Текущий пользователь
 */
const OrdersFeed = ({ canAccess, orders, loading, onRefresh, currentUser }) => {
  const navigate = useNavigate();
  
  if (!canAccess) {
    return (
      <div className="text-center py-12">
        <div className="text-6xl mb-4">🔒</div>
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Доступ ограничен</h3>
        <p className="text-gray-600">
          Для просмотра заказов необходимо пройти верификацию и оплатить подписку
        </p>
      </div>
    );
  }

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
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Нет доступных заказов</h3>
        <p className="text-gray-600 mb-4">
          Новые заказы появятся здесь, как только заказчики их разместят
        </p>
        <button onClick={onRefresh} className="btn-secondary">
          🔄 Обновить
        </button>
      </div>
    );
  }

  /**
   * Получить существующий отклик производителя на заказ
   */
  const getExistingResponse = (order) => {
    if (!order.responses || !currentUser?.id) return null;
    // Проверяем по manufacturer_id или manufacturerId (поддержка обоих форматов)
    return order.responses.find(r => 
      r.manufacturer_id === currentUser.id || 
      r.manufacturerId === currentUser.id ||
      r.manufacturer_id === currentUser.uid ||
      r.manufacturerId === currentUser.uid
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-900">
          Доступные заказы ({orders.length})
        </h3>
        <button onClick={onRefresh} className="btn-secondary text-sm">
          🔄 Обновить
        </button>
      </div>

      {/* Компактный список заказов */}
      <div className="space-y-2">
        {orders.map((order) => {
          const existingResponse = getExistingResponse(order);
          return (
            <div 
              key={order.id}
              onClick={() => navigate(`/order/${order.id}`)}
              className="card border-l-4 border-l-blue-500 cursor-pointer hover:shadow-lg transition-shadow duration-200"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-semibold text-gray-900 truncate">{order.title}</h4>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600 flex-wrap">
                    <span className="flex items-center gap-1">
                      <span className="font-medium">👤</span>
                      <span className="truncate max-w-[120px]">{order.customerName}</span>
                    </span>
                    <span>•</span>
                    <span>{order.quantity} шт.</span>
                    <span>•</span>
                    <span>📅 {order.deadline}</span>
                    {order.budget && (
                      <>
                        <span>•</span>
                        <span className="font-semibold text-gray-900">{order.budget.toLocaleString()} сом</span>
                      </>
                    )}
                    <span>•</span>
                    <span className="text-purple-600">📩 {order.responseCount}</span>
                    {existingResponse && (
                      <>
                        <span>•</span>
                        <span className="text-yellow-600 font-medium">✏️ Вы откликнулись</span>
                      </>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-3 ml-4">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusStyles(order.status)}`}>
                    {getStatusText(order.status)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Компонент управления собственными заказами производителя
 * Показывает заказы, которые производитель выполняет
 * Интегрирован с реальной системой заказов из Firestore
 * @param {boolean} canAccess - Флаг доступа (верификация + подписка)
 * @param {Array} orders - Список заказов производителя
 * @param {boolean} loading - Состояние загрузки
 * @param {Function} onRefresh - Функция обновления
 * @param {Function} onOpenChat - Функция открытия чата
 */
/**
 * Компонент управления производственным статусом заказа
 */
const ProductionStatusManager = ({ order, currentUser, onUpdate }) => {
  const { showSuccess, showError } = useDialog();
  const [isUpdating, setIsUpdating] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState(order.productionStatus || PRODUCTION_STATUSES.AWAITING_PAYMENT);

  // Не показываем "Shipped" в выборе, так как он автоматически становится AWAITING_CONFIRMATION
  const statusOptions = [
    { value: PRODUCTION_STATUSES.AWAITING_PAYMENT, label: getProductionStatusText(PRODUCTION_STATUSES.AWAITING_PAYMENT) },
    { value: PRODUCTION_STATUSES.MATERIALS_PURCHASE, label: getProductionStatusText(PRODUCTION_STATUSES.MATERIALS_PURCHASE) },
    { value: PRODUCTION_STATUSES.PATTERN_DEVELOPMENT, label: getProductionStatusText(PRODUCTION_STATUSES.PATTERN_DEVELOPMENT) },
    { value: PRODUCTION_STATUSES.CUTTING_PREP, label: getProductionStatusText(PRODUCTION_STATUSES.CUTTING_PREP) },
    { value: PRODUCTION_STATUSES.SEWING, label: getProductionStatusText(PRODUCTION_STATUSES.SEWING) },
    { value: PRODUCTION_STATUSES.QUALITY_CONTROL, label: getProductionStatusText(PRODUCTION_STATUSES.QUALITY_CONTROL) },
    { value: PRODUCTION_STATUSES.PACKAGING, label: getProductionStatusText(PRODUCTION_STATUSES.PACKAGING) },
    { value: PRODUCTION_STATUSES.SHIPPED, label: '🚚 Отправить (→ Ожидание подтверждения)' }
  ];

  const handleStatusUpdate = async () => {
    try {
      setIsUpdating(true);
      await updateProductionStatus(order.id, selectedStatus, currentUser.id);
      showSuccess('Статус успешно обновлен');
      onUpdate();
    } catch (error) {
      console.error('Ошибка обновления статуса:', error);
      showError(error.message || 'Ошибка обновления статуса');
    } finally {
      setIsUpdating(false);
    }
  };

  const currentStatusText = order.productionStatus 
    ? getProductionStatusText(order.productionStatus)
    : 'Не установлен';

  // Если заказ ожидает подтверждения от заказчика, производитель не может менять статус
  const isAwaitingConfirmation = order.productionStatus === PRODUCTION_STATUSES.AWAITING_CONFIRMATION;

  if (isAwaitingConfirmation) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-green-900">
            Статус производства:
          </p>
          <span className="text-sm font-semibold text-green-700">{currentStatusText}</span>
        </div>
        <p className="text-xs text-green-600 mt-2">
          ⏳ Заказ отправлен. Ожидаем подтверждения от заказчика
        </p>
      </div>
    );
  }

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-medium text-blue-900">
          Статус производства:
        </p>
        <span className="text-sm text-blue-700">{currentStatusText}</span>
      </div>
      
      <div className="flex items-center gap-2">
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="flex-1 text-sm border border-blue-300 rounded px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          disabled={isUpdating}
        >
          {statusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        
        <button
          onClick={handleStatusUpdate}
          disabled={isUpdating || selectedStatus === order.productionStatus}
          className="btn-primary text-sm py-1 px-3 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isUpdating ? '⏳' : '💾 Обновить'}
        </button>
      </div>
    </div>
  );
};

const MyOrders = ({ canAccess, orders, loading, onRefresh, onOpenChat }) => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  
  if (!canAccess) {
    return (
      <div className="text-center py-12">
        <div className="text-6xl mb-4">🔒</div>
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Доступ ограничен</h3>
        <p className="text-gray-600">
          Для просмотра заказов необходимо пройти верификацию и оплатить подписку
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка ваших заказов...</p>
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-6xl mb-4">📋</div>
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Пока нет активных заказов</h3>
        <p className="text-gray-600 mb-4">
          Откликайтесь на заказы в ленте, чтобы начать работу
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

      {/* Компактный список заказов */}
      <div className="space-y-2">
        {orders.map((order) => (
          <div 
            key={order.id}
            onClick={() => navigate(`/order/${order.id}`)}
            className="card border-l-4 border-l-green-500 cursor-pointer hover:shadow-lg transition-shadow duration-200"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-gray-900 truncate mb-1">{order.title}</h4>
                <div className="flex items-center gap-2 text-sm text-gray-600 flex-wrap">
                  <span className="flex items-center gap-1">
                    <span className="font-medium">👤</span>
                    <span className="truncate max-w-[120px]">{order.customerName}</span>
                  </span>
                  <span>•</span>
                  <span>{order.quantity} шт.</span>
                  <span>•</span>
                  <span>📅 {order.deadline}</span>
                  {order.selectedResponse?.proposedPrice && (
                    <>
                      <span>•</span>
                      <span className="font-semibold text-green-600">
                        {order.selectedResponse.proposedPrice.toLocaleString()} сом
                      </span>
                    </>
                  )}
                  {order.productionStatus && (
                    <>
                      <span>•</span>
                      <span className="text-blue-600 font-medium">
                        {getProductionStatusText(order.productionStatus)}
                      </span>
                    </>
                  )}
                </div>
              </div>
              
              <div className="flex items-center gap-3 ml-4">
                {/* Отображаем производственный статус если заказ в работе, иначе обычный статус */}
                {order.status === 'in_progress' && order.productionStatus ? (
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusStyles(order.status)}`}>
                    {getProductionStatusText(order.productionStatus)}
                  </span>
                ) : (
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusStyles(order.status)}`}>
                    {getStatusText(order.status)}
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Компонент управления профилем производителя
 * Позволяет редактировать информацию о цехе:
 * - Название и контактные данные
 * - Специализация (тип одежды)
 * - Описание возможностей и оборудования
 */
const Profile = () => {
  const { currentUser } = useAuth();
  
  return (
    <div className="card max-w-2xl">
      <h3 className="text-xl font-semibold text-gray-900 mb-6">Профиль производителя</h3>
      
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Название цеха
          </label>
          <input
            type="text"
            className="input-field"
            value={currentUser?.company || ''}
            readOnly
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Контактное лицо
          </label>
          <input
            type="text"
            className="input-field"
            value={currentUser?.name || ''}
            readOnly
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Телефон
          </label>
          <input
            type="text"
            className="input-field"
            value={currentUser?.phone || ''}
            readOnly
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Специализация
          </label>
          <select className="input-field">
            <option>Женская одежда</option>
            <option>Мужская одежда</option>
            <option>Детская одежда</option>
            <option>Джинсовая одежда</option>
            <option>Верхняя одежда</option>
            <option>Универсальное производство</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Описание цеха
          </label>
          <textarea
            className="input-field"
            rows="4"
            placeholder="Расскажите о своем цехе, опыте работы, оборудовании..."
          />
        </div>

        <div className="flex justify-end space-x-4 pt-4">
          <button className="btn-secondary">
            Отменить
          </button>
          <button className="btn-primary">
            Сохранить изменения
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Компонент процесса верификации производителя
 * Управляет статусами верификации:
 * - 'pending': Заявка подана, ожидает проверки админом
 * - 'approved': Верификация пройдена успешно
 * - 'rejected': Заявка отклонена, можно подать повторно
 * - undefined: Верификация не начата, показывается форма загрузки документов
 */
/**
 * Компонент управления подпиской производителя
 * Показывает статус подписки, историю платежей и возможность продления
 */
const SubscriptionTab = ({ setShowVerificationForm }) => {
  const { currentUser } = useAuth();
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [hasPendingPayment, setHasPendingPayment] = useState(false);
  const [loading, setLoading] = useState(true);
  
  // Проверяем наличие pending заявки на оплату
  useEffect(() => {
    const checkPendingPayment = async () => {
      try {
        const paymentRequests = await getMyPaymentRequests();
        const pendingPayment = paymentRequests?.find(req => req.status === 'pending');
        setHasPendingPayment(!!pendingPayment);
      } catch (error) {
        console.error('Ошибка проверки заявки на оплату:', error);
        setHasPendingPayment(false);
      } finally {
        setLoading(false);
      }
    };

    if (currentUser?.id) {
      checkPendingPayment();
      // Перепроверяем каждые 5 секунд, чтобы обновить статус после отправки заявки
      const interval = setInterval(checkPendingPayment, 5000);
      return () => clearInterval(interval);
    }
  }, [currentUser?.id]);
  
  // Используем данные о подписке из currentUser (уже загружены при входе)
  const hasActiveSubscription = currentUser?.has_active_subscription || currentUser?.hasActiveSubscription || false;
  const subscriptionEndDate = currentUser?.subscription_end_date || currentUser?.subscriptionEndDate 
    ? new Date(currentUser.subscription_end_date || currentUser.subscriptionEndDate).toLocaleDateString('ru-RU')
    : null;
  
  // Проверяем скоро ли истечет подписка (менее 7 дней)
  const isExpiringSoon = currentUser?.subscriptionEndDate 
    ? (new Date(currentUser.subscriptionEndDate) - new Date()) < 7 * 24 * 60 * 60 * 1000
    : false;

  if (hasActiveSubscription && subscriptionEndDate) {
    return (
      <div className="space-y-6">
        {/* Статус подписки */}
        <div className={`card ${isExpiringSoon ? 'border-l-4 border-l-orange-500' : 'border-l-4 border-l-green-500'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <div className={`text-3xl mr-4 ${isExpiringSoon ? '⚠️' : '✅'}`}></div>
              <div>
                <h3 className={`text-lg font-semibold ${isExpiringSoon ? 'text-orange-800' : 'text-green-800'}`}>
                  {isExpiringSoon ? 'Подписка скоро истечет' : 'Подписка активна'}
                </h3>
                <p className="text-gray-600">
                  Действует до: <strong>{subscriptionEndDate}</strong>
                </p>
                {isExpiringSoon && (
                  <p className="text-orange-600 text-sm mt-1">
                    Рекомендуем продлить подписку заранее
                  </p>
                )}
              </div>
            </div>
            <button 
              onClick={() => setShowPaymentModal(true)}
              className={`${isExpiringSoon ? 'btn-primary' : 'btn-secondary'} whitespace-nowrap`}
            >
              💳 Продлить подписку
            </button>
          </div>
        </div>

        {/* Возможности подписки */}
        <div className="card">
          <h4 className="text-lg font-semibold text-gray-900 mb-4">Ваши возможности</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center p-3 bg-green-50 rounded-lg">
              <span className="text-green-600 text-xl mr-3">📋</span>
              <span className="text-green-800">Доступ к ленте заказов</span>
            </div>
            <div className="flex items-center p-3 bg-green-50 rounded-lg">
              <span className="text-green-600 text-xl mr-3">💬</span>
              <span className="text-green-800">Чат с заказчиками</span>
            </div>
            <div className="flex items-center p-3 bg-green-50 rounded-lg">
              <span className="text-green-600 text-xl mr-3">⭐</span>
              <span className="text-green-800">Система рейтингов</span>
            </div>
            <div className="flex items-center p-3 bg-green-50 rounded-lg">
              <span className="text-green-600 text-xl mr-3">📊</span>
              <span className="text-green-800">Статистика заказов</span>
            </div>
          </div>
        </div>

        {/* Модальное окно продления */}
        {showPaymentModal && (
          <SubscriptionPayment
            onClose={() => setShowPaymentModal(false)}
            onSuccess={() => {
              setShowPaymentModal(false);
              setHasPendingPayment(true); // Обновляем статус pending заявки
              alert('Заявка на продление отправлена!');
            }}
          />
        )}
      </div>
    );
  }

  // Подписка неактивна
  if (hasPendingPayment) {
    return (
      <div className="card max-w-2xl">
        <div className="text-center py-8">
          <div className="text-6xl mb-4">⏳</div>
          <h3 className="text-xl font-semibold text-orange-800 mb-2">Ожидает подтверждения Администратором</h3>
          <p className="text-orange-600 mb-6">
            Ваша заявка на оплату подписки находится на рассмотрении. Ожидайте подтверждения администратора.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="card max-w-2xl">
      <div className="text-center py-8">
        <div className="text-6xl mb-4">💳</div>
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Подписка неактивна</h3>
        <p className="text-gray-600 mb-6">
          Для доступа к заказам необходимо оплатить подписку на платформу ШвейМост
        </p>
        
        <div className="space-y-3 text-sm text-gray-600 mb-6">
          <div className="flex items-center justify-center">
            <span className="text-blue-600 mr-2">📋</span>
            <span>Доступ к ленте заказов</span>
          </div>
          <div className="flex items-center justify-center">
            <span className="text-blue-600 mr-2">💬</span>
            <span>Чат с заказчиками</span>
          </div>
          <div className="flex items-center justify-center">
            <span className="text-blue-600 mr-2">⭐</span>
            <span>Система рейтингов и отзывов</span>
          </div>
        </div>

        <button 
          onClick={() => setShowPaymentModal(true)}
          className="btn-primary text-lg px-8 py-3"
        >
          💳 Оплатить подписку
        </button>
      </div>

      {/* Модальное окно оплаты */}
      {showPaymentModal && (
        <SubscriptionPayment
          onClose={() => setShowPaymentModal(false)}
          onSuccess={() => {
            setShowPaymentModal(false);
            setHasPendingPayment(true); // Обновляем статус pending заявки
            alert('Заявка на оплату отправлена!');
          }}
        />
      )}
    </div>
  );
};

const Verification = ({ setShowVerificationForm }) => {
  const { currentUser } = useAuth();
  const [hasPendingVerification, setHasPendingVerification] = useState(false);
  const [loading, setLoading] = useState(true);
  
  // Проверяем наличие pending заявки на верификацию
  useEffect(() => {
    const checkPendingVerification = async () => {
      try {
        const verificationRequest = await getMyVerificationRequest();
        if (verificationRequest && verificationRequest.status === 'pending') {
          setHasPendingVerification(true);
        } else {
          setHasPendingVerification(false);
        }
      } catch (error) {
        console.error('Ошибка проверки заявки на верификацию:', error);
        setHasPendingVerification(false);
      } finally {
        setLoading(false);
      }
    };

    if (currentUser?.id) {
      checkPendingVerification();
      // Перепроверяем каждые 5 секунд, чтобы обновить статус после отправки заявки
      const interval = setInterval(checkPendingVerification, 5000);
      return () => clearInterval(interval);
    }
  }, [currentUser?.id]);
  
  // Проверяем статус верификации из профиля пользователя
  const isVerified = currentUser?.verified || currentUser?.isVerified;
  const verificationStatus = isVerified ? 'approved' : (currentUser?.verificationStatus || 'not_submitted');

  if (verificationStatus === 'approved') {
    return (
      <div className="card max-w-2xl">
        <div className="text-center py-8">
          <div className="text-6xl mb-4">✅</div>
          <h3 className="text-xl font-semibold text-green-800 mb-2">Верификация пройдена</h3>
          <p className="text-green-600">
            Ваш цех успешно верифицирован и может получать заказы
          </p>
        </div>
      </div>
    );
  }

  if (verificationStatus === 'rejected') {
    return (
      <div className="card max-w-2xl">
        <div className="text-center py-8">
          <div className="text-6xl mb-4">❌</div>
          <h3 className="text-xl font-semibold text-red-800 mb-2">Верификация отклонена</h3>
          <p className="text-red-600 mb-4">
            К сожалению, ваша заявка на верификацию была отклонена
          </p>
          <button 
            onClick={() => setShowVerificationForm(true)}
            className="btn-primary"
          >
            Подать заявку повторно
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card max-w-2xl">
      <h3 className="text-xl font-semibold text-gray-900 mb-6">Верификация производителя</h3>
      
      {hasPendingVerification || verificationStatus === 'pending' ? (
        <div className="text-center py-8">
          <div className="text-6xl mb-4">⏳</div>
          <h3 className="text-xl font-semibold text-orange-800 mb-2">Ожидает подтверждения Администратором</h3>
          <p className="text-orange-600">
            Ваши документы проверяются администратором. Ожидайте результата в течение 24-48 часов.
          </p>
        </div>
      ) : (
        <div className="text-center py-8">
          <div className="text-6xl mb-4">📋</div>
          <h3 className="text-xl font-semibold text-gray-800 mb-4">Подача заявки на верификацию</h3>
          <p className="text-gray-600 mb-6">
            Для получения статуса "Доверенный производитель" необходимо пройти процесс верификации
          </p>
          
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6 text-left">
            <h4 className="font-medium text-blue-900 mb-2">📋 Требуемые документы:</h4>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>• ИНН (фотография документа)</li>
              <li>• Свидетельство о регистрации (фотография)</li>
              <li>• Фотографии цеха (минимум 3 фото)</li>
              <li>• Примеры работ (портфолио - опционально)</li>
              <li>• Контактные данные и реквизиты</li>
            </ul>
          </div>

          <button 
            onClick={() => setShowVerificationForm(true)}
            className="btn-primary text-lg px-8 py-3"
          >
            📤 Подать заявку на верификацию
          </button>
        </div>
      )}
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
          Чаты появятся когда вас выберут исполнителем заказа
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
                {/* Отображаем производственный статус если заказ в работе, иначе обычный статус */}
                {order.status === 'in_progress' && order.productionStatus ? (
                  <span className={`text-xs px-2 py-1 rounded-full ${getStatusStyles(order.status)}`}>
                    {getProductionStatusText(order.productionStatus)}
                  </span>
                ) : (
                  <span className={`text-xs px-2 py-1 rounded-full ${getStatusStyles(order.status)}`}>
                    {getStatusText(order.status)}
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600 mb-1">👤 Заказчик: {order.customerName}</p>
              <p className="text-sm text-gray-500">📅 Создан: {
                order.createdAt?.toDate ? 
                  order.createdAt.toDate().toLocaleDateString('ru-RU') : 
                  order.createdAt
              }</p>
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

/**
 * Компонент модального окна для отправки отклика на заказ
 */
const ResponseModal = ({ order, currentUser, existingResponse, onClose, onSuccess }) => {
  const isEditing = !!existingResponse;
  
  const [formData, setFormData] = useState({
    proposedPrice: existingResponse?.proposedPrice || order.budget || '',
    proposedDeadline: existingResponse?.proposedDeadline || order.deadline || '',
    // Поддерживаем оба названия поля: message (новое) и comments (старое)
    message: existingResponse?.message || existingResponse?.comments || ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.proposedPrice || !formData.proposedDeadline) {
      setError('Пожалуйста, заполните все обязательные поля');
      return;
    }

    try {
      setLoading(true);

      if (isEditing && existingResponse?.id) {
        // Редактируем существующий отклик через API
        // Валидация числового ввода
        const parsedPrice = parseInt(formData.proposedPrice, 10);
        if (isNaN(parsedPrice) || parsedPrice <= 0) {
          setError('Цена должна быть положительным числом');
          setLoading(false);
          return;
        }
        
        // Обновляем отклик через API
        await updateOrderResponse(order.id, existingResponse.id, {
          proposedPrice: parsedPrice,
          proposedDeadline: formData.proposedDeadline,
          message: formData.message || ''
        });
      } else {
        // Валидация числового ввода (поддержка дробных цен)
        const parsedPrice = parseInt(formData.proposedPrice, 10);
        if (isNaN(parsedPrice) || parsedPrice <= 0) {
          setError('Цена должна быть положительным числом');
          setLoading(false);
          return;
        }
        
        // Добавляем новый отклик
        await submitOrderResponse(order.id, {
          proposedPrice: parsedPrice,
          proposedDeadline: formData.proposedDeadline,
          message: formData.message || ''
        });
      }

      onSuccess();

    } catch (err) {
      console.error('Ошибка отправки отклика:', err);
      // Если отклик уже отправлен, показываем более понятное сообщение
      if (err.message?.includes('уже оставили отклик')) {
        setError('Вы уже отправили отклик на этот заказ. Закройте окно и обновите страницу, чтобы увидеть его.');
      } else {
        setError('Не удалось отправить отклик. Попробуйте еще раз.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-semibold text-gray-900">
              {isEditing ? '✏️ Редактировать отклик' : '📝 Отклик на заказ'}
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
          {/* Информация о заказе */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <h4 className="font-semibold text-gray-900 mb-2">{order.title}</h4>
            <div className="grid grid-cols-2 gap-3 text-sm text-gray-600">
              <p><strong>Заказчик:</strong> {order.customerName}</p>
              <p><strong>Количество:</strong> {order.quantity} шт.</p>
              {order.budget && (
                <p><strong>Бюджет:</strong> {order.budget.toLocaleString()} сом</p>
              )}
              <p><strong>Срок:</strong> {order.deadline}</p>
            </div>
            <p className="mt-3 text-sm text-gray-700">{order.description}</p>
          </div>

          {/* Форма отклика */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Предлагаемая стоимость * (сом)
              </label>
              <input
                type="number"
                required
                min="0"
                value={formData.proposedPrice}
                onChange={(e) => setFormData({ ...formData, proposedPrice: e.target.value })}
                className="input-field"
                placeholder="Введите вашу цену"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Предлагаемый срок *
              </label>
              <input
                type="date"
                required
                min={new Date().toISOString().split('T')[0]}
                value={formData.proposedDeadline}
                onChange={(e) => setFormData({ ...formData, proposedDeadline: e.target.value })}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Комментарий (опционально)
              </label>
              <textarea
                rows="4"
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                className="input-field"
                placeholder="Расскажите о своем опыте, возможностях и почему вы подходите для этого заказа..."
              />
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary flex-1"
                disabled={loading}
              >
                Отмена
              </button>
              <button
                type="submit"
                className={`${isEditing ? 'bg-yellow-600 hover:bg-yellow-700' : 'btn-primary'} text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1`}
                disabled={loading}
              >
                {loading ? 'Сохранение...' : (isEditing ? '✏️ Обновить отклик' : '📝 Отправить отклик')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export { ResponseModal };
export default ManufacturerDashboard;
