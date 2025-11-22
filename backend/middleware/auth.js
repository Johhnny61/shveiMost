/**
 * Middleware для аутентификации и авторизации
 * Файловая структура:
 * - JWT токены для аутентификации
 * - Проверка ролей пользователей
 * - Защита маршрутов API
 * - Утилиты для работы с токенами
 */

import jwt from 'jsonwebtoken';
import { query } from '../config/database.js';

/**
 * Middleware для проверки JWT токена
 * Проверяет наличие и валидность токена в заголовке Authorization
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express  
 * @param {Function} next - Следующий middleware
 */
export const authMiddleware = async (req, res, next) => {
  try {
    // Получаем токен из заголовка Authorization
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Токен авторизации отсутствует или неверный формат'
      });
    }
    
    const token = authHeader.substring(7); // Убираем "Bearer "
    
    // Проверяем токен
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Получаем данные пользователя из базы данных
    const userResult = await query(
      'SELECT * FROM users WHERE id = $1',
      [decoded.userId]
    );
    
    if (userResult.rows.length === 0) {
      return res.status(401).json({
        error: 'Пользователь не найден'
      });
    }
    
    const user = userResult.rows[0];
    
    // Добавляем информацию о пользователе в объект запроса
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      verified: user.verified,
      hasActiveSubscription: user.has_active_subscription
    };
    
    next();
    
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'Неверный токен авторизации'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Токен авторизации истек'
      });
    }
    
    console.error('Ошибка в authMiddleware:', error);
    return res.status(500).json({
      error: 'Внутренняя ошибка сервера'
    });
  }
};

/**
 * Middleware для проверки роли администратора
 * Используется для защиты административных маршрутов
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express
 * @param {Function} next - Следующий middleware
 */
export const adminOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      error: 'Аутентификация не пройдена'
    });
  }
  
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Доступ разрешен только администраторам'
    });
  }
  
  next();
};

/**
 * Middleware для проверки роли производителя
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express
 * @param {Function} next - Следующий middleware
 */
export const manufacturerOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      error: 'Аутентификация не пройдена'
    });
  }
  
  if (req.user.role !== 'manufacturer' && req.user.role !== 'tester_manufacturer') {
    return res.status(403).json({
      error: 'Доступ разрешен только производителям'
    });
  }
  
  next();
};

/**
 * Middleware для проверки роли заказчика
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express
 * @param {Function} next - Следующий middleware
 */
export const customerOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      error: 'Аутентификация не пройдена'
    });
  }
  
  if (req.user.role !== 'customer' && req.user.role !== 'tester_customer') {
    return res.status(403).json({
      error: 'Доступ разрешен только заказчикам'
    });
  }
  
  next();
};

/**
 * Middleware для проверки верифицированного производителя
 * Проверяет что производитель верифицирован и имеет активную подписку
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express
 * @param {Function} next - Следующий middleware
 */
export const verifiedManufacturerOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      error: 'Аутентификация не пройдена'
    });
  }
  
  if (req.user.role !== 'manufacturer' && req.user.role !== 'tester_manufacturer') {
    return res.status(403).json({
      error: 'Доступ разрешен только производителям'
    });
  }
  
  if (!req.user.verified) {
    return res.status(403).json({
      error: 'Доступ разрешен только верифицированным производителям'
    });
  }
  
  if (!req.user.hasActiveSubscription && req.user.role === 'manufacturer') {
    return res.status(403).json({
      error: 'Для доступа необходима активная подписка'
    });
  }
  
  next();
};

/**
 * Middleware для проверки множественных ролей
 * @param {Array} allowedRoles - Массив разрешенных ролей
 * @returns {Function} Middleware функция
 */
export const requireRoles = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Аутентификация не пройдена'
      });
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Доступ разрешен только ролям: ${allowedRoles.join(', ')}`
      });
    }
    
    next();
  };
};

/**
 * Генерация JWT токена для пользователя
 * @param {Object} user - Данные пользователя
 * @returns {string} JWT токен
 */
export const generateToken = (user) => {
  const payload = {
    userId: user.id,
    email: user.email,
    role: user.role
  };
  
  return jwt.sign(
    payload,
    process.env.JWT_SECRET,
    { 
      expiresIn: process.env.JWT_EXPIRES_IN || '24h',
      issuer: 'shveimost-api'
    }
  );
};

/**
 * Генерация refresh токена
 * @param {Object} user - Данные пользователя
 * @returns {string} Refresh токен
 */
export const generateRefreshToken = (user) => {
  const payload = {
    userId: user.id,
    type: 'refresh'
  };
  
  return jwt.sign(
    payload,
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { 
      expiresIn: '7d',
      issuer: 'shveimost-api'
    }
  );
};

/**
 * Проверка refresh токена
 * @param {string} token - Refresh токен
 * @returns {Object} Декодированные данные токена
 */
export const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
  } catch (error) {
    throw new Error('Неверный refresh токен');
  }
};

/**
 * Middleware для опциональной аутентификации
 * Не блокирует запрос если токен отсутствует, но добавляет пользователя если токен валидный
 * @param {Object} req - Объект запроса Express
 * @param {Object} res - Объект ответа Express
 * @param {Function} next - Следующий middleware
 */
export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // Продолжаем без аутентификации
    }
    
    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    const userResult = await query(
      'SELECT * FROM users WHERE id = $1',
      [decoded.userId]
    );
    
    if (userResult.rows.length > 0) {
      const user = userResult.rows[0];
      req.user = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        verified: user.verified,
        hasActiveSubscription: user.has_active_subscription
      };
    }
    
    next();
    
  } catch (error) {
    // Игнорируем ошибки токена при опциональной аутентификации
    next();
  }
};
