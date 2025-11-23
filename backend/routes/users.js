/**
 * Маршруты для управления пользователями
 * Файловая структура:
 * - GET  /api/users - Список пользователей (админ)
 * - GET  /api/users/:id - Данные пользователя
 * - PUT  /api/users/:id - Обновление пользователя (админ)
 * - DELETE /api/users/:id - Удаление пользователя (админ)
 * - PUT  /api/users/:id/role - Изменение роли (админ)
 * - GET  /api/users/manufacturers/verified - Верифицированные производители
 * - GET  /api/users/stats - Статистика пользователей (админ)
 */

import express from 'express';
import { body, param, query as expressQuery, validationResult } from 'express-validator';
import { query } from '../config/database.js';
import { adminOnly, requireRoles } from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';

const router = express.Router();

/**
 * GET /api/users
 * Получение списка пользователей (только админ)
 */
router.get('/', adminOnly, [
  expressQuery('role')
    .optional()
    .isIn(['all', 'admin', 'manufacturer', 'customer', 'tester_manufacturer', 'tester_customer'])
    .withMessage('Неверная роль'),
  expressQuery('verified')
    .optional()
    .isBoolean()
    .withMessage('Параметр verified должен быть boolean'),
  expressQuery('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Лимит должен быть от 1 до 100'),
  expressQuery('offset')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Смещение должно быть неотрицательным')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { role = 'all', verified, limit = 50, offset = 0 } = req.query;

  let baseQuery = `
    SELECT 
      id, email, name, phone, role, company, verified, 
      has_active_subscription, subscription_end_date, 
      verification_status, created_at, last_login_at
    FROM users
  `;

  const conditions = [];
  const params = [];
  let paramCount = 0;

  // Фильтр по роли
  if (role !== 'all') {
    conditions.push(`role = $${++paramCount}`);
    params.push(role);
  }

  // Фильтр по верификации
  if (verified !== undefined) {
    conditions.push(`verified = $${++paramCount}`);
    params.push(verified === 'true');
  }

  if (conditions.length > 0) {
    baseQuery += ` WHERE ${conditions.join(' AND ')}`;
  }

  baseQuery += ` ORDER BY created_at DESC LIMIT $${++paramCount} OFFSET $${++paramCount}`;
  params.push(parseInt(limit), parseInt(offset));

  const result = await query(baseQuery, params);

  // Получаем общее количество
  let countQuery = 'SELECT COUNT(*)::int as total FROM users';
  if (conditions.length > 0) {
    countQuery += ` WHERE ${conditions.join(' AND ')}`;
  }

  const countResult = await query(countQuery, params.slice(0, -2));

  res.json(createSuccessResponse({
    users: result.rows,
    pagination: {
      total: countResult.rows[0].total,
      limit: parseInt(limit),
      offset: parseInt(offset),
      hasMore: countResult.rows[0].total > parseInt(offset) + result.rows.length
    }
  }, 'Список пользователей'));
}));

/**
 * GET /api/users/manufacturers/verified
 * Получение списка верифицированных производителей (доступно всем)
 */
router.get('/manufacturers/verified', catchAsync(async (req, res) => {
  const result = await query(`
    SELECT 
      id, name, company, email, phone, verified, created_at
    FROM users 
    WHERE role = 'manufacturer' AND verified = true
    ORDER BY created_at DESC
  `);

  res.json(createSuccessResponse({
    manufacturers: result.rows
  }, 'Верифицированные производители'));
}));

/**
 * GET /api/users/stats
 * Статистика пользователей (только админ)
 */
router.get('/stats', adminOnly, catchAsync(async (req, res) => {
  const statsResult = await query(`
    SELECT 
      COUNT(*)::int as total_users,
      COUNT(*) FILTER (WHERE role = 'manufacturer')::int as manufacturers,
      COUNT(*) FILTER (WHERE role = 'customer')::int as customers,
      COUNT(*) FILTER (WHERE role = 'admin')::int as admins,
      COUNT(*) FILTER (WHERE role = 'manufacturer' AND verified = true)::int as verified_manufacturers,
      COUNT(*) FILTER (WHERE role LIKE 'tester_%')::int as testers
    FROM users
  `);

  // Статистика заявок на верификацию
  const verificationStatsResult = await query(`
    SELECT 
      COUNT(*)::int as total_requests,
      COUNT(*) FILTER (WHERE status = 'pending')::int as pending_requests,
      COUNT(*) FILTER (WHERE status = 'approved')::int as approved_requests,
      COUNT(*) FILTER (WHERE status = 'rejected')::int as rejected_requests
    FROM verification_requests
  `);

  const stats = {
    ...statsResult.rows[0],
    verification_requests: verificationStatsResult.rows[0]
  };

  res.json(createSuccessResponse(stats, 'Статистика пользователей'));
}));

