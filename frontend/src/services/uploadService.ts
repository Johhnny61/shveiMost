/**
 * Сервис для загрузки файлов через API
 */

import api, { handleApiError } from '../config/api';
import { UploadResponse, ApiResponse } from '../types';

/**
 * Загружает одно изображение
 * @param imageFile - Файл изображения
 * @returns Данные загруженного изображения
 */
export const uploadImage = async (imageFile: File): Promise<{ data: UploadResponse; url: string }> => {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);

    const response = await api.post<ApiResponse<UploadResponse>>('/uploads/image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    const responseData = response.data?.data || response.data || { url: '' };

    return { data: responseData as UploadResponse, url: (responseData as UploadResponse).url };
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить изображение'));
  }
};

/**
 * Загружает несколько изображений
 * @param imageFiles - Файлы изображений
 * @returns Данные загруженных изображений
 */
export const uploadImages = async (imageFiles: FileList | File[]): Promise<{ data: any; images: UploadResponse[]; urls: string[] }> => {
  try {
    const formData = new FormData();
    
    const filesArray = Array.from(imageFiles);
    for (let i = 0; i < filesArray.length; i++) {
      formData.append('images', filesArray[i]);
    }

    const response = await api.post<ApiResponse<{ images: UploadResponse[] }>>('/uploads/images', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    const responseData = response.data?.data || response.data || { images: [] };
    const images = (responseData as { images: UploadResponse[] }).images || [];

    return { 
      data: responseData, 
      images, 
      urls: images.map(img => img.url) 
    };
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить изображения'));
  }
};

/**
 * Загружает документ
 * @param documentFile - Файл документа
 * @returns Данные загруженного документа
 */
export const uploadDocument = async (documentFile: File): Promise<UploadResponse> => {
  try {
    const formData = new FormData();
    formData.append('document', documentFile);

    const response = await api.post<ApiResponse<UploadResponse>>('/uploads/document', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    return (response.data?.data || response.data) as UploadResponse;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить документ'));
  }
};

/**
 * Загружает файл для чата
 * @param file - Файл для чата
 * @returns Данные загруженного файла
 */
export const uploadChatFile = async (file: File): Promise<{ data: UploadResponse; url: string }> => {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post<ApiResponse<UploadResponse>>('/uploads/chat-file', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    const responseData = response.data?.data || response.data || { url: '' };

    return { data: responseData as UploadResponse, url: (responseData as UploadResponse).url };
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить файл'));
  }
};

/**
 * Загружает изображения для заказа
 * @param imageFiles - Файлы изображений заказа
 * @returns Данные загруженных изображений
 */
export const uploadOrderImages = async (imageFiles: FileList | File[]): Promise<ApiResponse<{ images: UploadResponse[] }>> => {
  try {
    const formData = new FormData();
    
    const filesArray = Array.from(imageFiles);
    for (let i = 0; i < filesArray.length; i++) {
      formData.append('images', filesArray[i]);
    }
    
    const response = await api.post<ApiResponse<{ images: UploadResponse[] }>>('/uploads/order-images', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    return response;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить изображения для заказа'));
  }
};

/**
 * Загружает документы для верификации
 * @param documentFiles - Файлы документов
 * @returns Данные загруженных документов
 */
export const uploadVerificationDocuments = async (documentFiles: FileList | File[]): Promise<ApiResponse<{ documents: UploadResponse[] }>> => {
  try {
    const formData = new FormData();
    
    const filesArray = Array.from(documentFiles);
    for (let i = 0; i < filesArray.length; i++) {
      formData.append('documents', filesArray[i]);
    }

    const response = await api.post<ApiResponse<{ documents: UploadResponse[] }>>('/uploads/verification', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    return response;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить документы для верификации'));
  }
};

/**
 * Загружает чек об оплате
 * @param receiptFile - Файл чека
 * @returns Данные загруженного чека
 */
export const uploadPaymentReceipt = async (receiptFile: File): Promise<ApiResponse<UploadResponse>> => {
  try {
    const formData = new FormData();
    formData.append('receipt', receiptFile);

    const response = await api.post<ApiResponse<UploadResponse>>('/uploads/payment-receipt', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    return response;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось загрузить чек'));
  }
};

/**
 * Удаляет файл (только админ)
 * @param category - Категория файла
 * @param filename - Имя файла
 * @returns Результат удаления
 */
export const deleteFile = async (category: string, filename: string): Promise<ApiResponse<void>> => {
  try {
    const response = await api.delete<ApiResponse<void>>(`/uploads/${category}/${filename}`);
    return response;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось удалить файл'));
  }
};

/**
 * Получает информацию о файле
 * @param category - Категория файла
 * @param filename - Имя файла
 * @returns Информация о файле
 */
export const getFileInfo = async (category: string, filename: string): Promise<UploadResponse> => {
  try {
    const response = await api.get<ApiResponse<UploadResponse>>(`/uploads/info/${category}/${filename}`);
    return (response.data?.data || response.data) as UploadResponse;
  } catch (error) {
    throw new Error(handleApiError(error, 'Не удалось получить информацию о файле'));
  }
};

/**
 * Проверяет тип файла
 * @param file - Файл для проверки
 * @param allowedTypes - Разрешенные типы MIME
 * @returns Допустим ли тип файла
 */
export const isValidFileType = (file: File, allowedTypes: string[]): boolean => {
  return allowedTypes.includes(file.type);
};

/**
 * Проверяет размер файла
 * @param file - Файл для проверки
 * @param maxSizeBytes - Максимальный размер в байтах
 * @returns Допустим ли размер файла
 */
export const isValidFileSize = (file: File, maxSizeBytes: number): boolean => {
  return file.size <= maxSizeBytes;
};

/**
 * Получает предварительный просмотр изображения
 * @param imageFile - Файл изображения
 * @returns Data URL для предварительного просмотра
 */
export const getImagePreview = (imageFile: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!imageFile || !imageFile.type.startsWith('image/')) {
      reject(new Error('Файл не является изображением'));
      return;
    }

    const reader = new FileReader();
    
    reader.onload = (e) => {
      resolve(e.target?.result as string);
    };
    
    reader.onerror = () => {
      reject(new Error('Ошибка чтения файла'));
    };
    
    reader.readAsDataURL(imageFile);
  });
};

/**
 * Форматирует размер файла
 * @param bytes - Размер в байтах
 * @returns Отформатированный размер
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Получает иконку файла по расширению
 * @param fileName - Имя файла
 * @returns Эмодзи иконка
 */
export const getFileIcon = (fileName: string): string => {
  const extension = fileName.split('.').pop()?.toLowerCase();
  
  const icons: Record<string, string> = {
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
  
  return icons[extension || ''] || icons.default;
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
} as const;

