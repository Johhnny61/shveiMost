/**
 * Маршруты для загрузки файлов
 * Файловая структура:
 * - POST /api/uploads/image - Загрузка изображения
 * - POST /api/uploads/document - Загрузка документа
 * - POST /api/uploads/multiple - Загрузка нескольких файлов
 * - DELETE /api/uploads/:filename - Удаление файла
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { param, validationResult } from 'express-validator';
import { adminOnly } from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';

const router = express.Router();

// Получение __dirname для ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Создание директории для загрузок если её нет
const uploadDir = path.join(__dirname, '..', 'uploads');
const createUploadDirs = async () => {
  try {
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.mkdir(path.join(uploadDir, 'images'), { recursive: true });
    await fs.mkdir(path.join(uploadDir, 'documents'), { recursive: true });
    await fs.mkdir(path.join(uploadDir, 'chat'), { recursive: true });
    await fs.mkdir(path.join(uploadDir, 'orders'), { recursive: true });
    await fs.mkdir(path.join(uploadDir, 'verification'), { recursive: true });
    await fs.mkdir(path.join(uploadDir, 'payments'), { recursive: true });
  } catch (error) {
    console.error('Ошибка создания директорий для загрузок:', error);
  }
};

// Инициализируем директории
await createUploadDirs();

/**
 * Настройка хранения файлов
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadType = req.uploadType || 'images';
    const destDir = path.join(uploadDir, uploadType);
    cb(null, destDir);
  },
  filename: (req, file, cb) => {
    // Генерируем уникальное имя файла
    const uniqueId = uuidv4();
    const timestamp = Date.now();
    const originalName = file.originalname.toLowerCase();
    const ext = path.extname(originalName);
    const name = path.basename(originalName, ext).replace(/[^a-z0-9]/g, '_');
    
    const fileName = `${timestamp}_${uniqueId}_${name}${ext}`;
    cb(null, fileName);
  }
});

/**
 * Фильтрация типов файлов
 */
const createFileFilter = (allowedTypes) => {
  return (req, file, cb) => {
    const fileType = file.mimetype;
    
    if (allowedTypes.includes(fileType)) {
      cb(null, true);
    } else {
      cb(new AppError(`Недопустимый тип файла: ${fileType}`, 400), false);
    }
  };
};

/**
 * Настройки для загрузки изображений
 */
const uploadImage = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB (увеличено с 5MB)
    files: 10
  },
  fileFilter: createFileFilter([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp'
  ])
});

/**
 * Настройки для загрузки документов
 */
const uploadDocument = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 5
  },
  fileFilter: createFileFilter([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'image/jpeg',
    'image/png'
  ])
});

/**
 * Настройки для загрузки любых файлов (чат)
 */
const uploadAny = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 5
  },
  fileFilter: (req, file, cb) => {
    // Блокируем только исполняемые файлы
    const dangerousExtensions = ['.exe', '.bat', '.cmd', '.scr', '.com', '.pif'];
    const fileExt = path.extname(file.originalname).toLowerCase();
    
    if (dangerousExtensions.includes(fileExt)) {
      cb(new AppError('Загрузка исполняемых файлов запрещена', 400), false);
    } else {
      cb(null, true);
    }
  }
});

/**
 * Middleware для установки типа загрузки
 */
const setUploadType = (type) => (req, res, next) => {
  req.uploadType = type;
  next();
};

/**
 * Middleware для обработки ошибок multer
 */
const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'Размер файла превышает допустимый лимит (10MB)',
        details: { code: err.code, field: err.field }
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        error: 'Превышено максимальное количество файлов',
        details: { code: err.code }
      });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        error: 'Неожиданное поле файла',
        details: { code: err.code, field: err.field }
      });
    }
    return res.status(400).json({
      error: `Ошибка загрузки файла: ${err.message}`,
      details: { code: err.code }
    });
  }
  
  if (err) {
    return res.status(400).json({
      error: err.message || 'Ошибка загрузки файла',
      details: err
    });
  }
  
  next();
};

/**
 * Получает базовый URL для файлов
 * Использует переменные окружения в приоритете:
 * 1. BASE_URL - явно заданный базовый URL
 * 2. RAILWAY_PUBLIC_DOMAIN - домен Railway (если используется)
 * 3. Fallback на localhost для разработки
 */
const getBaseUrl = () => {
  if (process.env.BASE_URL) {
    return process.env.BASE_URL;
  }
  
  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  }
  
  // Fallback для локальной разработки
  const port = process.env.PORT || 5000;
  return `http://localhost:${port}`;
};

/**
 * POST /api/uploads/image
 * Загрузка изображения
 */
router.post('/image', 
  setUploadType('images'),
  uploadImage.single('image'),
  handleMulterError,
  catchAsync(async (req, res) => {
    if (!req.file) {
      throw new AppError('Файл изображения не найден', 400);
    }

    const baseUrl = getBaseUrl();
    const imageUrl = `${baseUrl}/uploads/images/${req.file.filename}`;

    res.json(createSuccessResponse({
      fileName: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype,
      url: imageUrl
    }, 'Изображение загружено'));
  })
);

/**
 * POST /api/uploads/images
 * Загрузка нескольких изображений
 */