/**
 * GET /api/users/:id
 * Получение данных конкретного пользователя
 * Заказчики могут видеть данные верифицированных производителей (кроме email и phone)
 */
router.get('/:id', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID пользователя')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const requesterId = req.user.id;
  const requesterRole = req.user.role;

  // Получаем данные пользователя
  const userResult = await query(`
    SELECT 
      id, email, name, phone, role, company, verified, 
      has_active_subscription, subscription_end_date, 
      verification_status, created_at, last_login_at
    FROM users 
    WHERE id = $1
  `, [id]);

  if (userResult.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  const user = userResult.rows[0];
  const isManufacturer = ['manufacturer', 'tester_manufacturer'].includes(user.role);
  const isCustomer = ['customer', 'tester_customer'].includes(requesterRole);
  const isAdmin = requesterRole === 'admin';
  const isOwner = id === requesterId;

  // Проверяем права доступа
  // 1. Владелец или админ - полный доступ
  // 2. Заказчик может видеть всех производителей (без email и phone)
  //    Если производитель в списке, значит он уже верифицирован
  // 3. Остальные - нет доступа
  let hasAccess = false;
  let shouldHideContactInfo = false;

  if (isOwner || isAdmin) {
    // Владелец или админ - полный доступ
    hasAccess = true;
  } else if (isCustomer && isManufacturer) {
    // Заказчик может видеть производителей (если они в списке, значит верифицированы)
    hasAccess = true;
    shouldHideContactInfo = true; // Скрываем email и phone для заказчиков
  } else {
    // Нет доступа
    hasAccess = false;
  }

  if (!hasAccess) {
    throw new AppError('У вас нет доступа к данным этого пользователя', 403);
  }

  // Исключаем email и phone из ответа для заказчиков
  if (shouldHideContactInfo) {
    delete user.email;
    delete user.phone;
  }

  // Если это производитель и запрашивающий имеет право видеть его данные,
  // добавляем данные верификации (документы, ИНН, устав, фото)
  // Если производитель в списке, значит он уже верифицирован
  if (isManufacturer && hasAccess) {
    const verificationResult = await query(`
      SELECT 
        id, manufacturer_name, company, address, description,
        documents, status, submitted_at, processed_at
      FROM verification_requests
      WHERE user_id = $1 AND status = 'approved'
      ORDER BY submitted_at DESC
      LIMIT 1
    `, [id]);

    if (verificationResult.rows.length > 0) {
      const verification = verificationResult.rows[0];
      
      // Парсим документы из JSONB
      let documents = null;
      if (verification.documents) {
        try {
          documents = typeof verification.documents === 'string' 
            ? JSON.parse(verification.documents) 
            : verification.documents;
        } catch (e) {
          console.error('Ошибка парсинга документов:', e);
        }
      }

      // Добавляем данные верификации к ответу
      user.verification = {
        address: verification.address,
        description: verification.description,
        documents: documents,
        submitted_at: verification.submitted_at,
        processed_at: verification.processed_at
      };
    }
  }

  res.json(createSuccessResponse(
    user,
    'Данные пользователя'
  ));
}));

/**
 * PUT /api/users/:id/role
 * Изменение роли пользователя (только админ)
 */
router.put('/:id/role', adminOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID пользователя'),
  body('role')
    .isIn(['admin', 'manufacturer', 'customer', 'tester_manufacturer', 'tester_customer'])
    .withMessage('Неверная роль')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { role } = req.body;

  // Проверяем что пользователь не меняет роль самому себе
  if (id === req.user.id) {
    throw new AppError('Нельзя изменить собственную роль', 400);
  }

  const result = await query(`
    UPDATE users 
    SET role = $1, updated_at = CURRENT_TIMESTAMP, updated_by = $2
    WHERE id = $3
    RETURNING id, email, name, role, verified
  `, [role, req.user.id, id]);

  if (result.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  res.json(createSuccessResponse(
    result.rows[0],
    'Роль пользователя изменена'
  ));
}));

/**
 * PUT /api/users/:id/subscription
 * Изменение подписки пользователя (только админ)
 * Позволяет добавлять или сокращать время подписки в часах и днях
 */
