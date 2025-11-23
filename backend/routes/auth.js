/**
 * Маршруты аутентификации и авторизации
 * Файловая структура:
 * - POST /api/auth/register - Регистрация пользователя
 * - POST /api/auth/login - Вход пользователя  
 * - POST /api/auth/refresh - Обновление токена
 * - POST /api/auth/logout - Выход пользователя
 * - GET  /api/auth/profile - Профиль пользователя
 */

import express from 'express';
import bcrypt from 'bcrypt';
import { body, validationResult } from 'express-validator';
import { query, transaction } from '../config/database.js';
import { 
  generateToken, 
  generateRefreshToken, 
  verifyRefreshToken,
  authMiddleware 
} from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';

const router = express.Router();

/**
 * POST /api/auth/register
 * Регистрация нового пользователя
 */
router.post('/register', [
  // Валидация входных данных
  body('email')
    .isEmail()
    .withMessage('Введите корректный email адрес')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Пароль должен содержать минимум 6 символов')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Пароль должен содержать заглавную букву, строчную букву и цифру'),
  body('name')
    .isLength({ min: 2, max: 100 })
    .withMessage('Имя должно содержать от 2 до 100 символов')
    .matches(/^[а-яёА-ЯЁa-zA-Z\s-]+$/)
    .withMessage('Имя может содержать только буквы, пробелы и дефисы'),
  body('phone')
    .optional()
    .matches(/^\+?[1-9]\d{1,14}$/)
    .withMessage('Введите корректный номер телефона'),
  body('role')
    .isIn(['manufacturer', 'customer'])
    .withMessage('Роль должна быть manufacturer или customer'),
  body('company')
    .optional()
    .isLength({ max: 200 })
    .withMessage('Название компании не должно превышать 200 символов')
], catchAsync(async (req, res) => {
  // Проверка результатов валидации
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { email, password, name, phone, role, company } = req.body;

  // Используем транзакцию для атомарности операции
  const result = await transaction(async (client) => {
    // Проверяем существование пользователя
    const existingUser = await client.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existingUser.rows.length > 0) {
      throw new AppError('Пользователь с таким email уже существует', 409);
    }

    // Хешируем пароль
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Создаем пользователя
    const userResult = await client.query(`
      INSERT INTO users (
        email, password_hash, name, phone, role, company,
        verified, has_active_subscription, verification_status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id, email, name, phone, role, verified, has_active_subscription, created_at
    `, [
      email,
      passwordHash,
      name,
      phone || null,
      role,
      company || null,
      role === 'customer', // Заказчики сразу верифицированы
      role === 'customer', // Заказчики имеют бесплатный доступ
      role === 'manufacturer' ? 'pending' : 'approved'
    ]);

    return userResult.rows[0];
  });

  // Генерируем токены
  const accessToken = generateToken(result);
  const refreshToken = generateRefreshToken(result);

  // Обновляем время последнего входа
  await query(
    'UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1',
    [result.id]
  );

  res.status(201).json(createSuccessResponse({
    user: {
      id: result.id,
      email: result.email,
      name: result.name,
      phone: result.phone,
      role: result.role,
      verified: result.verified,
      hasActiveSubscription: result.has_active_subscription,
      createdAt: result.created_at
    },
    tokens: {
      accessToken,
      refreshToken,
      expiresIn: '24h'
    }
  }, 'Пользователь успешно зарегистрирован'));
}));

/**
 * POST /api/auth/login
 * Вход пользователя в систему
 */
router.post('/login', [
  body('email')
    .isEmail()
    .withMessage('Введите корректный email адрес')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Пароль обязателен')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { email, password } = req.body;

  // Получаем пользователя по email
  const userResult = await query(
    'SELECT * FROM users WHERE email = $1',
    [email]
  );

  if (userResult.rows.length === 0) {
    throw new AppError('Неверный email или пароль', 401);
  }

  const user = userResult.rows[0];

  // Проверяем пароль
  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  
  if (!isPasswordValid) {
    throw new AppError('Неверный email или пароль', 401);
  }

  // Генерируем токены
  const accessToken = generateToken(user);
  const refreshToken = generateRefreshToken(user);

  // Обновляем время последнего входа
  await query(
    'UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1',
    [user.id]
  );

  res.json(createSuccessResponse({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: user.role,
      verified: user.verified,
      hasActiveSubscription: user.has_active_subscription,
      company: user.company,
      createdAt: user.created_at,
      lastLoginAt: new Date()
    },
    tokens: {
      accessToken,
      refreshToken,
      expiresIn: '24h'
    }
  }, 'Успешный вход в систему'));
}));

