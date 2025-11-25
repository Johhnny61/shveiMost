/**
 * Модальное окно профиля производителя
 * Показывает подробную информацию о производителе
 */

import React, { useState, useEffect } from 'react';
import { getUserById } from '../services/userService';
import LoadingSpinner from './LoadingSpinner';
import { User } from '../types';

/**
 * Интерфейс для пропсов ManufacturerProfileModal
 */
interface ManufacturerProfileModalProps {
  manufacturerId: string;
  onClose: () => void;
}

/**
 * Интерфейс для данных верификации
 */
interface VerificationData {
  address?: string;
  description?: string;
  documents?: {
    inn?: string;
    certificate?: string;
    photos?: string[];
    portfolio?: string[];
  };
}

/**
 * Компонент модального окна профиля производителя
 */
const ManufacturerProfileModal: React.FC<ManufacturerProfileModalProps> = ({ manufacturerId, onClose }) => {
  const [manufacturer, setManufacturer] = useState<User | null>(null);
  const [verification, setVerification] = useState<VerificationData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  useEffect(() => {
    loadManufacturerData();
  }, [manufacturerId]);

  /**
   * Загружает данные производителя
   */
  const loadManufacturerData = async (): Promise<void> => {
    try {
      setLoading(true);
      
      const userData = await getUserById(manufacturerId);
      if (!userData) {
        return;
      }
      setManufacturer(userData);

      // Данные верификации теперь приходят вместе с данными пользователя
      if ((userData as any).verification) {
        setVerification((userData as any).verification);
      } else {
        setVerification(null);
      }
      
    } catch (error) {
      // Игнорируем ошибки загрузки
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8">
          <LoadingSpinner />
        </div>
      </div>
    );
  }

  if (!manufacturer) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8 max-w-md">
          <p className="text-red-600">Производитель не найден</p>
          <button
            onClick={onClose}
            className="mt-4 px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"
          >
            Закрыть
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">
            Профиль производителя
          </h2>
          <button 
            onClick={onClose}
            className="text-gray-400 hover:text-gray-500 text-2xl font-bold"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Basic Information */}
          <div className="bg-gray-50 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Основная информация</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Название компании</p>
                <p className="font-medium">{(manufacturer as any).company || 'Не указано'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Контактное лицо</p>
                <p className="font-medium">{manufacturer.name}</p>
              </div>
              {manufacturer.email && (
                <div>
                  <p className="text-sm text-gray-500">Email</p>
                  <p className="font-medium">{manufacturer.email}</p>
                </div>
              )}
              {manufacturer.phone && (
                <div>
                  <p className="text-sm text-gray-500">Телефон</p>
                  <p className="font-medium">{manufacturer.phone}</p>
                </div>
              )}
            </div>
          </div>

          {/* Verification Status */}
          <div className="bg-gray-50 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Статус верификации</h3>
            <div className="flex items-center space-x-2">
              {manufacturer.verified ? (
                <>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                    ✅ Верифицирован
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                  ⏳ Не верифицирован
                </span>
              )}
            </div>
          </div>

          {/* Additional Information */}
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

          {/* Documents */}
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
                      className="mt-2 max-w-full h-auto rounded cursor-pointer"
                      onClick={() => setSelectedImage(verification.documents!.inn!)}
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
                      className="mt-2 max-w-full h-auto rounded cursor-pointer"
                      onClick={() => setSelectedImage(verification.documents!.certificate!)}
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
                          className="w-full h-auto rounded cursor-pointer hover:opacity-80"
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
                          className="w-full h-auto rounded cursor-pointer hover:opacity-80"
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

        {/* Footer */}
        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4">
          <div className="flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600 transition-colors"
            >
            Закрыть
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

export default ManufacturerProfileModal;

