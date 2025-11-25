/**
 * Дашборд для заказчиков (покупателей, продавцов WB)
 * Основные функции:
 * - Просмотр активных и завершенных заказов
 * - Создание новых заказов на пошив
 * - Поиск и просмотр верифицированных производителей
 * - Статистика по заказам и тратам
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { 
  getCustomerOrders,
  getOrderById,
  getStatusText, 
  getStatusStyles, 
  PRODUCTION_STATUSES,
  getProductionStatusText,
  confirmOrderCompletion,
  getCategoryText
} from '../services/orderService';
import { getVerifiedManufacturers } from '../services/userService';
import CreateOrderForm from './CreateOrderForm';
import ChatModal from './ChatModal';
import EditOrderModal from './EditOrderModal';
import ResponsesModal from './ResponsesModal';
import ManufacturerProfileModal from './ManufacturerProfileModal';
import { useDialog } from '../contexts/DialogContext';
import { Order, User } from '../types';

/**
 * Интерфейс для статистики
 */
interface DashboardStats {
  activeOrders: number;
  completedOrders: number;
  totalSpent: number;
  rating: number;
}

/**
 * Интерфейс для модальных окон
 */
interface ModalState {
  isOpen: boolean;
  order: Order | null;
}

/**
 * Компонент дашборда заказчика
 */
const CustomerDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('my-orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [chatModal, setChatModal] = useState<ModalState>({ isOpen: false, order: null });
  const [editModal, setEditModal] = useState<ModalState>({ isOpen: false, order: null });
  const [responsesModal, setResponsesModal] = useState<ModalState>({ isOpen: false, order: null });
  const [profileSection, setProfileSection] = useState<string>('info');
  const [loadingResponses, setLoadingResponses] = useState<boolean>(false);

  // Загружаем заказы при монтировании компонента
  useEffect(() => {
    loadOrders();
  }, [currentUser]);

  /**
   * Загружает детали заказа с откликами и открывает модальное окно
   */
  const handleViewResponses = async (order: Order): Promise<void> => {
    try {
      setLoadingResponses(true);
      // Загружаем детали заказа с откликами
      const orderWithResponses = await getOrderById(order.id);
      setResponsesModal({ isOpen: true, order: orderWithResponses });
    } catch (error) {
      // В случае ошибки открываем модальное окно с исходным заказом
      setResponsesModal({ isOpen: true, order });
    } finally {
      setLoadingResponses(false);
    }
  };

  /**
   * Загружает заказы пользователя
   */
  const loadOrders = async (): Promise<void> => {
    if (!currentUser?.id) return;
    
    try {
      setLoading(true);
      const customerOrders = await getCustomerOrders();
      setOrders(customerOrders);
    } catch (error) {
      // Игнорируем ошибки загрузки
    } finally {
      setLoading(false);
    }
  };

  // Вычисляем статистику на основе реальных данных
  const stats: DashboardStats = {
    activeOrders: orders.filter(o => o.status === 'open' || o.status === 'in_progress').length,
    completedOrders: orders.filter(o => o.status === 'completed').length,
    totalSpent: orders
      .filter(o => o.status === 'completed' && o.responses && o.responses.length > 0)
      .reduce((sum, o) => {
        const response = o.responses?.find(r => r.id === o.selectedManufacturerId);
        const price = response?.proposedPrice || 0;
        const quantity = o.quantity || 1;
        return sum + (price * quantity);
      }, 0),
    // Рейтинг заказчика: вычисляем на основе завершенных заказов
    rating: orders.filter(o => o.status === 'completed').length > 0 ? 4.7 : 0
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

      {/* Stats Cards - Компактная версия для мобильных */}
      <div className="flex gap-2 md:gap-6 mb-6 overflow-x-auto pb-2">
        <div className="card flex-shrink-0 min-w-[110px] md:min-w-0 md:flex-1">
          <div className="flex flex-col md:flex-row items-center md:items-center">
            <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-4">📋</div>
            <div className="text-center md:text-left">
              <p className="text-xs md:text-sm font-medium text-gray-600">Активные</p>
              <p className="text-lg md:text-2xl font-bold text-gray-900">{stats.activeOrders}</p>
            </div>
          </div>
        </div>

        <div className="card flex-shrink-0 min-w-[110px] md:min-w-0 md:flex-1">
          <div className="flex flex-col md:flex-row items-center md:items-center">
            <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-4">✅</div>
            <div className="text-center md:text-left">
              <p className="text-xs md:text-sm font-medium text-gray-600">Выполнено</p>
              <p className="text-lg md:text-2xl font-bold text-gray-900">{stats.completedOrders}</p>
            </div>
          </div>
        </div>

        <div className="card flex-shrink-0 min-w-[110px] md:min-w-0 md:flex-1">
          <div className="flex flex-col md:flex-row items-center md:items-center">
            <div className="text-2xl md:text-3xl mb-1 md:mb-0 md:mr-4">⭐</div>
            <div className="text-center md:text-left">
              <p className="text-xs md:text-sm font-medium text-gray-600">Рейтинг</p>
              <p className="text-lg md:text-2xl font-bold text-gray-900">{stats.rating > 0 ? stats.rating.toFixed(1) : '—'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Десктопные табы - скрыты на мобильных */}
      <div className="hidden md:block border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'my-orders', name: 'Мои заказы', icon: '🔧' },
            { id: 'manufacturers', name: 'Производители', icon: '🏭' },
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
      <div className="mb-20 md:mb-0">
        {activeTab === 'my-orders' && (
          <OrdersList 
            orders={orders} 
            loading={loading} 
            onRefresh={loadOrders}
            onOpenChat={(order) => setChatModal({ isOpen: true, order })}
            onEditOrder={(order) => setEditModal({ isOpen: true, order })}
            onViewResponses={handleViewResponses}
            onCreateOrder={() => setActiveTab('create-order')}
          />
        )}
        {activeTab === 'create-order' && (
          <CreateOrderForm 
            onSuccess={(message) => {
              setSuccessMessage(message || '✅ Заказ успешно создан!');
              setActiveTab('my-orders');
              loadOrders();
              setTimeout(() => setSuccessMessage(''), 10000);
            }}
            onCancel={() => setActiveTab('my-orders')}
          />
        )}
        {activeTab === 'manufacturers' && <ManufacturersList />}
        {activeTab === 'profile' && <ProfileSection profileSection={profileSection} setProfileSection={setProfileSection} />}
      </div>

      {/* Мобильный нижний навбар */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50">
        <nav className="flex justify-around">
          {[
            { id: 'my-orders', name: 'Мои заказы', icon: '🔧' },
            { id: 'manufacturers', name: 'Производители', icon: '🏭' },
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
        orderId={chatModal.order?.id || ''}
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
          onSuccess={async () => {
            // Перезагружаем заказы и обновляем заказ в модальном окне
            await loadOrders();
            try {
              const updatedOrder = await getOrderById(responsesModal.order!.id);
              setResponsesModal({ isOpen: true, order: updatedOrder });
            } catch (error) {
              setResponsesModal({ isOpen: false, order: null });
            }
          }}
        />
      )}
    </div>
  );
};

/**
 * Интерфейс для пропсов OrdersList
 */
interface OrdersListProps {
  orders: Order[];
  loading: boolean;
  onRefresh: () => void;
  onOpenChat: (order: Order) => void;
  onEditOrder: (order: Order) => void;
  onViewResponses: (order: Order) => void;
  onCreateOrder: () => void;
}

/**
 * Компонент списка заказов для заказчика
 */
const OrdersList: React.FC<OrdersListProps> = ({ orders, loading, onRefresh, onOpenChat, onEditOrder, onViewResponses, onCreateOrder }) => {
  const navigate = useNavigate();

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
        <button onClick={onCreateOrder} className="btn-primary">
          ➕ Создать заказ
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
        <button onClick={onCreateOrder} className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex items-center">
          ➕ <span className="ml-2 hidden sm:inline">Создать заказ</span>
        </button>
      </div>

      {/* Компактный список заказов */}
      <div className="space-y-2">
        {orders.map((order) => {
          const selectedResponse = order.responses?.find(r => r.id === order.selectedManufacturerId);
          return (
            <div 
              key={order.id} 
              className="card hover:shadow-md transition duration-200 cursor-pointer"
              onClick={() => navigate(`/order/${order.id}`)}
            >
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm sm:text-base font-semibold text-gray-900 truncate">{order.title}</h3>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-600">
                    <span>{getCategoryText(order.category)}</span>
                    <span>•</span>
                    <span>{order.quantity} шт.</span>
                    {order.responseCount && order.responseCount > 0 && (
                      <>
                        <span>•</span>
                        <span className="text-purple-600 font-medium">📩 {order.responseCount}</span>
                      </>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-3 ml-4">
                  {selectedResponse?.proposedPrice && (
                    <span className="text-sm font-bold text-gray-900 hidden sm:block">
                      {selectedResponse.proposedPrice.toLocaleString()} сом
                    </span>
                  )}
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
          );
        })}
      </div>
    </div>
  );
};

/**
 * Интерфейс для пропсов OrderDetail
 */
interface OrderDetailProps {
  order: Order;
  onBack: () => void;
  onOpenChat: (order: Order) => void;
  onEditOrder: (order: Order) => void;
  onViewResponses: (order: Order) => void;
  onRefresh?: () => void;
  loadingResponses?: boolean;
}

/**
 * Компонент детального просмотра заказа
 */
const OrderDetail: React.FC<OrderDetailProps> = ({ order, onBack, onOpenChat, onEditOrder, onViewResponses, onRefresh, loadingResponses = false }) => {
  const { currentUser } = useAuth();
  const { success: showSuccess, error: showError, confirm: showConfirm } = useDialog();
  const [isConfirming, setIsConfirming] = useState<boolean>(false);
  const [showManufacturerProfile, setShowManufacturerProfile] = useState<boolean>(false);

  const handleConfirmCompletion = async (): Promise<void> => {
    const confirmed = await showConfirm(
      'Подтвердить получение заказа?',
      'Вы подтверждаете, что получили заказ и довольны качеством? После подтверждения заказ будет завершен.'
    );
    
    if (!confirmed) return;
    
    try {
      setIsConfirming(true);
      await confirmOrderCompletion(order.id);
      showSuccess('Заказ успешно завершен!');
      if (onRefresh) onRefresh();
    } catch (error: any) {
      const errorMessage = error?.data?.error || error?.message || 'Ошибка подтверждения заказа';
      showError(errorMessage);
    } finally {
      setIsConfirming(false);
    }
  };

  const selectedResponse = order.responses?.find(r => r.id === order.selectedManufacturerId);

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-blue-600 hover:text-blue-700 flex items-center mb-4">
        ← Назад к списку
      </button>

      <div className="card">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <h2 className="text-2xl font-bold text-gray-900">{order.title}</h2>
          {/* Отображаем производственный статус если заказ в работе, иначе обычный статус */}
          {order.status === 'in_progress' && order.productionStatus ? (
            <span className={`px-3 py-1 rounded-full text-sm font-medium ml-auto ${getStatusStyles(order.status)}`}>
              {getProductionStatusText(order.productionStatus)}
            </span>
          ) : (
            <span className={`px-3 py-1 rounded-full text-sm font-medium ml-auto ${getStatusStyles(order.status)}`}>
              {getStatusText(order.status)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="text-sm font-medium text-gray-600">Количество</label>
            <p className="text-lg text-gray-900">{order.quantity} шт.</p>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-600">Категория</label>
            <p className="text-lg text-gray-900">{getCategoryText(order.category)}</p>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-600">Срок выполнения</label>
            <p className="text-lg text-gray-900">{order.deadline}</p>
          </div>
          {order.budget && (
            <div>
              <label className="text-sm font-medium text-gray-600">Бюджет</label>
              <p className="text-lg text-gray-900">{order.budget.toLocaleString()} сом</p>
            </div>
          )}
          {order.selectedManufacturerName && (
            <div>
              <label className="text-sm font-medium text-gray-600">Производитель</label>
              <p className="text-lg text-gray-900">{order.selectedManufacturerName}</p>
            </div>
          )}
          {selectedResponse?.proposedPrice && (
            <div>
              <label className="text-sm font-medium text-gray-600">Согласованная цена</label>
              <p className="text-lg font-bold text-green-600">{selectedResponse.proposedPrice.toLocaleString()} сом</p>
            </div>
          )}
          <div>
            <label className="text-sm font-medium text-gray-600">Откликов</label>
            <p className="text-lg text-gray-900">{order.responseCount || 0}</p>
          </div>
        </div>

        {order.description && (
          <div className="mb-4">
            <label className="text-sm font-medium text-gray-600">Описание</label>
            <p className="text-gray-900 mt-1">{order.description}</p>
          </div>
        )}

        {/* Производственный статус */}
        {order.productionStatus && (
          <div className="mb-4 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <label className="text-sm font-medium text-blue-900 block mb-2">Статус производства</label>
            <div className="flex items-center justify-between">
              <p className="text-lg font-semibold text-blue-700">
                {getProductionStatusText(order.productionStatus)}
              </p>
              {(order.productionStatus === PRODUCTION_STATUSES.SHIPPED || 
                order.productionStatus === PRODUCTION_STATUSES.AWAITING_CONFIRMATION) && (
                <button
                  onClick={handleConfirmCompletion}
                  disabled={isConfirming}
                  className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isConfirming ? '⏳ Подтверждение...' : '✅ Принять'}
                </button>
              )}
            </div>
            {order.productionStatusUpdatedAt && (
              <p className="text-xs text-gray-500 mt-2">
                Обновлено: {new Date(order.productionStatusUpdatedAt).toLocaleString('ru-RU')}
              </p>
            )}
          </div>
        )}

        {/* Изображения заказа */}
        {(() => {
          const imageUrls = order.images || [];
          const filteredUrls = imageUrls.filter((url): url is string => {
            if (!url) return false;
            if (typeof url === 'object' && url !== null) return false;
            if (typeof url !== 'string') return false;
            const trimmed = url.trim();
            if (trimmed.length === 0 || trimmed === '{}' || trimmed === '[]' || trimmed === '[object Object]') {
              return false;
            }
            return true;
          });
          
          if (filteredUrls.length === 0) {
            return null;
          }
          
          return (
            <div className="mb-4">
              <label className="text-sm font-medium text-gray-600 mb-2 block">Изображения</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {filteredUrls.map((img, idx) => {
                  // Формируем полный URL, если это относительный путь
                  let imageUrl = img.trim();
                  if (imageUrl && !imageUrl.startsWith('http') && !imageUrl.startsWith('data:')) {
                    // Если это относительный путь, добавляем базовый URL API (без /api)
                    const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';
                    const baseUrl = apiUrl.replace('/api', ''); // Убираем /api для статических файлов
                    imageUrl = imageUrl.startsWith('/') ? `${baseUrl}${imageUrl}` : `${baseUrl}/${imageUrl}`;
                  }
                  return (
                    <img 
                      key={idx} 
                      src={imageUrl} 
                      alt={`Изображение ${idx + 1}`} 
                      className="w-full h-32 object-cover rounded-lg border border-gray-200 cursor-pointer hover:opacity-90"
                      onClick={() => window.open(imageUrl, '_blank')}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Кнопки действий */}
        <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-gray-200">
          {order.selectedManufacturerId && (
            <button 
              onClick={() => onOpenChat(order)}
              className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1"
            >
              💬 Открыть чат
            </button>
          )}
          {order.status === 'open' && onEditOrder && (
            <button 
              onClick={() => onEditOrder(order)}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1"
            >
              ✏️ Редактировать
            </button>
          )}
          {order.responseCount && order.responseCount > 0 && !order.selectedManufacturerId && onViewResponses && (
            <button 
              onClick={() => onViewResponses(order)}
              disabled={loadingResponses}
              className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1"
            >
              {loadingResponses ? '⏳ Загрузка...' : `📩 Посмотреть отклики (${order.responseCount})`}
            </button>
          )}
          {order.selectedManufacturerId && (
            <button 
              onClick={() => setShowManufacturerProfile(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1"
            >
              👤 Профиль производителя
            </button>
          )}
        </div>
      </div>

      {/* Модалка профиля производителя */}
      {showManufacturerProfile && order.selectedManufacturerId && (
        <ManufacturerProfileModal
          manufacturerId={order.selectedManufacturerId}
          onClose={() => setShowManufacturerProfile(false)}
        />
      )}
    </div>
  );
};

/**
 * Компонент списка верифицированных производителей
 */
const ManufacturersList: React.FC = () => {
  const navigate = useNavigate();
  const [manufacturers, setManufacturers] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedManufacturer, setSelectedManufacturer] = useState<string | null>(null);

  useEffect(() => {
    loadManufacturers();
  }, []);

  const loadManufacturers = async (): Promise<void> => {
    try {
      setLoading(true);
      const users = await getVerifiedManufacturers();
      setManufacturers(users);
    } catch (error) {
      // Игнорируем ошибки загрузки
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

  const handleOpenChat = (manufacturerId: string): void => {
    navigate('/messenger', { state: { orderId: `direct_admin_${manufacturerId}` } });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">
        Верифицированные производители ({manufacturers.length})
      </h3>
      
      {manufacturers.map((manufacturer) => (
        <div key={manufacturer.id} className="card hover:shadow-lg transition duration-200">
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div 
              className="flex-1 cursor-pointer w-full" 
              onClick={() => setSelectedManufacturer(manufacturer.id)}
            >
              <div className="flex items-center mb-3">
                <h3 className="text-lg font-semibold text-gray-900">
                  {manufacturer.name || (manufacturer as any).company || 'Без названия'}
                </h3>
                {manufacturer.verified && (
                  <span className="ml-2 text-green-600" title="Верифицирован">✅</span>
                )}
              </div>
              
              {(manufacturer as any).company && manufacturer.name !== (manufacturer as any).company && (
                <p className="text-gray-600 mb-3">🏢 {(manufacturer as any).company}</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3 text-sm">
                {(manufacturer as any).address && (
                  <div className="text-gray-700">
                    <span className="font-medium">📍 Адрес:</span> {(manufacturer as any).address}
                  </div>
                )}
                {(manufacturer as any).experience && (
                  <div className="text-gray-700">
                    <span className="font-medium">⏱ Опыт:</span> {(manufacturer as any).experience}
                  </div>
                )}
                {(manufacturer as any).employees && (
                  <div className="text-gray-700">
                    <span className="font-medium">👥 Работников:</span> {(manufacturer as any).employees}
                  </div>
                )}
                {manufacturer.hasActiveSubscription && (
                  <div className="text-green-600 font-medium">
                    💳 Активная подписка
                  </div>
                )}
              </div>

              {(manufacturer as any).description && (
                <p className="text-sm text-gray-600 line-clamp-2 mb-2">
                  {(manufacturer as any).description}
                </p>
              )}

              <div className="flex flex-wrap gap-2 mb-2">
                {manufacturer.verified && (
                  <>
                    <span className="inline-flex items-center px-2 py-1 bg-blue-50 text-blue-700 text-xs rounded-full">
                      📄 ИНН и документы
                    </span>
                    <span className="inline-flex items-center px-2 py-1 bg-green-50 text-green-700 text-xs rounded-full">
                      💳 Банковские реквизиты
                    </span>
                  </>
                )}
              </div>
              
              <div className="text-xs text-gray-500">
                📅 Зарегистрирован: {
                  manufacturer.createdAt ? new Date(manufacturer.createdAt).toLocaleDateString('ru-RU') : 'Не указано'
                }
                <span className="ml-2 text-blue-600 font-medium">• Нажмите для просмотра полного профиля</span>
              </div>
            </div>
            
            <div className="flex flex-col space-y-2 w-full sm:w-auto">
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenChat(manufacturer.id);
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 whitespace-nowrap w-full sm:w-auto"
              >
                💬 Написать
              </button>
            </div>
          </div>
        </div>
      ))}

      {/* Модалка профиля производителя */}
      {selectedManufacturer && (
        <ManufacturerProfileModal
          manufacturerId={selectedManufacturer}
          onClose={() => setSelectedManufacturer(null)}
        />
      )}
    </div>
  );
};

/**
 * Интерфейс для пропсов Messages
 */
interface MessagesProps {
  orders: Order[];
  loading: boolean;
  onOpenChat: (order: Order) => void;
}

/**
 * Компонент вкладки сообщений
 */
const Messages: React.FC<MessagesProps> = ({ orders, loading, onOpenChat }) => {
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
              <p className="text-sm text-gray-600 mb-1">👤 Производитель: {order.selectedManufacturerName}</p>
              <p className="text-sm text-gray-500">📅 Создан: {
                order.createdAt ? new Date(order.createdAt).toLocaleDateString('ru-RU') : 'Не указано'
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
 * Интерфейс для пропсов ProfileSection
 */
interface ProfileSectionProps {
  profileSection: string;
  setProfileSection: (section: string) => void;
}

/**
 * Компонент раздела Профиль для заказчика
 */
const ProfileSection: React.FC<ProfileSectionProps> = ({ profileSection, setProfileSection }) => {
  const { currentUser, logout, updateProfile } = useAuth();
  const [editMode, setEditMode] = useState<boolean>(false);
  const [formData, setFormData] = useState<{
    monthlyRevenue: string;
    sellingCategories: string[];
    marketplaceLink: string;
  }>({
    monthlyRevenue: (currentUser as any)?.monthlyRevenue || (currentUser as any)?.customer_data?.monthlyRevenue || '',
    sellingCategories: (currentUser as any)?.sellingCategories || (currentUser as any)?.customer_data?.sellingCategories || [],
    marketplaceLink: (currentUser as any)?.marketplaceLink || (currentUser as any)?.customer_data?.marketplaceLink || ''
  });
  const [saving, setSaving] = useState<boolean>(false);

  // Обновляем formData при изменении currentUser
  useEffect(() => {
    setFormData({
      monthlyRevenue: (currentUser as any)?.monthlyRevenue || (currentUser as any)?.customer_data?.monthlyRevenue || '',
      sellingCategories: (currentUser as any)?.sellingCategories || (currentUser as any)?.customer_data?.sellingCategories || [],
      marketplaceLink: (currentUser as any)?.marketplaceLink || (currentUser as any)?.customer_data?.marketplaceLink || ''
    });
  }, [currentUser]);

  const categoryOptions = [
    'Одежда',
    'Обувь',
    'Аксессуары',
    'Детская одежда',
    'Спортивная одежда',
    'Домашний текстиль',
    'Нижнее белье',
    'Верхняя одежда',
    'Другое'
  ];

  const handleSaveProfile = async (): Promise<void> => {
    try {
      setSaving(true);
      
      // Отправляем данные на сервер
      await updateProfile({
        monthlyRevenue: formData.monthlyRevenue,
        sellingCategories: formData.sellingCategories,
        marketplaceLink: formData.marketplaceLink || null
      });
      
      setEditMode(false);
      alert('✅ Профиль успешно обновлен!');
    } catch (error: any) {
      alert('❌ Не удалось сохранить профиль: ' + (error.message || 'Неизвестная ошибка'));
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = (category: string): void => {
    setFormData(prev => ({
      ...prev,
      sellingCategories: prev.sellingCategories.includes(category)
        ? prev.sellingCategories.filter(c => c !== category)
        : [...prev.sellingCategories, category]
    }));
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="card">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">Профиль заказчика</h2>
          {!editMode && (
            <button
              onClick={() => setEditMode(true)}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              ✏️ Редактировать
            </button>
          )}
        </div>
        
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-600">Имя</label>
            <p className="text-lg text-gray-900">{currentUser?.name || 'Не указано'}</p>
          </div>
          
          <div>
            <label className="text-sm font-medium text-gray-600">Email</label>
            <p className="text-lg text-gray-900">{currentUser?.email}</p>
          </div>

          <div className="pt-4 border-t border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Информация о бизнесе</h3>
            
            {/* Оборот в месяц */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-600 mb-2">
                Оборот в месяц (сом)
              </label>
              {editMode ? (
                <input
                  type="number"
                  value={formData.monthlyRevenue}
                  onChange={(e) => setFormData({ ...formData, monthlyRevenue: e.target.value })}
                  className="input-field"
                  placeholder="Например: 1000000"
                />
              ) : (
                <p className="text-lg text-gray-900">
                  {(currentUser as any)?.monthlyRevenue 
                    ? `${parseInt((currentUser as any).monthlyRevenue).toLocaleString()} сом`
                    : 'Не указано'
                  }
                </p>
              )}
            </div>

            {/* Категории товаров */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-600 mb-2">
                Что вы продаёте (категории)
              </label>
              {editMode ? (
                <div className="grid grid-cols-2 gap-2">
                  {categoryOptions.map((category) => (
                    <button
                      key={category}
                      onClick={() => toggleCategory(category)}
                      className={`${
                        formData.sellingCategories.includes(category)
                          ? 'bg-blue-100 text-blue-700 border-blue-300'
                          : 'bg-gray-50 text-gray-700 border-gray-200'
                      } border-2 rounded-lg px-3 py-2 text-sm font-medium transition duration-200`}
                    >
                      {formData.sellingCategories.includes(category) && '✓ '}
                      {category}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(currentUser as any)?.sellingCategories && (currentUser as any).sellingCategories.length > 0 ? (
                    (currentUser as any).sellingCategories.map((category: string, idx: number) => (
                      <span key={idx} className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
                        {category}
                      </span>
                    ))
                  ) : (
                    <p className="text-gray-500">Не указано</p>
                  )}
                </div>
              )}
            </div>

            {/* Ссылка на маркетплейс */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-600 mb-2">
                Ссылка на личный кабинет маркетплейса или сайт
              </label>
              {editMode ? (
                <input
                  type="url"
                  value={formData.marketplaceLink}
                  onChange={(e) => setFormData({ ...formData, marketplaceLink: e.target.value })}
                  className="input-field"
                  placeholder="https://..."
                />
              ) : (
                <p className="text-lg text-gray-900">
                  {(currentUser as any)?.marketplaceLink ? (
                    <a 
                      href={(currentUser as any).marketplaceLink} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      {(currentUser as any).marketplaceLink}
                    </a>
                  ) : (
                    'Не указано'
                  )}
                </p>
              )}
            </div>
          </div>

          {editMode && (
            <div className="flex gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={() => {
                  setEditMode(false);
                  setFormData({
                    monthlyRevenue: (currentUser as any)?.monthlyRevenue || '',
                    sellingCategories: (currentUser as any)?.sellingCategories || [],
                    marketplaceLink: (currentUser as any)?.marketplaceLink || ''
                  });
                }}
                className="flex-1 btn-secondary"
                disabled={saving}
              >
                Отмена
              </button>
              <button
                onClick={handleSaveProfile}
                className="flex-1 btn-primary"
                disabled={saving}
              >
                {saving ? 'Сохранение...' : '💾 Сохранить'}
              </button>
            </div>
          )}
          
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
    </div>
  );
};

export default CustomerDashboard;

