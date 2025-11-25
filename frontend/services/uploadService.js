/**
 * Сервис для загрузки файлов через API
 */

import api, { handleApiError } from '../config/api';

/**
 * Загружает одно изображение
 * @param {File} imageFile - Файл изображения
 * @returns {Promise<Object>} Данные загруженного изображения
 */
export const uploadImage = async (imageFile) => {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);

    const response = await api.post('/uploads/image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    // API возвращает данные в формате { success: true, data: {...}, message: "..." }
    const responseData = response.data.data || response.data;

    console.log('✅ Изображение загружено');
    return { data: responseData, url: responseData.url };
  } catch (error) {
    console.error('❌ Ошибка загрузки изображения:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить изображение'));
  }
};

/**
 * Загружает несколько изображений
 * @param {FileList|Array} imageFiles - Файлы изображений
 * @returns {Promise<Object>} Данные загруженных изображений
 */
export const uploadImages = async (imageFiles) => {
  try {
    const formData = new FormData();
    
    for (let i = 0; i < imageFiles.length; i++) {
      formData.append('images', imageFiles[i]);
    }

    const response = await api.post('/uploads/images', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    // API возвращает данные в формате { success: true, data: {...}, message: "..." }
    const responseData = response.data.data || response.data;

    console.log('✅ Изображения загружены');
    return { data: responseData, images: responseData.images, urls: responseData.images?.map(img => img.url) || [] };
  } catch (error) {
    console.error('❌ Ошибка загрузки изображений:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить изображения'));
  }
};

/**
 * Загружает документ
 * @param {File} documentFile - Файл документа
 * @returns {Promise<Object>} Данные загруженного документа
 */
export const uploadDocument = async (documentFile) => {
  try {
    const formData = new FormData();
    formData.append('document', documentFile);

    const response = await api.post('/uploads/document', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    console.log('✅ Документ загружен');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка загрузки документа:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить документ'));
  }
};

/**
 * Загружает файл для чата
 * @param {File} file - Файл для чата
 * @returns {Promise<Object>} Данные загруженного файла
 */
export const uploadChatFile = async (file) => {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/uploads/chat-file', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    // API возвращает данные в формате { success: true, data: {...}, message: "..." }
    const responseData = response.data.data || response.data;

    console.log('✅ Файл для чата загружен');
    return { data: responseData, url: responseData.url };
  } catch (error) {
    console.error('❌ Ошибка загрузки файла для чата:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить файл'));
  }
};

/**
 * Загружает изображения для заказа
 * @param {FileList|Array} imageFiles - Файлы изображений заказа
 * @returns {Promise<Object>} Данные загруженных изображений
 */