router.put('/:id/subscription', adminOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID пользователя'),
  body('hours')
    .optional()
    .isInt()
    .withMessage('Часы должны быть целым числом'),
  body('days')
    .optional()
    .isInt()
    .withMessage('Дни должны быть целым числом'),
  body('setDate')
    .optional()
    .isISO8601()
    .withMessage('Неверный формат даты')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { hours, days, setDate } = req.body;

  // Проверяем существование пользователя
  const userCheck = await query(
    'SELECT id, subscription_end_date, has_active_subscription FROM users WHERE id = $1',
    [id]
  );

  if (userCheck.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  const user = userCheck.rows[0];
  let newSubscriptionEndDate;

  if (setDate) {
    // Если указана конкретная дата, устанавливаем её
    newSubscriptionEndDate = new Date(setDate);
  } else if (hours !== undefined || days !== undefined) {
    // Если указаны часы или дни, изменяем текущую дату окончания
    const currentDate = user.subscription_end_date 
      ? new Date(user.subscription_end_date)
      : new Date();

    newSubscriptionEndDate = new Date(currentDate);
    
    if (hours !== undefined) {
      newSubscriptionEndDate.setHours(newSubscriptionEndDate.getHours() + hours);
    }
    
    if (days !== undefined) {
      newSubscriptionEndDate.setDate(newSubscriptionEndDate.getDate() + days);
    }
  } else {
    throw new AppError('Необходимо указать hours, days или setDate', 400);
  }

  // Обновляем подписку
  const result = await query(`
    UPDATE users 
    SET 
      subscription_end_date = $1,
      has_active_subscription = $2,
      updated_at = CURRENT_TIMESTAMP,
      updated_by = $3
    WHERE id = $4
    RETURNING id, email, name, subscription_end_date, has_active_subscription
  `, [
    newSubscriptionEndDate,
    newSubscriptionEndDate > new Date(), // Активна, если дата в будущем
    req.user.id,
    id
  ]);

  res.json(createSuccessResponse({
    id: result.rows[0].id,
    subscriptionEndDate: result.rows[0].subscription_end_date,
    hasActiveSubscription: result.rows[0].has_active_subscription
  }, 'Подписка пользователя обновлена'));
}));

/**
 * PUT /api/users/:id
 * Обновление данных пользователя (только админ)
 */
router.put('/:id', adminOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID пользователя'),
  body('name')
    .optional()
    .isLength({ min: 2, max: 100 })
    .withMessage('Имя должно содержать от 2 до 100 символов'),
  body('phone')
    .optional()
    .matches(/^\+?[1-9]\d{1,14}$/)
    .withMessage('Введите корректный номер телефона'),
  body('company')
    .optional()
    .isLength({ max: 200 })
    .withMessage('Название компании не должно превышать 200 символов'),
  body('verified')
    .optional()
    .isBoolean()
    .withMessage('Параметр verified должен быть boolean'),
  body('hasActiveSubscription')
    .optional()
    .isBoolean()
    .withMessage('Параметр hasActiveSubscription должен быть boolean')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { name, phone, company, verified, hasActiveSubscription } = req.body;

  // Проверяем существование пользователя
  const userCheck = await query('SELECT id FROM users WHERE id = $1', [id]);
  if (userCheck.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  const updateFields = [];
  const updateValues = [];
  let paramCount = 0;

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

  if (verified !== undefined) {
    updateFields.push(`verified = $${++paramCount}`);
    updateValues.push(verified);
    
    if (verified) {
      updateFields.push(`verified_at = CURRENT_TIMESTAMP`);
      updateFields.push(`verified_by = $${++paramCount}`);
      updateValues.push(req.user.id);
    }
  }

  if (hasActiveSubscription !== undefined) {
    updateFields.push(`has_active_subscription = $${++paramCount}`);
    updateValues.push(hasActiveSubscription);
  }

  if (updateFields.length === 0) {
    throw new AppError('Нет данных для обновления', 400);
  }

  // Добавляем updated_at и updated_by
  updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
  updateFields.push(`updated_by = $${++paramCount}`);
  updateValues.push(req.user.id);

  // Добавляем id в конец для WHERE условия
  const whereParamIndex = ++paramCount;
  updateValues.push(id);

  const updateQuery = `
    UPDATE users 
    SET ${updateFields.join(', ')}
    WHERE id = $${whereParamIndex}
    RETURNING id, email, name, phone, role, company, verified, has_active_subscription, verification_status
  `;

  const result = await query(updateQuery, updateValues);

  res.json(createSuccessResponse(
    result.rows[0],
    'Данные пользователя обновлены'
  ));
}));

/**
 * DELETE /api/users/:id
 * Удаление пользователя (только админ)
 */
router.delete('/:id', adminOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID пользователя')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id } = req.params;

  // Проверяем что админ не удаляет сам себя
  if (id === req.user.id) {
    throw new AppError('Нельзя удалить собственный аккаунт', 400);
  }

  const result = await query('DELETE FROM users WHERE id = $1 RETURNING id, email, name', [id]);

  if (result.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  res.json(createSuccessResponse(
    result.rows[0],
    'Пользователь удален'
  ));
}));

export default router;
