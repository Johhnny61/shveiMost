/**
 * Маршруты для системы оплаты подписок
 * Файловая структура:
 * - POST /api/payments/request - Подача заявки на оплату подписки
 * - GET  /api/payments/requests - Список заявок на оплату (админ)
 * - PUT  /api/payments/requests/:id/approve - Одобрение оплаты (админ)
 * - PUT  /api/payments/requests/:id/reject - Отклонение оплаты (админ)
 * - GET  /api/payments/my-requests - Мои заявки на оплату
 * - GET  /api/payments/subscription/status - Статус подписки
 */

import express from 'express';
import { body, param, query as expressQuery, validationResult } from 'express-validator';
import { query, transaction } from '../config/database.js';
import { adminOnly, manufacturerOnly } from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';

const router = express.Router();

/**
 * POST /api/payments/request
 * Подача заявки на оплату подписки (только производители)
 */
router.post('/request', manufacturerOnly, [
  body('amount')
    .isInt({ min: 100 })
    .withMessage('Сумма должна быть не менее 100 сомов'),
  body('period')
    .isIn(['month', 'year'])
    .withMessage('Период должен быть month или year'),
  body('receiptUrl')
    .isURL({ 
      require_protocol: true,
      require_tld: false, // Разрешаем localhost
      allow_protocol_relative_urls: false
    })
    .withMessage('Некорректный URL чека'),
  body('receiptFileName')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Имя файла чека слишком длинное')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    console.error('❌ Ошибки валидации заявки на оплату:', errors.array());
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { amount, period, receiptUrl, receiptFileName } = req.body;
  const userId = req.user.id;

  // Проверяем активные заявки
  const pendingRequest = await query(
    'SELECT id FROM payment_requests WHERE user_id = $1 AND status = $2',
    [userId, 'pending']
  );

  if (pendingRequest.rows.length > 0) {
    throw new AppError('У вас уже есть активная заявка на оплату', 409);
  }

  const result = await query(`
    INSERT INTO payment_requests (
      user_id, amount, period, receipt_url, receipt_file_name, status
    ) VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *
  `, [
    userId,
    parseInt(amount),
    period,
    receiptUrl,
    receiptFileName || null,
    'pending'
  ]);

  res.status(201).json(createSuccessResponse({
    id: result.rows[0].id,
    amount: result.rows[0].amount,
    period: result.rows[0].period,
    status: result.rows[0].status,
    submittedAt: result.rows[0].submitted_at
  }, 'Заявка на оплату подана'));
}));

/**
 * GET /api/payments/requests
 * GET /api/payments/all-requests (алиас для совместимости)
 * Получение списка заявок на оплату (только админ)
 */
router.get(['/requests', '/all-requests'], adminOnly, [
  expressQuery('status')
    .optional()
    .isIn(['pending', 'approved', 'rejected', 'all'])
    .withMessage('Неверный статус'),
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

  const { status = 'all', limit = 50, offset = 0 } = req.query;

  let baseQuery = `
    SELECT 
      pr.*,
      u.name as user_name,
      u.email as user_email,
      u.company as user_company,
      ua.name as processed_by_name
    FROM payment_requests pr
    LEFT JOIN users u ON pr.user_id = u.id
    LEFT JOIN users ua ON pr.processed_by = ua.id
  `;

  const params = [];
  let paramCount = 0;

  if (status !== 'all') {
    baseQuery += ` WHERE pr.status = $${++paramCount}`;
    params.push(status);
  }

  baseQuery += ` ORDER BY pr.submitted_at DESC LIMIT $${++paramCount} OFFSET $${++paramCount}`;
  params.push(parseInt(limit), parseInt(offset));

  const result = await query(baseQuery, params);

  // Получаем общее количество
  let countQuery = 'SELECT COUNT(*)::int as total FROM payment_requests';
  if (status !== 'all') {
    countQuery += ' WHERE status = $1';
  }

  const countParams = status !== 'all' ? [status] : [];
  const countResult = await query(countQuery, countParams);

  const requests = result.rows.map(request => ({
    id: request.id,
    userId: request.user_id,
    userName: request.user_name,
    userEmail: request.user_email,
    userCompany: request.user_company,
    amount: request.amount,
    period: request.period,
    receiptUrl: request.receipt_url,
    receiptFileName: request.receipt_file_name,
    status: request.status,
    submittedAt: request.submitted_at,
    processedAt: request.processed_at,
    processedBy: request.processed_by,
    processedByName: request.processed_by_name,
    rejectionReason: request.rejection_reason,
    notes: request.notes
  }));

  res.json(createSuccessResponse({
    requests,
    pagination: {
      total: countResult.rows[0].total,
      limit: parseInt(limit),
      offset: parseInt(offset),
      hasMore: countResult.rows[0].total > parseInt(offset) + requests.length
    }
  }, 'Заявки на оплату'));
}));