/**
 * POST /api/auth/refresh
 * Обновление access токена с помощью refresh токена
 */
router.post('/refresh', [
  body('refreshToken')
    .notEmpty()
    .withMessage('Refresh токен обязателен')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { refreshToken } = req.body;

  // Проверяем refresh токен
  const decoded = verifyRefreshToken(refreshToken);
  
  if (decoded.type !== 'refresh') {
    throw new AppError('Неверный тип токена', 401);
  }

  // Получаем пользователя
  const userResult = await query(
    'SELECT * FROM users WHERE id = $1',
    [decoded.userId]
  );

  if (userResult.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  const user = userResult.rows[0];

  // Генерируем новый access токен
  const accessToken = generateToken(user);

  res.json(createSuccessResponse({
    accessToken,
    expiresIn: '24h'
  }, 'Токен успешно обновлен'));
}));

/**
 * POST /api/auth/logout
 * Выход пользователя (в будущем можно добавить blacklist токенов)
 */
router.post('/logout', authMiddleware, catchAsync(async (req, res) => {
  // В базовой реализации просто возвращаем успех
  // В продакшене здесь можно добавить токены в blacklist
  
  res.json(createSuccessResponse(
    null, 
    'Успешный выход из системы'
  ));
}));

/**
 * GET /api/auth/profile
 * Получение профиля текущего пользователя
 */
