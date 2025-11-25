import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../contexts/DialogContext';
import { 
  getOrderById, 
  getStatusText, 
  getStatusStyles,
  PRODUCTION_STATUSES,
  getProductionStatusText,
  updateProductionStatus,
  confirmOrderCompletion,
  getCategoryText
} from '../services/orderService';
import { ResponseModal } from './ManufacturerDashboard';
import ManufacturerProfileModal from './ManufacturerProfileModal';
import EditOrderModal from './EditOrderModal';
import ResponsesModal from './ResponsesModal';

/**
 * Страница детального просмотра заказа
 * Универсальная для всех ролей (заказчик, производитель)
 */
const OrderPage = () => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { success: showSuccess, error: showError, confirm: showConfirm } = useDialog();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showResponseModal, setShowResponseModal] = useState(false);
  const [showManufacturerProfile, setShowManufacturerProfile] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showResponsesModal, setShowResponsesModal] = useState(false);
  const [loadingResponses, setLoadingResponses] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('');

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  const loadOrder = async () => {
    try {
      setLoading(true);
      const orderData = await getOrderById(orderId);
      
      if (!orderData) {
        showError('Заказ не найден');
        navigate(-1);
        return;
      }
      
      const productionStatus = orderData.productionStatus || orderData.production_status;
      console.log('🔄 Устанавливаем productionStatus:', productionStatus);
      
      setOrder(orderData);
      setSelectedStatus(productionStatus || PRODUCTION_STATUSES.AWAITING_PAYMENT);
    } catch (error) {
      console.error('Ошибка загрузки заказа:', error);
      showError('Ошибка загрузки заказа');
      navigate(-1);
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    navigate(-1);
  };

  const handleOpenChat = () => {
    const manufacturerId = order.selectedManufacturerId || order.selected_manufacturer_id;
    const manufacturerName = order.selectedManufacturerName || order.selected_manufacturer_name;
    
    navigate('/messenger', { 
      state: { 
        orderId: order.id,
        manufacturerId: manufacturerId,
        manufacturerName: manufacturerName
      } 
    });
  };

  const handleSubmitResponse = () => {
    // Если отклик уже отправлен, открываем в режиме редактирования
    // Кнопка уже disabled, но на всякий случай проверяем
    if (!myResponse) {
      setShowResponseModal(true);
    }
  };

  /**
   * Загружает детали заказа с откликами и открывает модальное окно просмотра откликов
   */
  const handleViewResponses = async () => {
    try {
      setLoadingResponses(true);
      // Загружаем детали заказа с откликами
      const orderWithResponses = await getOrderById(order.id);
      setOrder(orderWithResponses); // Обновляем заказ с откликами
      setShowResponsesModal(true);
    } catch (error) {
      console.error('Ошибка загрузки откликов:', error);
      showError('Не удалось загрузить отклики');
    } finally {
      setLoadingResponses(false);
    }
  };

  /**
   * Открывает модальное окно редактирования заказа
   */
  const handleEditOrder = () => {
    setShowEditModal(true);
  };

  const handleStatusUpdate = async () => {
    try {
      setIsUpdatingStatus(true);
      // updateProductionStatus возвращает { success: true, data: {...}, message: "..." }
      const result = await updateProductionStatus(order.id, selectedStatus);
      console.log('📦 Результат обновления статуса:', result);
      
      // Извлекаем данные из ответа API
      const updatedOrder = result?.data || result;
      console.log('📦 Обновленный заказ:', updatedOrder);
      
      if (updatedOrder) {
        const newProductionStatus = updatedOrder.productionStatus || updatedOrder.production_status || selectedStatus;
        console.log('🔄 Устанавливаем новый статус:', newProductionStatus);
        
        // Обновляем локальное состояние сразу после успешного обновления
        setOrder(prevOrder => ({
          ...prevOrder,
          productionStatus: newProductionStatus,
          production_status: newProductionStatus
        }));
        setSelectedStatus(newProductionStatus);
      }
      
      await showSuccess('Статус успешно обновлен');
      // Перезагружаем заказ для получения актуальных данных
      await loadOrder();
    } catch (error) {
      console.error('Ошибка обновления статуса:', error);
      await showError(error.message || 'Ошибка обновления статуса');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleConfirmCompletion = async () => {
    const confirmed = await showConfirm(
      'Подтвердить получение заказа?',
      'Вы подтверждаете, что получили заказ и довольны качеством? После подтверждения заказ будет завершен.'
    );
    
    if (!confirmed) return;
    
    try {
      await confirmOrderCompletion(order.id);
      showSuccess('Заказ успешно завершен!');
      loadOrder();
    } catch (error) {
      console.error('Ошибка подтверждения заказа:', error);
      // После interceptor структура ошибки: { message, status, data }
      const errorMessage = error?.data?.error || error?.message || 'Ошибка подтверждения заказа';
      showError(errorMessage);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 animate-spin border-4 border-blue-200 border-t-blue-600 rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка заказа...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return null;
  }

  const isManufacturer = currentUser.role === 'manufacturer' || currentUser.role === 'tester_manufacturer';
  const isCustomer = currentUser.role === 'customer' || currentUser.role === 'tester_customer';
  // Проверяем по обоим форматам полей (snake_case и camelCase)
  const isMyOrder = (order.customer_id === currentUser.id || order.customerId === currentUser.id);
  const isAssignedManufacturer = order.selectedManufacturerId === currentUser.id || order.selected_manufacturer_id === currentUser.id;
  const canManage = isMyOrder || isAssignedManufacturer;
  
  // Получаем responseCount в обоих форматах
  const responseCount = order.responseCount || order.response_count || (order.responses ? order.responses.length : 0);

  // Получаем существующий отклик производителя
  // Проверяем по manufacturer_id или manufacturerId (поддержка обоих форматов)
  const myResponse = order.responses?.find(r => 
    r.manufacturer_id === currentUser.id || 
    r.manufacturerId === currentUser.id ||
    r.manufacturer_id === currentUser.uid ||
    r.manufacturerId === currentUser.uid
  );
  const isAwaitingConfirmation = order.productionStatus === PRODUCTION_STATUSES.AWAITING_CONFIRMATION;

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

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <div className="max-w-4xl mx-auto p-4">
        {/* Кнопка назад */}
        <button 
          onClick={handleBack}
          className="text-blue-600 hover:text-blue-700 flex items-center mb-4 font-medium"
        >
          ← Назад
        </button>

        {/* Кнопки действий */}
        <div className="flex flex-wrap gap-3 mb-4">
          {/* Для производителей */}
          {isManufacturer && !isAssignedManufacturer && order.status === 'open' && (
            <button 
              onClick={myResponse ? undefined : handleSubmitResponse}
              disabled={!!myResponse}
              className={`flex-1 sm:flex-none font-medium py-2 px-4 rounded-lg transition duration-200 ${
                myResponse 
                  ? 'bg-orange-500 text-white cursor-not-allowed opacity-75' 
                  : 'btn-primary'
              }`}
            >
              {myResponse ? '✅ Отклик отправлен' : '📝 Отправить отклик'}
            </button>
          )}

          {isAssignedManufacturer && (
            <button 
              onClick={handleOpenChat}
              className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1 sm:flex-none"
            >
              💬 Открыть чат
            </button>
          )}

          {/* Для заказчиков */}
          {isCustomer && isMyOrder && (
            <>
              {order.status === 'open' && (
                <button 
                  onClick={handleEditOrder}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1 sm:flex-none"
                >
                  ✏️ Редактировать заказ
                </button>
              )}
              {responseCount > 0 && !order.selectedManufacturerId && !order.selected_manufacturer_id && (
                <button 
                  onClick={handleViewResponses}
                  disabled={loadingResponses}
                  className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1 sm:flex-none"
                >
                  {loadingResponses ? '⏳ Загрузка...' : `📩 Просмотр откликов (${responseCount})`}
                </button>
              )}
              {(order.selectedManufacturerId || order.selected_manufacturer_id) && (
                <>
                  <button 
                    onClick={handleOpenChat}
                    className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1 sm:flex-none"
                  >
                    💬 Открыть чат
                  </button>
                  {isCustomer && (
                    <button 
                      onClick={() => setShowManufacturerProfile(true)}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 flex-1 sm:flex-none"
                    >
                      👤 Посмотреть производителя
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* Основная карточка заказа */}
        <div className="card">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <h1 className="text-2xl font-bold text-gray-900">{order.title}</h1>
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

          {/* Информация о заказе */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            {/* Показываем имя заказчика только для производителей и админов */}
            {!isCustomer && order.customerName && (
              <div>
                <label className="text-sm font-medium text-gray-600">Заказчик</label>
                <p className="text-lg text-gray-900">{order.customerName}</p>
              </div>
            )}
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
                <div className="flex items-center gap-2">
                  <p className="text-lg text-gray-900">{order.selectedManufacturerName}</p>
                  {isCustomer && (
                    <button
                      onClick={() => setShowManufacturerProfile(true)}
                      className="text-blue-600 hover:text-blue-700 text-sm font-medium underline"
                    >
                      Просмотреть профиль
                    </button>
                  )}
                </div>
              </div>
            )}
            {order.selectedResponse?.proposedPrice && (
              <div>
                <label className="text-sm font-medium text-gray-600">Согласованная цена</label>
                <p className="text-lg font-bold text-green-600">{order.selectedResponse.proposedPrice.toLocaleString()} сом</p>
              </div>
            )}
          </div>

          {order.description && (
            <div className="mb-4">
              <label className="text-sm font-medium text-gray-600">Описание</label>
              <p className="text-gray-900 mt-1">{order.description}</p>
            </div>
          )}

          {/* Производственный статус для заказчика */}
          {isCustomer && order.productionStatus && (
            <div className="mb-4 bg-blue-50 border border-blue-200 rounded-lg p-4">
              <label className="text-sm font-medium text-blue-900 block mb-2">Статус производства</label>
              <div className="flex items-center justify-between flex-wrap gap-3">
                <p className="text-lg font-semibold text-blue-700">
                  {getProductionStatusText(order.productionStatus)}
                </p>
                {(order.productionStatus === PRODUCTION_STATUSES.SHIPPED || 
                  order.productionStatus === PRODUCTION_STATUSES.AWAITING_CONFIRMATION) && (
                  <button
                    onClick={handleConfirmCompletion}
                    className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
                  >
                    ✅ Принять
                  </button>
                )}
              </div>
              {order.productionStatusUpdatedAt && (
                <p className="text-xs text-gray-500 mt-2">
                  Обновлено: {
                    order.productionStatusUpdatedAt?.toDate ? 
                      order.productionStatusUpdatedAt.toDate().toLocaleString('ru-RU') : 
                      (order.productionStatusUpdatedAt ? new Date(order.productionStatusUpdatedAt).toLocaleString('ru-RU') : 'Не указана')
                  }
                </p>
              )}
            </div>
          )}

          {/* Управление производственным статусом для производителя */}
          {isManufacturer && isAssignedManufacturer && (
            <div className="mb-4">
              {isAwaitingConfirmation ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-green-900">Статус производства:</p>
                    <span className="text-sm font-semibold text-green-700">
                      {getProductionStatusText(order.productionStatus)}
                    </span>
                  </div>
                  <p className="text-xs text-green-600 mt-2">
                    ⏳ Заказ отправлен. Ожидаем подтверждения от заказчика
                  </p>
                </div>
              ) : (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-blue-900">Статус производства:</p>
                    <span className="text-sm text-blue-700">
                      {order.productionStatus ? getProductionStatusText(order.productionStatus) : 'Не установлен'}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedStatus}
                      onChange={(e) => setSelectedStatus(e.target.value)}
                      className="flex-1 text-sm border border-blue-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      disabled={isUpdatingStatus}
                    >
                      {statusOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    
                    <button
                      onClick={handleStatusUpdate}
                      disabled={isUpdatingStatus || selectedStatus === order.productionStatus}
                      className="btn-primary py-2 px-4 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {isUpdatingStatus ? '⏳' : '💾 Обновить'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Изображения заказа */}
          {(() => {
            const imageUrls = order?.imageUrls || order?.images || [];
            const filteredUrls = imageUrls.filter(url => {
              // Строгая проверка: только строки, не пустые, не объекты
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
                          console.error('Ошибка загрузки изображения:', img, 'URL:', imageUrl);
                          e.target.style.display = 'none';
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Модалка отклика */}
      {showResponseModal && (
        <ResponseModal
          order={order}
          currentUser={currentUser}
          existingResponse={myResponse}
          onClose={() => setShowResponseModal(false)}
          onSuccess={() => {
            setShowResponseModal(false);
            loadOrder();
          }}
        />
      )}

      {/* Модалка профиля производителя */}
      {showManufacturerProfile && order.selectedManufacturerId && (
        <ManufacturerProfileModal
          manufacturerId={order.selectedManufacturerId}
          onClose={() => setShowManufacturerProfile(false)}
        />
      )}

      {/* Модалка редактирования заказа */}
      {showEditModal && order && (
        <EditOrderModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          order={order}
          onSuccess={async () => {
            await loadOrder();
            setShowEditModal(false);
            showSuccess('Заказ успешно обновлен');
          }}
        />
      )}

      {/* Модалка просмотра откликов */}
      {showResponsesModal && order && (
        <ResponsesModal
          isOpen={showResponsesModal}
          onClose={() => setShowResponsesModal(false)}
          order={order}
          onSuccess={async () => {
            // Перезагружаем заказ после принятия/отклонения отклика
            await loadOrder();
            // Обновляем заказ в модальном окне
            try {
              const updatedOrder = await getOrderById(order.id);
              setOrder(updatedOrder);
            } catch (error) {
              console.error('Ошибка обновления откликов:', error);
              setShowResponsesModal(false);
            }
          }}
          onOpenChat={(order) => {
            setShowResponsesModal(false);
            const manufacturerId = order.selectedManufacturerId || order.selected_manufacturer_id;
            const manufacturerName = order.selectedManufacturerName || order.selected_manufacturer_name;
            
            navigate('/messenger', { 
              state: { 
                orderId: order.id,
                manufacturerId: manufacturerId,
                manufacturerName: manufacturerName
              } 
            });
          }}
        />
      )}
    </div>
  );
};

export default OrderPage;
