import React, { useState, useEffect } from 'react';
import { getUserById } from '../services/userService';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import LoadingSpinner from './LoadingSpinner';

const ManufacturerProfileModal = ({ manufacturerId, onClose }) => {
  const [manufacturer, setManufacturer] = useState(null);
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(null);

  useEffect(() => {
    loadManufacturerData();
  }, [manufacturerId]);

  const loadManufacturerData = async () => {
    try {
      setLoading(true);
      
      const userData = await getUserById(manufacturerId);
      if (!userData) {
        return;
      }
      setManufacturer(userData);

      // Загружаем данные верификации из обеих коллекций и мержим
      try {
        let mergedVerification = {};
        
        // Загружаем из verification_requests
        const verificationRequestsQuery = query(
          collection(db, 'verification_requests'),
          where('userId', '==', manufacturerId),
          where('status', '==', 'approved')
        );
        const requestsSnapshot = await getDocs(verificationRequestsQuery);
        
        if (!requestsSnapshot.empty) {
          mergedVerification = { ...requestsSnapshot.docs[0].data() };
        }
        
        // Загружаем из старой коллекции verifications для backward compatibility
        const verificationsQuery = query(
          collection(db, 'verifications'),
          where('userId', '==', manufacturerId)
        );
        const verificationsSnapshot = await getDocs(verificationsQuery);
        
        verificationsSnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.status === 'approved') {
            // Мержим данные - legacy поля (productionPhotos, portfolioPhotos) имеют приоритет если новых нет
            mergedVerification = {
              ...mergedVerification,
              ...data,
              // Сохраняем новые поля если они есть
              documents: mergedVerification.documents || data.documents,
              productionPhotos: data.productionPhotos || mergedVerification.productionPhotos,
              portfolioPhotos: data.portfolioPhotos || mergedVerification.portfolioPhotos
            };
          }
        });
        
        if (Object.keys(mergedVerification).length > 0) {
          setVerification(mergedVerification);
        }
      } catch (verificationError) {
        console.warn('Ошибка загрузки данных верификации:', verificationError);
      }
      
    } catch (error) {
      console.error('Ошибка загрузки данных производителя:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-lg p-8">
          <LoadingSpinner />
        </div>
      </div>
    );
  }

  if (!manufacturer) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-lg p-8">
          <p className="text-gray-600">Производитель не найден</p>
          <button onClick={onClose} className="btn-primary mt-4">
            Закрыть
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-lg max-w-4xl w-full my-8">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center rounded-t-lg z-10">
          <h2 className="text-2xl font-bold text-gray-900">Профиль производителя</h2>
          <button 
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-3xl leading-none"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[calc(100vh-200px)] overflow-y-auto">
          <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-2xl font-bold text-gray-900">{manufacturer.company || manufacturer.displayName}</h3>
                <p className="text-gray-600">{manufacturer.email}</p>
              </div>
              {verification && (
                <div className="flex items-center bg-green-100 text-green-800 px-4 py-2 rounded-full">
                  <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span className="font-semibold">Верифицирован</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {manufacturer.phone && (
                <div>
                  <span className="font-semibold text-gray-700">Телефон:</span>
                  <p className="text-gray-900">{manufacturer.phone}</p>
                </div>
              )}
              {(verification?.address || manufacturer.address) && (
                <div>
                  <span className="font-semibold text-gray-700">Адрес:</span>
                  <p className="text-gray-900">{verification?.address || manufacturer.address}</p>
                </div>
              )}
              {manufacturer.experience && (
                <div>
                  <span className="font-semibold text-gray-700">Опыт работы:</span>
                  <p className="text-gray-900">{manufacturer.experience}</p>
                </div>
              )}
              {manufacturer.employees && (
                <div>
                  <span className="font-semibold text-gray-700">Количество работников:</span>
                  <p className="text-gray-900">{manufacturer.employees}</p>
                </div>
              )}
            </div>
          </div>

          {/* Документы и реквизиты */}
          {verification && (
            <div className="bg-gray-50 rounded-lg p-6 space-y-4">
              <h4 className="text-lg font-semibold text-gray-900 mb-3">📋 Документы и реквизиты</h4>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {verification.documents?.innUrl && (
                  <div>
                    <span className="font-semibold text-gray-700">ИНН:</span>
                    <a 
                      href={verification.documents.innUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="block text-blue-600 hover:text-blue-700 underline mt-1"
                    >
                      📄 Посмотреть документ
                    </a>
                  </div>
                )}
                
                {verification.documents?.certificateUrl && (
                  <div>
                    <span className="font-semibold text-gray-700">Свидетельство:</span>
                    <a 
                      href={verification.documents.certificateUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="block text-blue-600 hover:text-blue-700 underline mt-1"
                    >
                      📄 Посмотреть документ
                    </a>
                  </div>
                )}
              </div>

              {verification.bank_details && (
                <div>
                  <span className="font-semibold text-gray-700">Банковские реквизиты:</span>
                  <p className="text-gray-900 mt-1 whitespace-pre-wrap">{verification.bank_details}</p>
                </div>
              )}
            </div>
          )}

          {verification?.documents?.photoUrls && verification.documents.photoUrls.length > 0 && (
            <div>
              <h4 className="text-lg font-semibold text-gray-900 mb-3">📸 Фотографии производства</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {verification.documents.photoUrls.map((url, index) => (
                  <div 
                    key={index}
                    onClick={() => setSelectedImage(url)}
                    className="aspect-square rounded-lg overflow-hidden cursor-pointer hover:opacity-90 transition-opacity"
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
          )}

          {verification && verification.productionPhotos && verification.productionPhotos.length > 0 && (
            <div>
              <h4 className="text-lg font-semibold text-gray-900 mb-3">📸 Фотографии производства</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {verification.productionPhotos.map((url, index) => (
                  <div 
                    key={index}
                    onClick={() => setSelectedImage(url)}
                    className="aspect-square rounded-lg overflow-hidden cursor-pointer hover:opacity-90 transition-opacity"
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
          )}

          {verification?.documents?.portfolioUrls && verification.documents.portfolioUrls.length > 0 && (
            <div>
              <h4 className="text-lg font-semibold text-gray-900 mb-3">🎨 Портфолио работ</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {verification.documents.portfolioUrls.map((url, index) => (
                  <div 
                    key={index}
                    onClick={() => setSelectedImage(url)}
                    className="aspect-square rounded-lg overflow-hidden cursor-pointer hover:opacity-90 transition-opacity"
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
          )}

          {verification && verification.portfolioPhotos && verification.portfolioPhotos.length > 0 && (
            <div>
              <h4 className="text-lg font-semibold text-gray-900 mb-3">🎨 Портфолио работ</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {verification.portfolioPhotos.map((url, index) => (
                  <div 
                    key={index}
                    onClick={() => setSelectedImage(url)}
                    className="aspect-square rounded-lg overflow-hidden cursor-pointer hover:opacity-90 transition-opacity"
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
          )}

          {(verification?.description || manufacturer.description) && (
            <div>
              <h4 className="text-lg font-semibold text-gray-900 mb-3">📝 О производителе</h4>
              <p className="text-gray-700 whitespace-pre-wrap">{verification?.description || manufacturer.description}</p>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 rounded-b-lg">
          <button onClick={onClose} className="w-full btn-primary">
            Закрыть
          </button>
        </div>
      </div>

      {selectedImage && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center p-4 z-[60]"
          onClick={() => setSelectedImage(null)}
        >
          <img 
            src={selectedImage} 
            alt="Увеличенное изображение"
            className="max-w-full max-h-full object-contain"
          />
          <button 
            onClick={() => setSelectedImage(null)}
            className="absolute top-4 right-4 text-white text-4xl hover:text-gray-300"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
};

export default ManufacturerProfileModal;