router.get('/profile', authMiddleware, catchAsync(async (req, res) => {
  // Получаем актуальные данные пользователя
  const userResult = await query(
    'SELECT id, email, name, phone, role, company, verified, has_active_subscription, subscription_end_date, verification_status, customer_data, created_at, last_login_at FROM users WHERE id = $1',
    [req.user.id]
  );

  if (userResult.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  const user = userResult.rows[0];
  
  // Парсим customer_data из JSONB
  let customerData = null;
  if (user.customer_data) {
    try {
      customerData = typeof user.customer_data === 'string' 
        ? JSON.parse(user.customer_data) 
        : user.customer_data;
    } catch (e) {
      console.error('Ошибка парсинга customer_data:', e);
    }
  }

  const responseData = {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    company: user.company,
    verified: user.verified,
    hasActiveSubscription: user.has_active_subscription,
    subscriptionEndDate: user.subscription_end_date,
    verificationStatus: user.verification_status,
    createdAt: user.created_at,
    lastLoginAt: user.last_login_at
  };

  // Добавляем customer_data и его поля на верхний уровень для удобства
  if (customerData) {
    responseData.customer_data = customerData;
    if (customerData.monthlyRevenue) {
      responseData.monthlyRevenue = customerData.monthlyRevenue;
    }
    if (customerData.sellingCategories) {
      responseData.sellingCategories = customerData.sellingCategories;
    }
    if (customerData.marketplaceLink) {
      responseData.marketplaceLink = customerData.marketplaceLink;
    }
  }

  res.json(createSuccessResponse(responseData, 'Профиль пользователя'));
}));

/**
 * PUT /api/auth/profile
 * Обновление профиля текущего пользователя
 */
router.put('/profile', authMiddleware, [
  body('name')
    .optional()
    .isLength({ min: 2, max: 100 })
    .withMessage('Имя должно содержать от 2 до 100 символов')
    .matches(/^[а-яёА-ЯЁa-zA-Z\s-]+$/)
    .withMessage('Имя может содержать только буквы, пробелы и дефисы'),
  body('phone')
    .optional()
    .matches(/^\+?[1-9]\d{1,14}$/)
    .withMessage('Введите корректный номер телефона'),
  body('company')
    .optional()
    .isLength({ max: 200 })
    .withMessage('Название компании не должно превышать 200 символов'),
  body('monthlyRevenue')
    .optional()
    .isString()
    .withMessage('Месячный доход должен быть строкой'),
  body('sellingCategories')
    .optional()
    .isArray()
    .withMessage('Категории продаж должны быть массивом'),
  body('marketplaceLink')
    .optional({ nullable: true })
    .custom((value) => {
      if (value === null || value === '' || value === undefined) {
        return true;
      }
      try {
        new URL(value);
        return true;
      } catch {
        return false;
      }
    })
    .withMessage('Ссылка на маркетплейс должна быть валидным URL')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { name, phone, company, monthlyRevenue, sellingCategories, marketplaceLink } = req.body;
  const updateFields = [];
  const updateValues = [];
  let paramCount = 0;

  // Динамически формируем запрос обновления
  if (name !== undefined) {
    updateFields.push(`name = $${++paramCount}`);
    updateValues.push(name);
  }
  
  if (phone !== undefined) {
    updateFields.push(`phone = $${++paramCount}`);
    updateValues.push(phone || null);
  }
  
  if (company !== undefined) {
    updateFields.push(`company = $${++paramCount}`);
    updateValues.push(company || null);
  }

  // Дополнительные поля для заказчика (храним в JSONB)
  const customerData = {};
  if (monthlyRevenue !== undefined) {
    customerData.monthlyRevenue = monthlyRevenue;
  }
  if (sellingCategories !== undefined) {
    customerData.sellingCategories = sellingCategories;
  }
  if (marketplaceLink !== undefined) {
    customerData.marketplaceLink = marketplaceLink || null;
  }

  // Если есть дополнительные данные, обновляем customer_data
  if (Object.keys(customerData).length > 0) {
    // Получаем текущие данные пользователя
    const currentUserResult = await query('SELECT customer_data FROM users WHERE id = $1', [req.user.id]);
    const currentCustomerData = currentUserResult.rows[0]?.customer_data || {};
    
    // Объединяем с новыми данными
    const updatedCustomerData = { ...currentCustomerData, ...customerData };
    
    updateFields.push(`customer_data = $${++paramCount}`);
    updateValues.push(JSON.stringify(updatedCustomerData));
  }

  if (updateFields.length === 0) {
    throw new AppError('Нет данных для обновления', 400);
  }

  // Добавляем ID пользователя в конец
  updateValues.push(req.user.id);

  const updateQuery = `
    UPDATE users 
    SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
    WHERE id = $${++paramCount}
    RETURNING id, email, name, phone, role, company, verified, has_active_subscription, customer_data, created_at
  `;

  const result = await query(updateQuery, updateValues);
  
  // Парсим customer_data из JSONB
  const userData = result.rows[0];
  if (userData.customer_data) {
    try {
      userData.customer_data = typeof userData.customer_data === 'string' 
        ? JSON.parse(userData.customer_data) 
        : userData.customer_data;
      // Добавляем поля на верхний уровень для удобства
      if (userData.customer_data.monthlyRevenue) {
        userData.monthlyRevenue = userData.customer_data.monthlyRevenue;
      }
      if (userData.customer_data.sellingCategories) {
        userData.sellingCategories = userData.customer_data.sellingCategories;
      }
      if (userData.customer_data.marketplaceLink) {
        userData.marketplaceLink = userData.customer_data.marketplaceLink;
      }
    } catch (e) {
      console.error('Ошибка парсинга customer_data:', e);
    }
  }

  res.json(createSuccessResponse(
    userData,
    'Профиль успешно обновлен'
  ));
}));

/**
 * POST /api/auth/change-password
 * Изменение пароля пользователя
 */
router.post('/change-password', authMiddleware, [
  body('currentPassword')
    .notEmpty()
    .withMessage('Текущий пароль обязателен'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('Новый пароль должен содержать минимум 6 символов')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Новый пароль должен содержать заглавную букву, строчную букву и цифру'),
  body('confirmPassword')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Подтверждение пароля не совпадает с новым паролем');
      }
      return true;
    })
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { currentPassword, newPassword } = req.body;

  // Получаем текущий хеш пароля
  const userResult = await query(
    'SELECT password_hash FROM users WHERE id = $1',
    [req.user.id]
  );

  if (userResult.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  // Проверяем текущий пароль
  const isCurrentPasswordValid = await bcrypt.compare(
    currentPassword, 
    userResult.rows[0].password_hash
  );

  if (!isCurrentPasswordValid) {
    throw new AppError('Неверный текущий пароль', 401);
  }

  // Хешируем новый пароль
  const saltRounds = 12;
  const newPasswordHash = await bcrypt.hash(newPassword, saltRounds);

  // Обновляем пароль
  await query(
    'UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
    [newPasswordHash, req.user.id]
  );

  res.json(createSuccessResponse(
    null,
    'Пароль успешно изменен'
  ));
}));

export default router;