/**
 * GET /api/payments/my-requests
 * Получение своих заявок на оплату
 */
router.get('/my-requests', manufacturerOnly, catchAsync(async (req, res) => {
  const userId = req.user.id;

  const result = await query(`
    SELECT 
      pr.*,
      ua.name as processed_by_name
    FROM payment_requests pr
    LEFT JOIN users ua ON pr.processed_by = ua.id
    WHERE pr.user_id = $1
    ORDER BY pr.submitted_at DESC
  `, [userId]);

  const requests = result.rows.map(request => ({
    id: request.id,
    amount: request.amount,
    period: request.period,
    receiptUrl: request.receipt_url,
    receiptFileName: request.receipt_file_name,
    status: request.status,
    submittedAt: request.submitted_at,
    processedAt: request.processed_at,
    processedByName: request.processed_by_name,
    rejectionReason: request.rejection_reason,
    notes: request.notes
  }));

  res.json(createSuccessResponse({
    requests
  }, 'Заявки на оплату'));
}));

/**
 * GET /api/payments/subscription/status
 * Получение статуса подписки текущего пользователя
 */
router.get('/subscription/status', catchAsync(async (req, res) => {
  const userId = req.user.id;

  const result = await query(`
    SELECT 
      has_active_subscription,
      subscription_end_date,
      role
    FROM users 
    WHERE id = $1
  `, [userId]);

  if (result.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  const user = result.rows[0];

  // Для заказчиков подписка всегда активна (бесплатная)
  const subscriptionStatus = {
    hasActiveSubscription: user.role === 'customer' ? true : user.has_active_subscription,
    subscriptionEndDate: user.subscription_end_date,
    subscriptionType: user.role === 'customer' ? 'free' : 'paid',
    daysRemaining: null
  };

  // Вычисляем оставшиеся дни для платной подписки
  if (user.subscription_end_date && user.role !== 'customer') {
    const endDate = new Date(user.subscription_end_date);
    const now = new Date();
    const diffTime = endDate - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    subscriptionStatus.daysRemaining = diffDays > 0 ? diffDays : 0;
  }

  res.json(createSuccessResponse(
    subscriptionStatus,
    'Статус подписки'
  ));
}));

/**
 * GET /api/payments/subscription/status/:userId
 * Получение статуса подписки конкретного пользователя (админ только)
 */
router.get('/subscription/status/:userId', adminOnly, [
  param('userId')
    .isUUID()
    .withMessage('Неверный ID пользователя')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { userId } = req.params;

  const result = await query(`
    SELECT 
      has_active_subscription,
      subscription_end_date,
      role
    FROM users 
    WHERE id = $1
  `, [userId]);

  if (result.rows.length === 0) {
    throw new AppError('Пользователь не найден', 404);
  }

  const user = result.rows[0];
  
  const subscriptionStatus = {
    hasActiveSubscription: user.role === 'customer' ? true : user.has_active_subscription,
    subscriptionEndDate: user.subscription_end_date,
    subscriptionType: user.role === 'customer' ? 'free' : 'paid',
    daysRemaining: null
  };

  // Вычисляем оставшиеся дни для платной подписки
  if (user.subscription_end_date && user.role !== 'customer') {
    const endDate = new Date(user.subscription_end_date);
    const now = new Date();
    const diffTime = endDate - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    subscriptionStatus.daysRemaining = diffDays > 0 ? diffDays : 0;
  }

  res.json(createSuccessResponse(
    subscriptionStatus,
    'Статус подписки пользователя'
  ));
}));

