import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUserById } from '../services/userService';
import { acceptResponse, rejectResponse } from '../services/orderService';
import { useDialog } from '../contexts/DialogContext';
import LoadingSpinner from './LoadingSpinner';

/**
 * Модальное окно детального просмотра отклика производителя
 * Показывает подробную информацию о производителе (документы, ИНН, устав и т.д.)
 * Содержит кнопки управления откликом (принять/отклонить/написать)
 */
const ResponseDetailModal = ({ isOpen, onClose, order, response, onSuccess }) => {
  const navigate = useNavigate();
  const { confirm, alert: showAlert } = useDialog();
  const [manufacturer, setManufacturer] = useState(null);
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);

  useEffect(() => {
    if (isOpen && response) {
      loadManufacturerData();
    }
  }, [isOpen, response]);

  /**
   * Загружает данные производителя и верификации
   */
  const loadManufacturerData = async () => {
    try {
      setLoading(true);
      const manufacturerId = response.manufacturer_id || response.manufacturerId;
      
      if (!manufacturerId) {
        console.error('ID производителя не найден');
        return;
      }

      const userData = await getUserById(manufacturerId);
      if (!userData) {
        return;
      }
      
      setManufacturer(userData);

      // Данные верификации приходят вместе с данными пользователя
      if (userData.verification) {
        setVerification(userData.verification);
      } else {
        setVerification(null);
      }
    } catch (error) {
      console.error('Ошибка загрузки данных производителя:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Принять отклик производителя
   */
  const handleAcceptResponse = async () => {
    const manufacturerName = response.manufacturer_name || response.manufacturerName || 'производителя';
    const proposedPrice = response.proposed_price || response.proposedPrice || 'не указана';
    const proposedDeadline = response.proposed_deadline || response.proposedDeadline || 'не указан';
    
    const confirmed = await confirm(
      `Принять отклик от ${manufacturerName}?\n\nЦена: ${proposedPrice} сом\nСрок: ${proposedDeadline}\n\nВы сможете обсудить детали в чате.`,
      'Подтверждение принятия отклика'
    );

    if (!confirmed) return;

    try {
      setProcessing(true);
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
      setProcessing(false);
    }
  };

  /**
   * Отклонить отклик производителя
   */
  const handleRejectResponse = async () => {
    const manufacturerName = response.manufacturer_name || response.manufacturerName || 'производителя';
    
    const confirmed = await confirm(
      `Отклонить отклик от ${manufacturerName}?`,
      'Подтверждение отклонения'
    );

    if (!confirmed) return;

    try {
      setProcessing(true);
      const responseId = response.id || response.responseId;
      if (!responseId) {
        throw new Error('ID отклика не найден');
      }

      await rejectResponse(order.id, responseId);
      await showAlert('Отклик отклонен', 'Выполнено');
      onSuccess && onSuccess();
      onClose();
    } catch (error) {
      console.error('Ошибка отклонения отклика:', error);
      await showAlert('Не удалось отклонить отклик. Попробуйте еще раз.', 'Ошибка');
    } finally {
      setProcessing(false);
    }
  };

  /**
   * Открыть чат с производителем
   */
  const handleOpenChat = () => {
    const manufacturerId = response.manufacturer_id || response.manufacturerId;
    const manufacturerName = response.manufacturer_name || response.manufacturerName;
    
    onClose();
    navigate('/messenger', { 
      state: { 
        orderId: order.id,
        manufacturerId: manufacturerId,
        manufacturerName: manufacturerName
      } 
    });
  };

  if (!isOpen || !response) return null;

  const manufacturerId = response.manufacturer_id || response.manufacturerId;
  const manufacturerName = response.manufacturer_name || response.manufacturerName || 'Неизвестный производитель';
  const proposedPrice = response.proposed_price || response.proposedPrice;
  const proposedDeadline = response.proposed_deadline || response.proposedDeadline;
  const message = response.message || response.comments || '';
  const submittedAt = response.submitted_at || response.submittedAt;
  const isVerified = response.manufacturer_verified || response.manufacturerVerified || manufacturer?.verified;

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black bg-opacity-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg p-8">
          <LoadingSpinner />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black bg-opacity-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">
            Детали отклика от {manufacturerName}
          </h2>
          <button 
            onClick={onClose}
            className="text-gray-400 hover:text-gray-500 text-2xl font-bold"
            disabled={processing}
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Информация об отклике */}
          <div className="bg-blue-50 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Информация об отклике</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Предложенная цена</p>
                <p className="font-medium text-lg">{proposedPrice ? proposedPrice.toLocaleString() : 'Не указана'} сом</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Срок выполнения</p>
                <p className="font-medium">{proposedDeadline || 'Не указан'}</p>
              </div>
              <div className="col-span-full">
                <p className="text-sm text-gray-500">Дата отклика</p>
                <p className="font-medium">
                  {submittedAt?.toDate ? 
                    submittedAt.toDate().toLocaleString('ru-RU') : 
                    (submittedAt ? new Date(submittedAt).toLocaleString('ru-RU') : 'Не указана')}
                </p>
              </div>
              {message && (
                <div className="col-span-full">
                  <p className="text-sm text-gray-500 mb-2">Комментарий</p>
                  <p className="font-medium bg-white rounded p-3">{message}</p>
                </div>
              )}
            </div>
          </div>

          {/* Основная информация о производителе */}
          {manufacturer && (
            <div className="bg-gray-50 rounded-lg p-4">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Основная информация</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-500">Название компании</p>
                  <p className="font-medium">{manufacturer.company || 'Не указано'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Контактное лицо</p>
                  <p className="font-medium">{manufacturer.name}</p>
                </div>
                <div className="col-span-full">
                  <p className="text-sm text-gray-500">Статус верификации</p>
                  <div className="flex items-center space-x-2 mt-1">
                    {isVerified ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        ✅ Верифицирован
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                        ⏳ Не верифицирован
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Дополнительная информация */}
          {verification && (
            <div className="bg-gray-50 rounded-lg p-4">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Дополнительная информация</h3>
              <div className="space-y-4">
                {verification.address && (
                  <div>
                    <p className="text-sm text-gray-500">Адрес</p>
                    <p className="font-medium">{verification.address}</p>
                  </div>
                )}
                {verification.description && (
                  <div>
                    <p className="text-sm text-gray-500">Описание</p>
                    <p className="font-medium">{verification.description}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Документы */}
          {verification && verification.documents && (
            <div className="bg-gray-50 rounded-lg p-4">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Документы</h3>
              <div className="space-y-4">
                {verification.documents.inn && (
                  <div>
                    <p className="text-sm text-gray-500 mb-2">ИНН</p>
                    <a 
                      href={verification.documents.inn} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:text-blue-800 underline"
                    >
                      Открыть ИНН
                    </a>
                    <img 
                      src={verification.documents.inn} 
                      alt="ИНН"
                      className="mt-2 max-w-full h-auto rounded cursor-pointer border border-gray-200"
                      onClick={() => setSelectedImage(verification.documents.inn)}
                    />
                  </div>
                )}
                {verification.documents.certificate && (
                  <div>
                    <p className="text-sm text-gray-500 mb-2">Свидетельство о регистрации (Устав)</p>
                    <a 
                      href={verification.documents.certificate} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:text-blue-800 underline"
                    >
                      Открыть свидетельство
                    </a>
                    <img 
                      src={verification.documents.certificate} 
                      alt="Свидетельство о регистрации"
                      className="mt-2 max-w-full h-auto rounded cursor-pointer border border-gray-200"
                      onClick={() => setSelectedImage(verification.documents.certificate)}
                    />
                  </div>
                )}
                {verification.documents.photos && Array.isArray(verification.documents.photos) && verification.documents.photos.length > 0 && (
                  <div>
                    <p className="text-sm text-gray-500 mb-2">Фотографии производства</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {verification.documents.photos.map((photoUrl, index) => (
                        <img 
                          key={index}
                          src={photoUrl} 
                          alt={`Фото производства ${index + 1}`}
                          className="w-full h-auto rounded cursor-pointer hover:opacity-80 border border-gray-200"
                          onClick={() => setSelectedImage(photoUrl)}
                        />
                      ))}
                    </div>
                  </div>
                )}
                {verification.documents.portfolio && Array.isArray(verification.documents.portfolio) && verification.documents.portfolio.length > 0 && (
                  <div>
                    <p className="text-sm text-gray-500 mb-2">Портфолио</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {verification.documents.portfolio.map((portfolioUrl, index) => (
                        <img 
                          key={index}
                          src={portfolioUrl} 
                          alt={`Портфолио ${index + 1}`}
                          className="w-full h-auto rounded cursor-pointer hover:opacity-80 border border-gray-200"
                          onClick={() => setSelectedImage(portfolioUrl)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer с кнопками управления */}
        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleAcceptResponse}
              disabled={processing || order.selectedManufacturerId || order.selected_manufacturer_id}
              className="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
            >
              {processing ? 'Обработка...' : '✅ Принять отклик'}
            </button>
            <button
              onClick={handleOpenChat}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
            >
              💬 Написать производителю
            </button>
            <button
              onClick={handleRejectResponse}
              disabled={processing || order.selectedManufacturerId || order.selected_manufacturer_id}
              className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
            >
              {processing ? 'Обработка...' : '❌ Отклонить отклик'}
            </button>
          </div>
        </div>
      </div>

      {/* Image Modal */}
      {selectedImage && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-60"
          onClick={() => setSelectedImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <button
              onClick={() => setSelectedImage(null)}
              className="absolute top-4 right-4 text-white text-2xl font-bold hover:text-gray-300"
            >
              ×
            </button>
            <img 
              src={selectedImage} 
              alt="Увеличенное изображение"
              className="max-w-full max-h-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ResponseDetailModal;