export const uploadOrderImages = async (imageFiles) => {
  try {
    const formData = new FormData();
    
    for (let i = 0; i < imageFiles.length; i++) {
      formData.append('images', imageFiles[i]);
    }
    
    const response = await api.post('/uploads/order-images', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    // Interceptor возвращает response.data, который уже содержит { success: true, data: {...}, message: "..." }
    return response.data;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить изображения для заказа'));
  }
};

/**
 * Загружает документы для верификации
 * @param {FileList|Array} documentFiles - Файлы документов
 * @returns {Promise<Object>} Данные загруженных документов
 */
export const uploadVerificationDocuments = async (documentFiles) => {
  try {
    const formData = new FormData();
    
    for (let i = 0; i < documentFiles.length; i++) {
      formData.append('documents', documentFiles[i]);
    }

    const response = await api.post('/uploads/verification', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    console.log('✅ Документы для верификации загружены');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка загрузки документов для верификации:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить документы для верификации'));
  }
};

/**
 * Загружает чек об оплате
 * @param {File} receiptFile - Файл чека
 * @returns {Promise<Object>} Данные загруженного чека
 */
export const uploadPaymentReceipt = async (receiptFile) => {
  try {
    const formData = new FormData();
    formData.append('receipt', receiptFile);

    const response = await api.post('/uploads/payment-receipt', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    console.log('✅ Чек об оплате загружен');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка загрузки чека:', error);
    throw new Error(handleApiError(error, 'Не удалось загрузить чек'));
  }
};

/**
 * Удаляет файл (только админ)
 * @param {string} category - Категория файла
 * @param {string} filename - Имя файла
 * @returns {Promise<Object>} Результат удаления
 */
export const deleteFile = async (category, filename) => {
  try {
    const response = await api.delete(`/uploads/${category}/${filename}`);
    
    console.log('✅ Файл удален');
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка удаления файла:', error);
    throw new Error(handleApiError(error, 'Не удалось удалить файл'));
  }
};

/**
 * Получает информацию о файле
 * @param {string} category - Категория файла
 * @param {string} filename - Имя файла
 * @returns {Promise<Object>} Информация о файле
 */
export const getFileInfo = async (category, filename) => {
  try {
    const response = await api.get(`/uploads/info/${category}/${filename}`);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка получения информации о файле:', error);
    throw new Error(handleApiError(error, 'Не удалось получить информацию о файле'));
  }
};

/**
 * Проверяет тип файла
 * @param {File} file - Файл для проверки
 * @param {Array} allowedTypes - Разрешенные типы MIME
 * @returns {boolean} Допустим ли тип файла
 */
export const isValidFileType = (file, allowedTypes) => {
  return allowedTypes.includes(file.type);
};

/**
 * Проверяет размер файла
 * @param {File} file - Файл для проверки
 * @param {number} maxSizeBytes - Максимальный размер в байтах
 * @returns {boolean} Допустим ли размер файла
 */
export const isValidFileSize = (file, maxSizeBytes) => {
  return file.size <= maxSizeBytes;
};

/**
 * Получает предварительный просмотр изображения
 * @param {File} imageFile - Файл изображения
 * @returns {Promise<string>} Data URL для предварительного просмотра
 */
export const getImagePreview = (imageFile) => {
  return new Promise((resolve, reject) => {
    if (!imageFile || !imageFile.type.startsWith('image/')) {
      reject(new Error('Файл не является изображением'));
      return;
    }

    const reader = new FileReader();
    
    reader.onload = (e) => {
      resolve(e.target.result);
    };
    
    reader.onerror = (e) => {
      reject(new Error('Ошибка чтения файла'));
    };
    
    reader.readAsDataURL(imageFile);
  });
};

/**
 * Форматирует размер файла
 * @param {number} bytes - Размер в байтах
 * @returns {string} Отформатированный размер
 */
export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Получает иконку файла по расширению
 * @param {string} fileName - Имя файла
 * @returns {string} Эмодзи иконка
 */
export const getFileIcon = (fileName) => {
  const extension = fileName.split('.').pop()?.toLowerCase();
  
  const icons = {
    // Изображения
    jpg: '🖼️',
    jpeg: '🖼️',
    png: '🖼️',
    gif: '🖼️',
    webp: '🖼️',
    
    // Документы
    pdf: '📄',
    doc: '📝',
    docx: '📝',
    txt: '📝',
    
    // Таблицы
    xls: '📊',
    xlsx: '📊',
    
    // Архивы
    zip: '🗜️',
    rar: '🗜️',
    
    // По умолчанию
    default: '📎'
  };
  
  return icons[extension] || icons.default;
};

/**
 * Константы для валидации файлов
 */
export const FILE_CONSTRAINTS = {
  IMAGE: {
    maxSize: 5 * 1024 * 1024, // 5MB
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  },
  DOCUMENT: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'image/jpeg',
      'image/png'
    ]
  },
  CHAT_FILE: {
    maxSize: 10 * 1024 * 1024, // 10MB
    blockedExtensions: ['.exe', '.bat', '.cmd', '.scr', '.com', '.pif']
  }
};