/**
 * PUT /api/payments/requests/:id/approve
 * Одобрение заявки на оплату (только админ)
 */
router.put('/requests/:id/approve', adminOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заявки'),
  body('notes')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Заметки не должны превышать 1000 символов')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { notes = '' } = req.body;
  const adminId = req.user.id;

  const result = await transaction(async (client) => {
    // Получаем заявку
    const requestResult = await client.query(
      'SELECT user_id, period, status FROM payment_requests WHERE id = $1',
      [id]
    );

    if (requestResult.rows.length === 0) {
      throw new AppError('Заявка на оплату не найдена', 404);
    }

    const request = requestResult.rows[0];

    if (request.status !== 'pending') {
      throw new AppError('Можно одобрить только ожидающие заявки', 400);
    }

    // Вычисляем дату окончания подписки
    const now = new Date();
    const endDate = new Date(now);
    
    if (request.period === 'month') {
      endDate.setMonth(endDate.getMonth() + 1);
    } else if (request.period === 'year') {
      endDate.setFullYear(endDate.getFullYear() + 1);
    }

    // Одобряем заявку
    const updateRequestResult = await client.query(`
      UPDATE payment_requests 
      SET 
        status = 'approved',
        processed_at = CURRENT_TIMESTAMP,
        processed_by = $1,
        notes = $2
      WHERE id = $3
      RETURNING *
    `, [adminId, notes, id]);

    // Активируем подписку пользователя
    await client.query(`
      UPDATE users 
      SET 
        has_active_subscription = true,
        subscription_end_date = $1,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `, [endDate, request.user_id]);

    return updateRequestResult.rows[0];
  });

  res.json(createSuccessResponse({
    id: result.id,
    status: result.status,
    processedAt: result.processed_at,
    notes: result.notes
  }, 'Оплата одобрена, подписка активирована'));
}));

/**
 * PUT /api/payments/requests/:id/reject
 * Отклонение заявки на оплату (только админ)
 */
router.put('/requests/:id/reject', adminOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заявки'),
  body('rejectionReason')
    .isLength({ min: 10, max: 1000 })
    .withMessage('Причина отклонения должна содержать от 10 до 1000 символов'),
  body('notes')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Заметки не должны превышать 1000 символов')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { rejectionReason, notes = '' } = req.body;
  const adminId = req.user.id;

  // Получаем заявку
  const requestResult = await query(
    'SELECT status FROM payment_requests WHERE id = $1',
    [id]
  );

  if (requestResult.rows.length === 0) {
    throw new AppError('Заявка на оплату не найдена', 404);
  }

  if (requestResult.rows[0].status !== 'pending') {
    throw new AppError('Можно отклонить только ожидающие заявки', 400);
  }

  // Отклоняем заявку
  const result = await query(`
    UPDATE payment_requests 
    SET 
      status = 'rejected',
      processed_at = CURRENT_TIMESTAMP,
      processed_by = $1,
      rejection_reason = $2,
      notes = $3
    WHERE id = $4
    RETURNING *
  `, [adminId, rejectionReason, notes, id]);

  res.json(createSuccessResponse({
    id: result.rows[0].id,
    status: result.rows[0].status,
    processedAt: result.rows[0].processed_at,
    rejectionReason: result.rows[0].rejection_reason,
    notes: result.rows[0].notes
  }, 'Заявка на оплату отклонена'));
}));

export default router;
