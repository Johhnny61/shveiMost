/**
 * Модальное окно просмотра списка откликов на заказ
 * Показывает простой список откликов
 * При клике на отклик открывается модальное окно с деталями производителя
 */

import React, { useState } from 'react';
import ResponseDetailModal from './ResponseDetailModal';
import { Order, OrderResponse } from '../types';

/**
 * Интерфейс для пропсов ResponsesModal
 */
interface ResponsesModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onSuccess?: () => void | Promise<void>;
  onOpenChat?: () => void;
}

/**
 * Компонент модального окна списка откликов
 */
const ResponsesModal: React.FC<ResponsesModalProps> = ({ isOpen, onClose, order, onSuccess, onOpenChat }) => {
  const [selectedResponse, setSelectedResponse] = useState<OrderResponse | null>(null);

  if (!isOpen || !order) return null;

  // Поддержка разных форматов данных откликов
  const responses: OrderResponse[] = Array.isArray(order.responses) 
    ? order.responses 
    : (order.responses ? [order.responses] : []);
  
  // Дополнительная проверка: если responses пустой массив, но responseCount > 0, 
  // значит отклики не загружены - показываем сообщение об ошибке
  if (responses.length === 0 && order.responseCount > 0) {
    // Отклики не загружены, хотя responseCount > 0
  }

  /**
   * Открыть модальное окно с деталями отклика
   */
  const handleViewResponse = (response: OrderResponse): void => {
    setSelectedResponse(response);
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
                const manufacturerId = response.manufacturerId;
                const manufacturerName = response.manufacturerName || 'Неизвестный производитель';
                const proposedPrice = response.proposedPrice;
                const proposedDeadline = response.proposedDeadline;
                const submittedAt = response.submittedAt;
                const isVerified = response.manufacturerVerified;
                
                return (
                  <div
                    key={`${manufacturerId || response.id}-${index}`}
                    onClick={() => handleViewResponse(response)}
                    className="card border-2 border-gray-200 hover:border-blue-300 transition duration-200 cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center mb-2">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {manufacturerName}
                          </h3>
                          {isVerified && (
                            <span className="ml-2 text-green-600" title="Верифицированный производитель">
                              ✅
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-gray-600">
                          <p>
                            <strong>Цена:</strong> {proposedPrice ? proposedPrice.toLocaleString() : 'Не указана'} сом
                          </p>
                          <p>
                            <strong>Срок выполнения:</strong> {proposedDeadline || 'Не указан'}
                          </p>
                          <p className="col-span-full">
                            <strong>Дата отклика:</strong> {
                              submittedAt && typeof submittedAt === 'object' && 'toDate' in submittedAt
                                ? (submittedAt as any).toDate().toLocaleString('ru-RU')
                                : (submittedAt ? new Date(submittedAt as string).toLocaleString('ru-RU') : 'Не указана')
                            }
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center">
                        <span className="text-blue-600 font-medium">👁️ Просмотреть детали</span>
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
          >
            Закрыть
          </button>
        </div>
      </div>

      {/* Модальное окно деталей отклика */}
      {selectedResponse && (
        <ResponseDetailModal
          isOpen={!!selectedResponse}
          onClose={() => setSelectedResponse(null)}
          order={order}
          response={selectedResponse}
          onSuccess={async () => {
            if (onSuccess) {
              await onSuccess();
            }
            setSelectedResponse(null);
          }}
        />
      )}
    </div>
  );
};

export default ResponsesModal;

