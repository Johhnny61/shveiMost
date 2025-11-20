import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { checkSubscriptionStatus } from '../services/subscriptionService';
import { 
  getAvailableOrders, 
  getManufacturerOrders, 
  submitOrderResponse,
  getStatusText,
  getStatusStyles,
  PRODUCTION_STATUSES,
  getProductionStatusText,
  updateProductionStatus
} from '../services/orderService';
import { useDialog } from '../contexts/DialogContext';
import SubscriptionPayment from './SubscriptionPayment';
import VerificationForm from './VerificationForm';
import ChatModal from './ChatModal';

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
  
  // Проверяем статус верификации и подписки
  const isVerified = currentUser?.verified || currentUser?.isVerified || currentUser?.role?.includes('tester');
  const hasActiveSubscription = checkSubscriptionStatus(currentUser);
  const canAccessOrders = isVerified && hasActiveSubscription;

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
    if (!currentUser?.uid) return;
    
    try {
      setLoadingOrders(true);
      const orders = await getManufacturerOrders(currentUser.uid);
      setMyOrders(orders);
    } catch (error) {
      console.error('Ошибка загрузки моих заказов:', error);
    } finally {
      setLoadingOrders(false);
    }
  };

  const stats = {
    activeOrders: 2,
    completedOrders: 23,
    totalEarned: 125000,
    rating: 4.7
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
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <div className="flex items-center">
            <div className="text-yellow-600 text-xl mr-3">⚠️</div>
            <div>
              <h3 className="text-lg font-medium text-yellow-800">Требуется верификация</h3>
              <p className="text-yellow-700 mt-1">
                Для доступа к заказам необходимо пройти верификацию. 
                <button 
                  onClick={() => setShowVerificationForm(true)}
                  className="text-yellow-800 underline ml-1 font-medium"
                >
                  Подать заявку на верификацию
                </button>
              </p>
            </div>
          </div>
        </div>
      )}

      {isVerified && !hasActiveSubscription && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <div className="text-blue-600 text-xl mr-3">💳</div>
              <div>
                <h3 className="text-lg font-medium text-blue-800">Требуется оплата подписки</h3>
                <p className="text-blue-700 mt-1">
                  Для доступа к заказам необходимо оплатить подписку
                </p>
              </div>
            </div>
            <button 
              onClick={() => setShowPaymentModal(true)}
              className="btn-primary whitespace-nowrap"
            >
              💳 Оплатить подписку
            </button>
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
              <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-3">📋</div>
              <div className="text-center md:text-left">
                <p className="text-xs md:text-sm font-medium text-gray-600">Доступно</p>
                <p className="text-lg md:text-2xl font-bold text-gray-900">{availableOrders.length}</p>
              </div>
            </div>
          </div>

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
            setSuccessMessage('Заявка на верификацию отправлена! Она будет рассмотрена в течение 24-48 часов.');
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
  const [showResponseModal, setShowResponseModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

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
   * Открывает модальное окно отклика на заказ
   * Проверяет есть ли уже отклик от текущего производителя
   */
  const handleResponseClick = (order) => {
    setSelectedOrder(order);
    setShowResponseModal(true);
  };

  /**
   * Получить существующий отклик производителя на заказ
   */
  const getExistingResponse = (order) => {
    return order.responses?.find(r => r.manufacturerId === currentUser?.uid);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-900">
          Доступные заказы ({orders.length})
        </h3>
        <div className="flex space-x-2">
          <select className="input-field text-sm">
            <option>Все категории</option>
            <option>Платья</option>
            <option>Брюки</option>
            <option>Рубашки</option>
          </select>
          <button onClick={onRefresh} className="btn-secondary text-sm">
            🔄 Обновить
          </button>
        </div>
      </div>

      {orders.map((order) => (
        <div key={order.id} className="card hover:shadow-lg transition duration-200 border-l-4 border-l-blue-500">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <div className="flex items-center mb-2">
                <h4 className="text-lg font-semibold text-gray-900 mr-3">{order.title}</h4>
                {order.priority === 'high' && (
                  <span className="px-2 py-1 bg-red-100 text-red-600 text-xs rounded-full">
                    ⚡ Срочно
                  </span>
                )}
              </div>
              
              <div className="grid grid-cols-2 gap-4 text-sm text-gray-600 mb-3">
                <p><strong>Заказчик:</strong> {order.customerName}</p>
                <p><strong>Количество:</strong> {order.quantity} шт.</p>
                {order.budget && (
                  <p><strong>Бюджет:</strong> {order.budget.toLocaleString()} сом</p>
                )}
                <p><strong>Срок:</strong> {order.deadline}</p>
                <p><strong>Регион:</strong> {order.region}</p>
                <p><strong>Откликов:</strong> {order.responseCount}</p>
              </div>
              
              {order.fabric && (
                <p className="text-sm text-gray-600 mb-2">
                  <strong>Материал:</strong> {order.fabric}
                </p>
              )}
              
              <p className="text-gray-700 mb-4 text-sm">
                {order.description.length > 150 
                  ? order.description.substring(0, 150) + '...'
                  : order.description
                }
              </p>
            </div>
            
            <div className="flex flex-col space-y-2 ml-6">
              {(() => {
                const existingResponse = getExistingResponse(order);
                return (
                  <button 
                    onClick={() => handleResponseClick(order)}
                    className={`${
                      existingResponse
                        ? 'bg-yellow-600 hover:bg-yellow-700'
                        : 'btn-primary'
                    } text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm whitespace-nowrap`}
                  >
                    {existingResponse ? '✏️ Редактировать' : '📝 Откликнуться'}
                  </button>
                );
              })()}
              <button className="btn-secondary text-sm whitespace-nowrap">
                👁️ Подробнее
              </button>
            </div>
          </div>
        </div>
      ))}

      {/* Модальное окно отклика */}
      {showResponseModal && selectedOrder && (
        <ResponseModal
          order={selectedOrder}
          currentUser={currentUser}
          existingResponse={getExistingResponse(selectedOrder)}
          onClose={() => setShowResponseModal(false)}
          onSuccess={() => {
            setShowResponseModal(false);
            onRefresh();
          }}
        />
      )}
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
      await updateProductionStatus(order.id, selectedStatus, currentUser.uid);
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

      {orders.map((order) => (
        <div key={order.id} className="card border-l-4 border-l-green-500">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <h4 className="text-lg font-semibold text-gray-900 mb-2">{order.title}</h4>
              
              <div className="grid grid-cols-2 gap-4 text-sm text-gray-600 mb-3">
                <p><strong>Заказчик:</strong> {order.customerName}</p>
                <p><strong>Количество:</strong> {order.quantity} шт.</p>
                <p><strong>Срок:</strong> {order.deadline}</p>
                <p><strong>Создан:</strong> {
                  order.createdAt?.toDate ? 
                    order.createdAt.toDate().toLocaleDateString('ru-RU') : 
                    order.createdAt
                }</p>
              </div>

              {order.selectedResponse && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-3">
                  <p className="text-sm text-green-800">
                    <strong>Ваше предложение:</strong> {order.selectedResponse.proposedPrice?.toLocaleString()} сом
                  </p>
                  {order.selectedResponse.message && (
                    <p className="text-sm text-green-700 mt-1">
                      {order.selectedResponse.message}
                    </p>
                  )}
                </div>
              )}

              {/* Управление производственным статусом */}
              <ProductionStatusManager 
                order={order}
                currentUser={currentUser}
                onUpdate={onRefresh}
              />
            </div>
            
            <div className="flex flex-col space-y-2 ml-6">
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusStyles(order.status)}`}>
                {getStatusText(order.status)}
              </span>
              
              <button 
                onClick={() => onOpenChat(order)}
                className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm whitespace-nowrap"
              >
                💬 Открыть чат
              </button>
              
              <button className="btn-secondary text-sm whitespace-nowrap">
                📋 Детали
              </button>
            </div>
          </div>
        </div>
      ))}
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
  
  const hasActiveSubscription = checkSubscriptionStatus(currentUser);
  const subscriptionEndDate = currentUser?.subscriptionEndDate 
    ? new Date(currentUser.subscriptionEndDate).toLocaleDateString('ru-RU')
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
              alert('Заявка на продление отправлена!');
            }}
          />
        )}
      </div>
    );
  }

  // Подписка неактивна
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
            alert('Заявка на оплату отправлена!');
          }}
        />
      )}
    </div>
  );
};

const Verification = ({ setShowVerificationForm }) => {
  const { currentUser } = useAuth();
  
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
      
      {verificationStatus === 'pending' ? (
        <div className="text-center py-8">
          <div className="text-6xl mb-4">⏳</div>
          <h3 className="text-xl font-semibold text-yellow-800 mb-2">Заявка на рассмотрении</h3>
          <p className="text-yellow-600">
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
                <span className={`text-xs px-2 py-1 rounded-full ${getStatusStyles(order.status)}`}>
                  {getStatusText(order.status)}
                </span>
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

      if (isEditing) {
        // Редактируем существующий отклик
        // Используем уникальный ID отклика для точного поиска
        const { doc, getDoc, updateDoc, serverTimestamp } = await import('firebase/firestore');
        const { db } = await import('../firebase');
        
        // Валидация числового ввода (поддержка дробных цен)
        const parsedPrice = parseFloat(formData.proposedPrice);
        if (isNaN(parsedPrice) || parsedPrice <= 0) {
          setError('Цена должна быть положительным числом');
          setLoading(false);
          return;
        }
        
        const orderRef = doc(db, 'orders', order.id);
        const orderDoc = await getDoc(orderRef);
        
        if (orderDoc.exists()) {
          const currentResponses = orderDoc.data().responses || [];
          const updatedResponses = currentResponses.map(r => {
            // Используем уникальный ID отклика для точного совпадения
            if (r.id === existingResponse.id) {
              // Обновляем только этот конкретный отклик, сохраняя все оригинальные метаданные
              return {
                ...r, // Сохраняем все оригинальные поля (submittedAt, manufacturerId, manufacturerName, company, id, status)
                proposedPrice: parsedPrice,
                proposedDeadline: formData.proposedDeadline,
                message: formData.message, // Сохраняем в поле message
                comments: formData.message, // Также сохраняем в comments для обратной совместимости
                // Не обновляем updatedAt здесь, чтобы избежать проблем с типами
              };
            }
            return r;
          });
          
          await updateDoc(orderRef, { 
            responses: updatedResponses,
            updatedAt: serverTimestamp() // Обновляем метку времени на уровне документа
          });
        }
      } else {
        // Добавляем новый отклик
        await submitOrderResponse(order.id, currentUser.uid, {
          manufacturerName: currentUser.displayName || currentUser.email,
          company: currentUser.company || currentUser.displayName || currentUser.email,
          proposedPrice: formData.proposedPrice,
          proposedDeadline: formData.proposedDeadline,
          message: formData.message
        });
      }

      onSuccess();

    } catch (err) {
      console.error('Ошибка отправки отклика:', err);
      setError('Не удалось отправить отклик. Попробуйте еще раз.');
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

/**
 * Компонент профиля производителя
 * Включает управление верификацией, подпиской и информацией о компании
 */
const ManufacturerProfile = ({ 
  profileSection, 
  setProfileSection, 
  isVerified, 
  hasActiveSubscription,
  setShowVerificationForm,
  setShowPaymentModal
}) => {
  const { currentUser, logout } = useAuth();

  return (
    <div className="max-w-4xl mx-auto">
      {/* Подразделы профиля */}
      <div className="flex gap-2 mb-6 overflow-x-auto border-b border-gray-200">
        {[
          { id: 'info', name: 'Информация', icon: '📋' },
          { id: 'verification', name: 'Верификация', icon: '✅' },
          { id: 'subscription', name: 'Подписка', icon: '💳' }
        ].map((section) => (
          <button
            key={section.id}
            onClick={() => setProfileSection(section.id)}
            className={`${
              profileSection === section.id
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            } whitespace-nowrap py-2 px-4 border-b-2 font-medium text-sm flex items-center transition duration-200`}
          >
            <span className="mr-2">{section.icon}</span>
            {section.name}
          </button>
        ))}
      </div>

      {/* Информация */}
      {profileSection === 'info' && (
        <div className="card">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Информация о компании</h2>
          
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-600">Название компании</label>
              <p className="text-lg text-gray-900">{currentUser?.company || 'Не указано'}</p>
            </div>
            
            <div>
              <label className="text-sm font-medium text-gray-600">Email</label>
              <p className="text-lg text-gray-900">{currentUser?.email}</p>
            </div>
            
            <div>
              <label className="text-sm font-medium text-gray-600">Статус верификации</label>
              <p className="text-lg">
                {isVerified ? (
                  <span className="text-green-600">✅ Верифицирован</span>
                ) : (
                  <span className="text-yellow-600">⏳ Не верифицирован</span>
                )}
              </p>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-600">Статус подписки</label>
              <p className="text-lg">
                {hasActiveSubscription ? (
                  <span className="text-green-600">✅ Активна</span>
                ) : (
                  <span className="text-red-600">❌ Неактивна</span>
                )}
              </p>
            </div>
            
            <div className="pt-4 border-t border-gray-200">
              <button
                onClick={logout}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
              >
                🚪 Выйти из аккаунта
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Верификация */}
      {profileSection === 'verification' && (
        <div className="card">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Верификация</h2>
          
          {isVerified ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
              <div className="text-5xl mb-4">✅</div>
              <h3 className="text-xl font-bold text-green-800 mb-2">Вы верифицированы!</h3>
              <p className="text-green-700">Ваша компания прошла проверку и получила статус верифицированного производителя</p>
            </div>
          ) : (
            <div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 mb-6">
                <h3 className="text-lg font-medium text-yellow-800 mb-2">Требуется верификация</h3>
                <p className="text-yellow-700">
                  Для доступа к заказам необходимо пройти верификацию. Загрузите документы компании и портфолио работ.
                </p>
              </div>
              
              <button
                onClick={() => setShowVerificationForm(true)}
                className="w-full btn-primary text-lg py-3"
              >
                ✅ Подать заявку на верификацию
              </button>
            </div>
          )}
        </div>
      )}

      {/* Подписка */}
      {profileSection === 'subscription' && (
        <div className="card">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Подписка</h2>
          
          {!isVerified ? (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
              <h3 className="text-lg font-medium text-yellow-800 mb-2">Сначала пройдите верификацию</h3>
              <p className="text-yellow-700">
                Оплата подписки доступна только после успешной верификации компании
              </p>
            </div>
          ) : hasActiveSubscription ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
              <div className="text-5xl mb-4">💳</div>
              <h3 className="text-xl font-bold text-green-800 mb-2">Подписка активна!</h3>
              <p className="text-green-700">У вас есть доступ ко всем заказам на платформе</p>
            </div>
          ) : (
            <div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
                <h3 className="text-lg font-medium text-blue-800 mb-2">Требуется оплата подписки</h3>
                <p className="text-blue-700">
                  Для доступа к заказам необходимо оплатить подписку. Выберите подходящий тариф.
                </p>
              </div>
              
              <button
                onClick={() => setShowPaymentModal(true)}
                className="w-full btn-primary text-lg py-3"
              >
                💳 Оплатить подписку
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ManufacturerDashboard;
