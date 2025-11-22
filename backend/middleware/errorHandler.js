/**
 * Middleware для централизованной обработки ошибок
 * Файловая структура:
 * - Обработка различных типов ошибок
 * - Форматирование ошибок для клиента
 * - Логирование ошибок
 * - Безопасный вывод ошибок в production
 */

/**
 * Централизованный обработчик ошибок Express
 * Перехватывает все ошибки в приложении и возвращает единообразные ответы
 * @param {Error} err - Объект ошибки
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express
 * @param {Function} next - Следующий middleware
 */
export const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Логирование ошибки в консоль
  console.error('🔥 Ошибка:', err.stack);

  // Ошибка базы данных PostgreSQL
  if (err.code) {
    error = handleDatabaseError(err);
  }

  // Ошибка валидации Express Validator
  if (err.type === 'validation') {
    error = handleValidationError(err);
  }

  // Ошибка JWT
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    error = handleJWTError(err);
  }

  // Ошибка Multer (загрузка файлов)
  if (err.code === 'LIMIT_FILE_SIZE' || err.code === 'LIMIT_UNEXPECTED_FILE') {
    error = handleMulterError(err);
  }

  // Ошибка кастомного приложения
  if (err.isOperational) {
    error = handleOperationalError(err);
  }

  // По умолчанию - внутренняя ошибка сервера
  if (!error.statusCode) {
    error.statusCode = 500;
    error.message = process.env.NODE_ENV === 'production' 
      ? 'Внутренняя ошибка сервера' 
      : err.message;
  }

  res.status(error.statusCode).json({
    success: false,
    error: error.message,
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      details: err 
    })
  });
};

/**
 * Обработка ошибок базы данных PostgreSQL
 * @param {Error} err - Ошибка базы данных
 * @returns {Object} Обработанная ошибка
 */
const handleDatabaseError = (err) => {
  let message;
  let statusCode = 400;

  switch (err.code) {
    case '23505': // Duplicate key violation
      if (err.constraint?.includes('email')) {
        message = 'Пользователь с таким email уже существует';
      } else {
        message = 'Дубликат записи';
      }
      statusCode = 409;
      break;
      
    case '23503': // Foreign key violation
      message = 'Связанная запись не найдена';
      statusCode = 404;
      break;
      
    case '23502': // Not null violation
      const field = err.column;
      message = `Поле '${field}' обязательно для заполнения`;
      break;
      
    case '22001': // String data right truncation
      message = 'Слишком длинное значение для поля';
      break;
      
    case '23514': // Check constraint violation
      message = 'Недопустимое значение поля';
      break;
      
    case '08000': // Connection exception
    case '08003': // Connection does not exist
    case '08006': // Connection failure
      message = 'Ошибка подключения к базе данных';
      statusCode = 503;
      break;
      
    default:
      message = process.env.NODE_ENV === 'production' 
        ? 'Ошибка базы данных' 
        : err.message;
      statusCode = 500;
  }

  return { message, statusCode };
};

/**
 * Обработка ошибок валидации Express Validator
 * @param {Error} err - Ошибка валидации
 * @returns {Object} Обработанная ошибка
 */
const handleValidationError = (err) => {
  const errors = err.errors || [];
  const messages = errors.map(error => 
    `${error.path}: ${error.msg}`
  ).join(', ');

  return {
    message: `Ошибка валидации: ${messages}`,
    statusCode: 400,
    details: errors
  };
};

/**
 * Обработка ошибок JWT
 * @param {Error} err - Ошибка JWT
 * @returns {Object} Обработанная ошибка
 */
const handleJWTError = (err) => {
  let message;
  
  if (err.name === 'JsonWebTokenError') {
    message = 'Неверный токен авторизации';
  } else if (err.name === 'TokenExpiredError') {
    message = 'Токен авторизации истек';
  } else {
    message = 'Ошибка токена авторизации';
  }

  return {
    message,
    statusCode: 401
  };
};

/**
 * Обработка ошибок загрузки файлов Multer
 * @param {Error} err - Ошибка Multer
 * @returns {Object} Обработанная ошибка
 */
const handleMulterError = (err) => {
  let message;
  let statusCode = 400;

  switch (err.code) {
    case 'LIMIT_FILE_SIZE':
      message = 'Размер файла превышает допустимый лимит';
      break;
      
    case 'LIMIT_FILE_COUNT':
      message = 'Превышено допустимое количество файлов';
      break;
      
    case 'LIMIT_FIELD_KEY':
      message = 'Слишком длинное имя поля';
      break;
      
    case 'LIMIT_FIELD_VALUE':
      message = 'Слишком длинное значение поля';
      break;
      
    case 'LIMIT_FIELD_COUNT':
      message = 'Превышено допустимое количество полей';
      break;
      
    case 'LIMIT_UNEXPECTED_FILE':
      message = 'Неожиданный файл';
      break;
      
    case 'MISSING_FIELD_NAME':
      message = 'Отсутствует имя поля';
      break;
      
    default:
      message = 'Ошибка загрузки файла';
  }

  return { message, statusCode };
};

/**
 * Обработка операционных ошибок приложения
 * @param {Error} err - Операционная ошибка
 * @returns {Object} Обработанная ошибка
 */
const handleOperationalError = (err) => {
  return {
    message: err.message,
    statusCode: err.statusCode || 400
  };
};

/**
 * Класс для кастомных операционных ошибок
 * Используется для ошибок бизнес-логики с известными сообщениями
 */
export class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    
    this.statusCode = statusCode;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Wrapper для async функций
 * Автоматически перехватывает ошибки и передает их в errorHandler
 * @param {Function} fn - Асинхронная функция
 * @returns {Function} Wrapper функция
 */
export const catchAsync = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Middleware для обработки несуществующих маршрутов
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express
 * @param {Function} next - Следующий middleware
 */
export const notFoundHandler = (req, res, next) => {
  const error = new AppError(`Маршрут ${req.originalUrl} не найден`, 404);
  next(error);
};

/**
 * Создание стандартного ответа об ошибке
 * @param {string} message - Сообщение об ошибке
 * @param {number} statusCode - HTTP код ошибки
 * @param {Object} details - Дополнительные детали ошибки
 * @returns {Object} Объект ответа об ошибке
 */
export const createErrorResponse = (message, statusCode = 400, details = null) => {
  return {
    success: false,
    error: message,
    statusCode,
    timestamp: new Date().toISOString(),
    ...(details && { details })
  };
};

/**
 * Создание стандартного успешного ответа
 * @param {Object} data - Данные ответа
 * @param {string} message - Сообщение (опционально)
 * @param {Object} meta - Мета-информация (опционально)
 * @returns {Object} Объект успешного ответа
 */
export const createSuccessResponse = (data, message = null, meta = null) => {
  return {
    success: true,
    ...(message && { message }),
    data,
    ...(meta && { meta }),
    timestamp: new Date().toISOString()
  };
};
