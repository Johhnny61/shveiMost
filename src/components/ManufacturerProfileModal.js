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
        let legacyData = null;
        let requestData = null;
        
        // Загружаем из старой коллекции verifications
        const verificationsQuery = query(
          collection(db, 'verifications'),
          where('userId', '==', manufacturerId)
        );
        const verificationsSnapshot = await getDocs(verificationsQuery);
        
        verificationsSnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.status === 'approved') {
            legacyData = data;
          }
        });
        
        // Загружаем из verification_requests (приоритетный источник)
        const verificationRequestsQuery = query(
          collection(db, 'verification_requests'),
          where('userId', '==', manufacturerId),
          where('status', '==', 'approved')
        );
        const requestsSnapshot = await getDocs(verificationRequestsQuery);
        
        if (!requestsSnapshot.empty) {
          requestData = requestsSnapshot.docs[0].data();
        }
        
        // Мержим данные: legacy сначала, потом request данные (приоритет для свежих данных)
        if (legacyData || requestData) {
          // Deep merge для объекта documents с объединением массивов
          const legacyDocs = legacyData?.documents || {};
          const requestDocs = requestData?.documents || {};
          
          const mergedDocuments = {
            ...legacyDocs,
            ...requestDocs,
            // Объединяем массивы photoUrls и portfolioUrls
            photoUrls: [
              ...(legacyDocs.photoUrls || []),
              ...(requestDocs.photoUrls || [])
            ].filter((url, index, self) => url && self.indexOf(url) === index),
            portfolioUrls: [
              ...(legacyDocs.portfolioUrls || []),
              ...(requestDocs.portfolioUrls || [])
            ].filter((url, index, self) => url && self.indexOf(url) === index)
          };
          
          const mergedVerification = {
            ...(legacyData || {}),
            ...(requestData || {}),
            documents: mergedDocuments,
            // Объединяем legacy массивы с новыми если они есть в requestData
            productionPhotos: [
              ...(legacyData?.productionPhotos || []),
              ...(requestData?.productionPhotos || [])
            ].filter((url, index, self) => url && self.indexOf(url) === index),
            portfolioPhotos: [
              ...(legacyData?.portfolioPhotos || []),
              ...(requestData?.portfolioPhotos || [])
            ].filter((url, index, self) => url && self.indexOf(url) === index)
          };
          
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
                {verification && (
                  <p className="text-sm text-gray-600 mt-1">Верифицированный производитель</p>
                )}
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
              {(verification?.address || manufacturer.address) && (
                <div>
                  <span className="font-semibold text-gray-700">📍 Адрес:</span>
                  <p className="text-gray-900">{verification?.address || manufacturer.address}</p>
                </div>
              )}
              {manufacturer.experience && (
                <div>
                  <span className="font-semibold text-gray-700">⏱ Опыт работы:</span>
                  <p className="text-gray-900">{manufacturer.experience}</p>
                </div>
              )}
              {manufacturer.employees && (
                <div>
                  <span className="font-semibold text-gray-700">👥 Количество работников:</span>
                  <p className="text-gray-900">{manufacturer.employees}</p>
                </div>
              )}
              {verification?.createdAt && (
                <div>
                  <span className="font-semibold text-gray-700">📅 На платформе с:</span>
                  <p className="text-gray-900">
                    {verification.createdAt?.toDate?.() 
                      ? verification.createdAt.toDate().toLocaleDateString('ru-RU', { year: 'numeric', month: 'long' })
                      : manufacturer.createdAt?.toDate?.()
                      ? manufacturer.createdAt.toDate().toLocaleDateString('ru-RU', { year: 'numeric', month: 'long' })
                      : 'Недавно'}
                  </p>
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

          {(() => {
            // Объединяем фотографии производства из обоих источников
            const allProductionPhotos = [
              ...(verification?.productionPhotos || []),
              ...(verification?.documents?.photoUrls || [])
            ].filter((url, index, self) => url && self.indexOf(url) === index);
            
            return allProductionPhotos.length > 0 ? (
              <div>
                <h4 className="text-lg font-semibold text-gray-900 mb-3">📸 Фотографии производства</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {allProductionPhotos.map((url, index) => (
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
            ) : null;
          })()}

          {(() => {
            // Объединяем портфолио из обоих источников
            const allPortfolioPhotos = [
              ...(verification?.portfolioPhotos || []),
              ...(verification?.documents?.portfolioUrls || [])
            ].filter((url, index, self) => url && self.indexOf(url) === index);
            
            return allPortfolioPhotos.length > 0 ? (
              <div>
                <h4 className="text-lg font-semibold text-gray-900 mb-3">🎨 Портфолио работ</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {allPortfolioPhotos.map((url, index) => (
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
            ) : null;
          })()}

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