router.post('/images',
  setUploadType('images'),
  uploadImage.array('images', 10),
  handleMulterError,
  catchAsync(async (req, res) => {
    if (!req.files || req.files.length === 0) {
      throw new AppError('Файлы изображений не найдены', 400);
    }

    const baseUrl = getBaseUrl();
    
    const images = req.files.map(file => ({
      fileName: file.filename,
      originalName: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
      url: `${baseUrl}/uploads/images/${file.filename}`
    }));

    res.json(createSuccessResponse({
      images,
      count: images.length
    }, 'Изображения загружены'));
  })
);

/**
 * POST /api/uploads/document
 * Загрузка документа
 */
router.post('/document',
  setUploadType('documents'),
  uploadDocument.single('document'),
  catchAsync(async (req, res) => {
    if (!req.file) {
      throw new AppError('Файл документа не найден', 400);
    }

    const baseUrl = getBaseUrl();
    const documentUrl = `${baseUrl}/uploads/documents/${req.file.filename}`;

    res.json(createSuccessResponse({
      fileName: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype,
      url: documentUrl
    }, 'Документ загружен'));
  })
);

/**
 * POST /api/uploads/verification
 * Загрузка документов для верификации
 */
router.post('/verification',
  setUploadType('verification'),
  uploadDocument.array('documents', 5),
  catchAsync(async (req, res) => {
    if (!req.files || req.files.length === 0) {
      throw new AppError('Файлы документов не найдены', 400);
    }

    const baseUrl = getBaseUrl();
    
    const documents = req.files.map(file => ({
      fileName: file.filename,
      originalName: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
      url: `${baseUrl}/uploads/verification/${file.filename}`
    }));

    res.json(createSuccessResponse({
      documents,
      count: documents.length
    }, 'Документы для верификации загружены'));
  })
);

/**
 * POST /api/uploads/payment-receipt
 * Загрузка чека об оплате
 */
router.post('/payment-receipt',
  setUploadType('payments'),
  uploadImage.single('receipt'),
  catchAsync(async (req, res) => {
    if (!req.file) {
      throw new AppError('Файл чека не найден', 400);
    }

    const baseUrl = getBaseUrl();
    const receiptUrl = `${baseUrl}/uploads/payments/${req.file.filename}`;

    res.json(createSuccessResponse({
      fileName: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype,
      url: receiptUrl
    }, 'Чек об оплате загружен'));
  })
);

/**
 * POST /api/uploads/chat-file
 * Загрузка файла в чат
 */
router.post('/chat-file',
  setUploadType('chat'),
  uploadAny.single('file'),
  catchAsync(async (req, res) => {
    if (!req.file) {
      throw new AppError('Файл не найден', 400);
    }

    const baseUrl = getBaseUrl();
    const fileUrl = `${baseUrl}/uploads/chat/${req.file.filename}`;

    const isImage = req.file.mimetype.startsWith('image/');

    res.json(createSuccessResponse({
      fileName: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype,
      url: fileUrl,
      isImage
    }, 'Файл для чата загружен'));
  })
);

/**
 * POST /api/uploads/order-images
 * Загрузка изображений для заказа
 */
router.post('/order-images',
  setUploadType('orders'),
  uploadImage.array('images', 10),
  catchAsync(async (req, res) => {
    if (!req.files || req.files.length === 0) {
      throw new AppError('Файлы изображений не найдены', 400);
    }

    const baseUrl = getBaseUrl();
    
    const images = req.files.map(file => ({
      fileName: file.filename,
      originalName: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
      url: `${baseUrl}/uploads/orders/${file.filename}`
    }));

    res.json(createSuccessResponse({
      images,
      count: images.length
    }, 'Изображения для заказа загружены'));
  })
);

/**
 * DELETE /api/uploads/:category/:filename
 * Удаление файла (только админ или владелец)
 */
router.delete('/:category/:filename', [
  param('category')
    .isIn(['images', 'documents', 'chat', 'orders', 'verification', 'payments'])
    .withMessage('Неверная категория файла'),
  param('filename')
    .matches(/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/)
    .withMessage('Неверное имя файла')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { category, filename } = req.params;
  
  // Проверяем права (пока только админ может удалять файлы)
  if (req.user.role !== 'admin') {
    throw new AppError('Только администратор может удалять файлы', 403);
  }

  const filePath = path.join(uploadDir, category, filename);

  try {
    await fs.access(filePath);
    await fs.unlink(filePath);
    
    res.json(createSuccessResponse(
      { fileName: filename },
      'Файл удален'
    ));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new AppError('Файл не найден', 404);
    }
    throw new AppError('Ошибка удаления файла', 500);
  }
}));

/**
 * GET /api/uploads/info/:category/:filename
 * Получение информации о файле
 */
router.get('/info/:category/:filename', [
  param('category')
    .isIn(['images', 'documents', 'chat', 'orders', 'verification', 'payments'])
    .withMessage('Неверная категория файла'),
  param('filename')
    .matches(/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/)
    .withMessage('Неверное имя файла')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { category, filename } = req.params;
  const filePath = path.join(uploadDir, category, filename);

  try {
    const stats = await fs.stat(filePath);
    const baseUrl = getBaseUrl();
    
    res.json(createSuccessResponse({
      fileName: filename,
      size: stats.size,
      createdAt: stats.birthtime,
      modifiedAt: stats.mtime,
      url: `${baseUrl}/uploads/${category}/${filename}`
    }, 'Информация о файле'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new AppError('Файл не найден', 404);
    }
    throw new AppError('Ошибка получения информации о файле', 500);
  }
}));

/**
 * Вспомогательная функция для форматирования размера файла
 */
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export default router;
