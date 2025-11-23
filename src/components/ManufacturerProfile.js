import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useManufacturerProfile } from '../hooks/useManufacturerProfile';
import { getMyPaymentRequests } from '../services/userService';
import LoadingSpinner from './LoadingSpinner';

/**
 * Компонент профиля производителя
 * Включает управление верификацией, подпиской и информацией о компании
 * Три раздела: Информация, Документы & Фото, Подписка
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
  const { profile, verification, loading, error, refresh } = useManufacturerProfile(currentUser?.id, currentUser?.id);
  const [selectedImage, setSelectedImage] = useState(null);
  const [hasPendingPayment, setHasPendingPayment] = useState(false);

  // Проверяем наличие pending заявки на оплату
  useEffect(() => {
    const checkPendingPayment = async () => {
      try {
        const paymentRequests = await getMyPaymentRequests();
        const requestsArray = Array.isArray(paymentRequests) ? paymentRequests : [];
        const pendingPayment = requestsArray.find(req => req.status === 'pending');
        setHasPendingPayment(!!pendingPayment);
      } catch (error) {
        console.error('Ошибка проверки заявки на оплату:', error);
        setHasPendingPayment(false);
      }
    };

    if (currentUser?.id) {
      checkPendingPayment();
      // Перепроверяем каждые 5 секунд, чтобы обновить статус после отправки заявки
      const interval = setInterval(checkPendingPayment, 5000);
      return () => clearInterval(interval);
    }
  }, [currentUser?.id]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-center items-center py-12">
          <LoadingSpinner />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Подразделы профиля */}
      <div className="flex gap-2 mb-6 overflow-x-auto border-b border-gray-200">
        {[
          { id: 'info', name: 'Информация', icon: '📋' },
          { id: 'documents', name: 'Документы & Фото', icon: '📸' },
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

      {/* Информация о компании */}
      {profileSection === 'info' && (
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-gray-900">Информация о компании</h2>
            {isVerified && (
              <span className="inline-flex items-center px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                Верифицирован
              </span>
            )}
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Название компании</label>
              <p className="text-lg text-gray-900">{profile?.company || 'Не указано'}</p>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Email</label>
              <p className="text-lg text-gray-900">{profile?.email}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Телефон</label>
              <p className="text-lg text-gray-900">{profile?.phone || 'Не указан'}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Адрес</label>
              <p className="text-lg text-gray-900">{verification?.address || profile?.address || 'Не указан'}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Опыт работы</label>
              <p className="text-lg text-gray-900">{profile?.experience || 'Не указан'}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Количество работников</label>
              <p className="text-lg text-gray-900">{profile?.employees || 'Не указано'}</p>
            </div>

            {profile?.description && (
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-600 mb-1">Описание</label>
                <p className="text-gray-900">{profile.description}</p>
              </div>
            )}

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-600 mb-1">Статус подписки</label>
              <p className="text-lg">
                {hasActiveSubscription ? (
                  <span className="text-green-600">✅ Активна</span>
                ) : (
                  <span className="text-red-600">❌ Неактивна</span>
                )}
              </p>
            </div>
          </div>
            
          <div className="mt-6 pt-6 border-t border-gray-200">
            <button
              onClick={logout}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
            >
              🚪 Выйти из аккаунта
            </button>
          </div>
        </div>
      )}

      {/* Документы и фото */}
      {profileSection === 'documents' && (
        <div className="space-y-6">
          {isVerified && verification ? (
            <>
              {/* Документы и реквизиты */}
              <div className="card">
                <h3 className="text-xl font-bold text-gray-900 mb-4">📋 Документы и реквизиты</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  {verification.documents?.innUrl && (
                    <div className="bg-gray-50 rounded-lg p-4">
                      <span className="block font-semibold text-gray-700 mb-2">ИНН:</span>
                      <a 
                        href={verification.documents.innUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-flex items-center text-blue-600 hover:text-blue-700 underline"
                      >
                        📄 Посмотреть документ
                      </a>
                    </div>
                  )}
                  
                  {verification.documents?.certificateUrl && (
                    <div className="bg-gray-50 rounded-lg p-4">
                      <span className="block font-semibold text-gray-700 mb-2">Свидетельство:</span>
                      <a 
                        href={verification.documents.certificateUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-flex items-center text-blue-600 hover:text-blue-700 underline"
                      >
                        📄 Посмотреть документ
                      </a>
                    </div>
                  )}
                </div>

                {verification.bank_details && (
                  <div className="bg-gray-50 rounded-lg p-4">
                    <span className="block font-semibold text-gray-700 mb-2">Банковские реквизиты:</span>
                    <p className="text-gray-900 whitespace-pre-wrap">{verification.bank_details}</p>
                  </div>
                )}

                <button
                  onClick={() => setShowVerificationForm(true)}
                  className="mt-6 w-full btn-secondary"
                >
                  ✏️ Обновить данные верификации
                </button>
              </div>

              {/* Фотографии производства */}
              {(() => {
                const allProductionPhotos = [
                  ...(verification?.productionPhotos || []),
                  ...(verification?.documents?.photoUrls || [])
                ].filter((url, index, self) => url && self.indexOf(url) === index);
                
                return allProductionPhotos.length > 0 ? (
                  <div className="card">
                    <h3 className="text-xl font-bold text-gray-900 mb-4">📸 Фотографии производства ({allProductionPhotos.length})</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {allProductionPhotos.map((url, index) => (
                        <div 
                          key={index}
                          onClick={() => setSelectedImage(url)}
                          className="aspect-square rounded-lg overflow-hidden cursor-pointer hover:opacity-90 transition-opacity bg-gray-100"
                        >
                          <img 
                            src={url} 
                            alt={`Производство ${index + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null;
              })()}

              {/* Портфолио работ */}
              {(() => {
                const allPortfolioPhotos = [
                  ...(verification?.portfolioPhotos || []),
                  ...(verification?.documents?.portfolioUrls || [])
                ].filter((url, index, self) => url && self.indexOf(url) === index);
                
                return allPortfolioPhotos.length > 0 ? (
                  <div className="card">
                    <h3 className="text-xl font-bold text-gray-900 mb-4">🎨 Портфолио работ ({allPortfolioPhotos.length})</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {allPortfolioPhotos.map((url, index) => (
                        <div 
                          key={index}
                          onClick={() => setSelectedImage(url)}
                          className="aspect-square rounded-lg overflow-hidden cursor-pointer hover:opacity-90 transition-opacity bg-gray-100"
                        >
                          <img 
                            src={url} 
                            alt={`Портфолио ${index + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null;
              })()}
            </>
          ) : (
            <div className="card">
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
                <h3 className="text-lg font-medium text-yellow-800 mb-2">Требуется верификация</h3>
                <p className="text-yellow-700 mb-4">
                  Для просмотра документов и фото необходимо пройти верификацию.
                </p>
                <button
                  onClick={() => setShowVerificationForm(true)}
                  className="btn-primary"
                >
                  ✅ Подать заявку на верификацию
                </button>
              </div>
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
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
                <div className="text-5xl mb-4">💳</div>
                <h3 className="text-xl font-bold text-green-800 mb-2">Подписка активна!</h3>
                <p className="text-green-700">У вас есть доступ ко всем заказам на платформе</p>
                {profile?.subscriptionEnd && (
                  <p className="text-sm text-green-600 mt-2">
                    Действует до: {new Date(profile.subscriptionEnd).toLocaleDateString('ru-RU')}
                  </p>
                )}
              </div>
              <button
                onClick={() => setShowPaymentModal(true)}
                className="w-full btn-primary"
              >
                💳 Продлить подписку
              </button>
            </div>
          ) : hasPendingPayment ? (
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-6 text-center">
              <div className="text-5xl mb-4">⏳</div>
              <h3 className="text-xl font-bold text-orange-800 mb-2">Ожидает подтверждения Администратором</h3>
              <p className="text-orange-700">
                Ваша заявка на оплату подписки находится на рассмотрении. Ожидайте подтверждения администратора.
              </p>
            </div>
          ) : (
            <div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
                <h3 className="text-lg font-medium text-blue-800 mb-2">Требуется оплата подписки</h3>
                <p className="text-blue-700">
                  Для доступа к ленте заказов необходимо оплатить месячную или квартальную подписку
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

      {/* Модалка просмотра изображения */}
      {selectedImage && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center p-4 z-50"
          onClick={() => setSelectedImage(null)}
        >
          <div className="relative max-w-5xl max-h-full">
            <button 
              onClick={() => setSelectedImage(null)}
              className="absolute top-4 right-4 text-white hover:text-gray-300 text-4xl leading-none z-10"
            >
              ×
            </button>
            <img 
              src={selectedImage} 
              alt="Просмотр"
              className="max-w-full max-h-[90vh] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ManufacturerProfile;
