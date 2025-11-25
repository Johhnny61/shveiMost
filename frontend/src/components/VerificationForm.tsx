/**
 * Компонент формы подачи заявки на верификацию производителя
 * Позволяет производителям загружать документы и отправлять заявку администратору
 */

import React, { useState, ChangeEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { submitVerificationRequest } from '../services/userService';
import { uploadImage, uploadImages } from '../services/uploadService';

/**
 * Интерфейс для пропсов VerificationForm
 */
interface VerificationFormProps {
  onClose: () => void;
  onSuccess?: () => void;
}

/**
 * Интерфейс для данных формы
 */
interface VerificationFormData {
  manufacturerName: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  description: string;
  bankDetails: string;
}

/**
 * Интерфейс для файлов
 */
interface VerificationFiles {
  inn: File | null;
  certificate: File | null;
  photos: File[];
  portfolio: File[];
}

/**
 * Компонент формы верификации
 */
const VerificationForm: React.FC<VerificationFormProps> = ({ onClose, onSuccess }) => {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [step, setStep] = useState<number>(1); // 1: данные, 2: документы, 3: подтверждение

  // Данные формы
  const [formData, setFormData] = useState<VerificationFormData>({
    manufacturerName: currentUser?.company || currentUser?.name || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    company: currentUser?.company || '',
    address: '',
    description: '',
    bankDetails: ''
  });

  // Файлы документов
  const [files, setFiles] = useState<VerificationFiles>({
    inn: null,
    certificate: null,
    photos: [],
    portfolio: []
  });

  /**
   * Обработчик изменения данных формы
   */
  const handleInputChange = (field: keyof VerificationFormData, value: string): void => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  /**
   * Обработчик выбора одного файла
   */
  const handleFileSelect = (field: 'inn' | 'certificate', file: File | null): void => {
    if (file) {
      // Проверяем тип файла
      if (!file.type.startsWith('image/')) {
        setError(`Файл "${field}" должен быть изображением`);
        return;
      }
      
      // Проверяем размер файла (максимум 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setError(`Размер файла "${field}" не должен превышать 10MB`);
        return;
      }

      setFiles(prev => ({ ...prev, [field]: file }));
      setError('');
    }
  };

  /**
   * Обработчик выбора множественных файлов
   */
  const handleMultipleFileSelect = (field: 'photos' | 'portfolio', fileList: FileList | null): void => {
    if (!fileList) return;
    
    const fileArray = Array.from(fileList);
    
    // Проверяем количество файлов
    if (field === 'photos' && fileArray.length < 3) {
      setError('Загрузите минимум 3 фотографии цеха');
      return;
    }
    
    if (field === 'photos' && fileArray.length > 10) {
      setError('Максимум 10 фотографий цеха');
      return;
    }

    if (field === 'portfolio' && fileArray.length > 15) {
      setError('Максимум 15 примеров работ');
      return;
    }

    // Проверяем каждый файл
    for (const file of fileArray) {
      if (!file.type.startsWith('image/')) {
        setError('Все файлы должны быть изображениями');
        return;
      }
      
      if (file.size > 10 * 1024 * 1024) {
        setError('Размер каждого файла не должен превышать 10MB');
        return;
      }
    }

    setFiles(prev => ({ ...prev, [field]: fileArray }));
    setError('');
  };

  /**
   * Валидация формы
   */
  const validateForm = (): boolean => {
    if (!formData.manufacturerName.trim()) {
      setError('Укажите название производителя');
      return false;
    }
    if (!formData.email.trim()) {
      setError('Укажите email');
      return false;
    }
    if (!formData.phone.trim()) {
      setError('Укажите телефон');
      return false;
    }
    if (!files.inn) {
      setError('Загрузите фото ИНН');
      return false;
    }
    if (!files.certificate) {
      setError('Загрузите свидетельство о регистрации');
      return false;
    }
    if (!files.photos || files.photos.length < 3) {
      setError('Загрузите минимум 3 фотографии цеха');
      return false;
    }
    return true;
  };

  /**
   * Отправка заявки на верификацию
   */
  const handleSubmit = async (): Promise<void> => {
    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);
      setError('');

      // Загружаем файлы и получаем их URL
      const documents: Record<string, string | string[]> = {};
      
      try {
        // Загружаем ИНН
        if (files.inn) {
          const innResult = await uploadImage(files.inn);
          documents.inn = innResult.url;
        }
        
        // Загружаем свидетельство о регистрации
        if (files.certificate) {
          const certResult = await uploadImage(files.certificate);
          documents.certificate = certResult.url;
        }
        
        // Загружаем фотографии цеха
        if (files.photos && files.photos.length > 0) {
          const photosResult = await uploadImages(files.photos);
          documents.photos = photosResult.urls || [];
        }
        
        // Загружаем портфолио (если есть)
        if (files.portfolio && files.portfolio.length > 0) {
          const portfolioResult = await uploadImages(files.portfolio);
          documents.portfolio = portfolioResult.urls || [];
        }
      } catch (uploadError: any) {
        throw new Error(`Ошибка загрузки файлов: ${uploadError.message || 'Не удалось загрузить файлы. Проверьте размер файлов (максимум 10MB каждый).'}`);
      }

      // Формируем данные для отправки
      const verificationData = {
        manufacturerName: formData.manufacturerName,
        email: formData.email,
        phone: formData.phone,
        company: formData.company || null,
        address: formData.address || null,
        description: formData.description || null,
        documents: documents
      };

      // Отправляем заявку
      await submitVerificationRequest(verificationData);
      
      if (onSuccess) {
        onSuccess();
      }
      
      alert('✅ Заявка на верификацию отправлена!\nВаши документы будут проверены в течение 24-48 часов.');
      
      onClose();
      
    } catch (error: any) {
      const errorMessage = error.message || 'Неизвестная ошибка';
      
      // Показываем понятное сообщение об ошибке
      if (errorMessage.includes('Размер файла') || errorMessage.includes('10MB')) {
        setError('Ошибка: Размер одного или нескольких файлов превышает 10MB. Пожалуйста, уменьшите размер файлов и попробуйте снова.');
      } else if (errorMessage.includes('тип файла') || errorMessage.includes('mimetype')) {
        setError('Ошибка: Недопустимый тип файла. Разрешены только изображения (JPEG, PNG, GIF, WebP).');
      } else {
        setError('Ошибка отправки заявки: ' + errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  /**
   * Переход к следующему шагу
   */
  const handleNextStep = (): void => {
    if (step === 1) {
      // Валидация основных данных
      if (!formData.manufacturerName.trim() || !formData.email.trim() || !formData.phone.trim()) {
        setError('Заполните все обязательные поля');
        return;
      }
    }
    setStep(step + 1);
    setError('');
  };

  /**
   * Возврат к предыдущему шагу
   */
  const handlePrevStep = (): void => {
    if (step > 1) {
      setStep(step - 1);
      setError('');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-4xl mx-4 max-h-screen overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">
            ✅ Заявка на верификацию
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        {/* Индикатор шагов */}
        <div className="flex items-center justify-center mb-8">
          {[1, 2, 3].map((stepNumber) => (
            <React.Fragment key={stepNumber}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                step >= stepNumber 
                  ? 'bg-green-600 text-white' 
                  : 'bg-gray-200 text-gray-600'
              }`}>
                {stepNumber}
              </div>
              {stepNumber < 3 && (
                <div className={`w-16 h-0.5 ${
                  step > stepNumber ? 'bg-green-600' : 'bg-gray-200'
                }`}></div>
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Шаг 1: Основные данные */}
        {step === 1 && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 text-center">
              Основные данные производителя
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Название производителя *
                </label>
                <input
                  type="text"
                  value={formData.manufacturerName}
                  onChange={(e) => handleInputChange('manufacturerName', e.target.value)}
                  className="input-field"
                  placeholder="ОсОО 'Швейный цех'"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email *
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  className="input-field"
                  placeholder="info@example.kg"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Телефон *
                </label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  className="input-field"
                  placeholder="+996 XXX XXX XXX"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Юридическое название компании
                </label>
                <input
                  type="text"
                  value={formData.company}
                  onChange={(e) => handleInputChange('company', e.target.value)}
                  className="input-field"
                  placeholder="Общество с ограниченной ответственностью..."
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Адрес производства
              </label>
              <textarea
                value={formData.address}
                onChange={(e) => handleInputChange('address', e.target.value)}
                className="input-field"
                rows={3}
                placeholder="Полный адрес расположения швейного цеха..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Описание деятельности
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                className="input-field"
                rows={4}
                placeholder="Опишите вашу деятельность, специализацию, опыт работы..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Банковские реквизиты
              </label>
              <textarea
                value={formData.bankDetails}
                onChange={(e) => handleInputChange('bankDetails', e.target.value)}
                className="input-field"
                rows={3}
                placeholder="Название банка, номер счета, БИК..."
              />
            </div>
            
            <div className="flex justify-end">
              <button
                onClick={handleNextStep}
                className="btn-primary"
              >
                Продолжить →
              </button>
            </div>
          </div>
        )}

        {/* Шаг 2: Документы */}
        {step === 2 && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 text-center">
              Загрузка документов
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* ИНН */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  ИНН (фото) *
                </label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileSelect('inn', e.target.files?.[0] || null)}
                    className="hidden"
                    id="inn-upload"
                  />
                  <label htmlFor="inn-upload" className="cursor-pointer block text-center">
                    {files.inn ? (
                      <div className="space-y-2">
                        <div className="text-green-600 text-2xl">✅</div>
                        <p className="text-sm font-medium text-green-700">
                          {files.inn.name}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-gray-400 text-2xl">📄</div>
                        <p className="text-sm text-gray-600">
                          Нажмите для загрузки ИНН
                        </p>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              {/* Свидетельство */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Свидетельство о регистрации (фото) *
                </label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileSelect('certificate', e.target.files?.[0] || null)}
                    className="hidden"
                    id="certificate-upload"
                  />
                  <label htmlFor="certificate-upload" className="cursor-pointer block text-center">
                    {files.certificate ? (
                      <div className="space-y-2">
                        <div className="text-green-600 text-2xl">✅</div>
                        <p className="text-sm font-medium text-green-700">
                          {files.certificate.name}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-gray-400 text-2xl">📋</div>
                        <p className="text-sm text-gray-600">
                          Нажмите для загрузки сертификата
                        </p>
                      </div>
                    )}
                  </label>
                </div>
              </div>
            </div>

            {/* Фото цеха */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Фотографии цеха (минимум 3, максимум 10) *
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleMultipleFileSelect('photos', e.target.files)}
                  className="hidden"
                  id="photos-upload"
                />
                <label htmlFor="photos-upload" className="cursor-pointer block text-center">
                  {files.photos && files.photos.length > 0 ? (
                    <div className="space-y-3">
                      <div className="text-green-600 text-3xl">✅</div>
                      <p className="text-sm font-medium text-green-700">
                        Загружено {files.photos.length} фотографий
                      </p>
                      <div className="text-xs text-gray-500">
                        {files.photos.map((file, index) => (
                          <div key={index}>{file.name}</div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-gray-400 text-3xl">📷</div>
                      <p className="text-sm font-medium text-gray-700">
                        Нажмите для загрузки фотографий цеха
                      </p>
                      <p className="text-xs text-gray-500">
                        Покажите рабочие места, оборудование, готовую продукцию
                      </p>
                    </div>
                  )}
                </label>
              </div>
            </div>

            {/* Портфолио */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Портфолио работ (опционально, максимум 15)
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleMultipleFileSelect('portfolio', e.target.files)}
                  className="hidden"
                  id="portfolio-upload"
                />
                <label htmlFor="portfolio-upload" className="cursor-pointer block text-center">
                  {files.portfolio && files.portfolio.length > 0 ? (
                    <div className="space-y-3">
                      <div className="text-green-600 text-3xl">✅</div>
                      <p className="text-sm font-medium text-green-700">
                        Загружено {files.portfolio.length} примеров работ
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-gray-400 text-3xl">🎨</div>
                      <p className="text-sm font-medium text-gray-700">
                        Нажмите для загрузки примеров работ
                      </p>
                      <p className="text-xs text-gray-500">
                        Покажите готовые изделия, которые вы производили
                      </p>
                    </div>
                  )}
                </label>
              </div>
            </div>
            
            <div className="flex justify-between">
              <button
                onClick={handlePrevStep}
                className="btn-secondary"
              >
                ← Назад
              </button>
              <button
                onClick={handleNextStep}
                className="btn-primary"
              >
                Продолжить →
              </button>
            </div>
          </div>
        )}

        {/* Шаг 3: Подтверждение */}
        {step === 3 && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 text-center">
              Подтверждение отправки
            </h3>
            
            {/* Сводка данных */}
            <div className="bg-gray-50 rounded-lg p-6">
              <h4 className="font-medium text-gray-900 mb-4">Проверьте данные:</h4>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium">Производитель:</span> {formData.manufacturerName}
                </div>
                <div>
                  <span className="font-medium">Email:</span> {formData.email}
                </div>
                <div>
                  <span className="font-medium">Телефон:</span> {formData.phone}
                </div>
                <div>
                  <span className="font-medium">Компания:</span> {formData.company || 'Не указано'}
                </div>
              </div>
              
              <div className="mt-4 pt-4 border-t border-gray-200">
                <h5 className="font-medium text-gray-900 mb-2">Загруженные документы:</h5>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>✅ ИНН: {files.inn?.name}</li>
                  <li>✅ Свидетельство: {files.certificate?.name}</li>
                  <li>✅ Фотографии цеха: {files.photos?.length} файлов</li>
                  {files.portfolio && files.portfolio.length > 0 && (
                    <li>✅ Портфолио: {files.portfolio.length} файлов</li>
                  )}
                </ul>
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-start">
                <div className="text-blue-600 text-xl mr-3">ℹ️</div>
                <div className="text-sm text-blue-800">
                  <p className="font-medium mb-2">Что будет дальше:</p>
                  <ul className="space-y-1 text-xs">
                    <li>• Ваши документы будут проверены администратором</li>
                    <li>• Процесс проверки займет 24-48 часов</li>
                    <li>• Вы получите уведомление о результате на email</li>
                    <li>• После одобрения вы сможете оформить подписку</li>
                  </ul>
                </div>
              </div>
            </div>
            
            <div className="flex justify-between">
              <button
                onClick={handlePrevStep}
                className="btn-secondary"
                disabled={loading}
              >
                ← Назад
              </button>
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="btn-primary"
              >
                {loading ? '⏳ Отправляем...' : '📤 Отправить заявку'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerificationForm;

