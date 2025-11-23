import React, { useState } from 'react';
import { acceptResponse, rejectResponse } from '../services/orderService';
import { useDialog } from '../contexts/DialogContext';

/**
 * Модальное окно просмотра откликов на заказ
 * Позволяет заказчику просматривать отклики производителей
 * И принимать или отклонять их
 */
const ResponsesModal = ({ isOpen, onClose, order, onSuccess, onOpenChat }) => {
  const [processing, setProcessing] = useState(null);
  const { confirm, alert: showAlert } = useDialog();

  if (!isOpen || !order) return null;

  // Поддержка разных форматов данных откликов
  const responses = Array.isArray(order.responses) 
    ? order.responses 
    : (order.responses ? [order.responses] : []);
  
  // Дополнительная проверка: если responses пустой массив, но responseCount > 0, 
  // значит отклики не загружены - показываем сообщение об ошибке
  if (responses.length === 0 && order.responseCount > 0) {
    console.warn('Отклики не загружены, хотя responseCount > 0:', order);
  }

  /**
   * Принять отклик производителя
   */
  const handleAcceptResponse = async (response) => {
    const manufacturerName = response.manufacturer_name || response.manufacturerName || 'производителя';
    const proposedPrice = response.proposed_price || response.proposedPrice || 'не указана';
    const proposedDeadline = response.proposed_deadline || response.proposedDeadline || 'не указан';
    
    const confirmed = await confirm(
      `Принять отклик от ${manufacturerName}?\n\nЦена: ${proposedPrice} сом\nСрок: ${proposedDeadline}\n\nВы сможете обсудить детали в чате.`,
      'Подтверждение принятия отклика'
    );

    if (!confirmed) return;

    try {
      const manufacturerId = response.manufacturer_id || response.manufacturerId;
      setProcessing(manufacturerId);

      // Используем сервисную функцию для принятия отклика
      // Передаем responseId (id отклика из базы данных)
      const responseId = response.id || response.responseId;
      if (!responseId) {
        throw new Error('ID отклика не найден');
      }

      await acceptResponse(order.id, responseId);

      await showAlert('Отклик принят! Теперь вы можете общаться с производителем в чате.', 'Успех');
      onSuccess && onSuccess();
      onClose();
    } catch (error) {
      console.error('Ошибка принятия отклика:', error);
      await showAlert('Не удалось принять отклик. Попробуйте еще раз.', 'Ошибка');
    } finally {
      setProcessing(null);
    }
  };

  /**
   * Отклонить отклик производителя
   */
  const handleRejectResponse = async (response) => {
    const manufacturerName = response.manufacturer_name || response.manufacturerName || 'производителя';
    
    const confirmed = await confirm(
      `Отклонить отклик от ${manufacturerName}?`,
      'Подтверждение отклонения'
    );

    if (!confirmed) return;

    try {
      const manufacturerId = response.manufacturer_id || response.manufacturerId;
      setProcessing(manufacturerId);

      // Используем сервисную функцию для отклонения отклика
      // Передаем responseId (id отклика из базы данных)
      const responseId = response.id || response.responseId;
      if (!responseId) {
        throw new Error('ID отклика не найден');
      }

      await rejectResponse(order.id, responseId);

      await showAlert('Отклик отклонен', 'Выполнено');
      onSuccess && onSuccess();
    } catch (error) {
      console.error('Ошибка отклонения отклика:', error);
      await showAlert('Не удалось отклонить отклик. Попробуйте еще раз.', 'Ошибка');
    } finally {
      setProcessing(null);
    }
  };

  /**
   * Открыть чат с производителем
   */
  const handleOpenChat = (response) => {
    // Создаем временный объект заказа с данными производителя
    const manufacturerId = response.manufacturer_id || response.manufacturerId;
    const manufacturerName = response.manufacturer_name || response.manufacturerName;
    
    const tempOrder = {
      ...order,
      selectedManufacturerId: manufacturerId,
      selectedManufacturerName: manufacturerName
    };
    onOpenChat && onOpenChat(tempOrder);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black bg-opacity-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
          <h2 className="text-2xl font-bold text-gray-900">
            📋 Отклики на заказ "{order.title}"
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl"
            disabled={processing}
          >
            ×
          </button>
        </div>

        <div className="p-6">
          {responses.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📭</div>
              <h3 className="text-xl font-semibold text-gray-800 mb-2">Пока нет откликов</h3>
              <p className="text-gray-600">
                Производители еще не откликнулись на ваш заказ
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-gray-600 mb-4">
                Получено откликов: <strong>{responses.length}</strong>
              </p>

              {responses.map((response, index) => {
                // Поддержка разных форматов полей из backend
                const manufacturerId = response.manufacturer_id || response.manufacturerId;
                const manufacturerName = response.manufacturer_name || response.manufacturerName || response.manufacturer_name;
                const proposedPrice = response.proposed_price || response.proposedPrice;
                const proposedDeadline = response.proposed_deadline || response.proposedDeadline;
                const message = response.message || response.comments || '';
                const submittedAt = response.submitted_at || response.submittedAt;
                const isVerified = response.manufacturer_verified || response.manufacturerVerified;
                
                return (
                  <div
                    key={`${manufacturerId || response.id}-${index}`}
                    className="card border-2 border-gray-200 hover:border-blue-300 transition duration-200"
                  >
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center mb-2">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {manufacturerName || 'Неизвестный производитель'}
                          </h3>
                          {isVerified && (
                            <span className="ml-2 text-green-600" title="Верифицированный производитель">
                              ✅
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3 text-sm text-gray-600">
                          <p>
                            <strong>Цена:</strong> {proposedPrice ? proposedPrice.toLocaleString() : 'Не указана'} сом
                          </p>
                          <p>
                            <strong>Срок выполнения:</strong> {proposedDeadline || 'Не указан'}
                          </p>
                          <p className="col-span-full">
                            <strong>Дата отклика:</strong> {
                              submittedAt?.toDate ? 
                                submittedAt.toDate().toLocaleString('ru-RU') : 
                                (submittedAt ? new Date(submittedAt).toLocaleString('ru-RU') : 'Не указана')
                            }
                          </p>
                        </div>

                        {message && (
                          <div className="bg-gray-50 rounded-lg p-3 mb-3">
                            <p className="text-sm text-gray-700">
                              <strong>Комментарий:</strong>
                            </p>
                            <p className="text-sm text-gray-600 mt-1">{message}</p>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col space-y-2 sm:w-auto w-full">
                        <button
                          onClick={() => handleAcceptResponse(response)}
                          disabled={processing === manufacturerId || order.selectedManufacturerId}
                          className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm"
                        >
                          {processing === manufacturerId ? 'Обработка...' : '✅ Принять'}
                        </button>

                        <button
                          onClick={() => handleOpenChat(response)}
                          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm"
                        >
                          💬 Написать
                        </button>

                        <button
                          onClick={() => handleRejectResponse(response)}
                          disabled={processing === manufacturerId || order.selectedManufacturerId}
                          className="bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition duration-200 text-sm"
                        >
                          {processing === manufacturerId ? 'Обработка...' : '❌ Отклонить'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {order.selectedManufacturerId && (
            <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-blue-800">
                ℹ️ Вы уже выбрали производителя для этого заказа.
                Новые отклики не могут быть приняты.
              </p>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-gray-50 px-6 py-4 border-t border-gray-200">
          <button
            onClick={onClose}
            className="btn-secondary w-full sm:w-auto"
            disabled={processing}
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResponsesModal;
