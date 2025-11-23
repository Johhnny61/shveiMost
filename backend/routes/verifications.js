/**
 * Маршруты для системы верификации производителей
 * Файловая структура:
 * - POST /api/verifications/request - Подача заявки на верификацию
 * - GET  /api/verifications/requests - Список заявок (админ)
 * - PUT  /api/verifications/requests/:id/approve - Одобрение заявки (админ)
 * - PUT  /api/verifications/requests/:id/reject - Отклонение заявки (админ)
 * - GET  /api/verifications/my-request - Моя заявка на верификацию
 */

import express from 'express';
import { body, param, query as expressQuery, validationResult } from 'express-validator';
import { query, transaction } from '../config/database.js';
import { adminOnly, manufacturerOnly } from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';

const router = express.Router();

/**
 * POST /api/verifications/request
 * Подача заявки на верификацию (только производители)
 */
router.post('/request', manufacturerOnly, [
  body('manufacturerName')
    .isLength({ min: 2, max: 255 })
    .withMessage('Название производителя должно содержать от 2 до 255 символов'),
  body('email')
    .isEmail()
    .withMessage('Введите корректный email адрес'),
  body('phone')
    .matches(/^\+?[1-9]\d{1,14}$/)
    .withMessage('Введите корректный номер телефона'),
  body('company')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Название компании не должно превышать 255 символов'),
  body('address')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Адрес не должен превышать 500 символов'),
  body('description')
    .optional()
    .isLength({ max: 2000 })
    .withMessage('Описание не должно превышать 2000 символов'),
  body('employees')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Количество работников не должно превышать 255 символов'),
  body('experience')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Опыт работы не должен превышать 255 символов'),
  body('documents')
    .isObject()
    .withMessage('Документы должны быть объектом')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const {
    manufacturerName,
    email,
    phone,
    company,
    address,
    description,
    employees,
    experience,
    documents
  } = req.body;

  const userId = req.user.id;

  // Проверяем существующую заявку
  const existingRequest = await query(
    'SELECT id, status FROM verification_requests WHERE user_id = $1',
    [userId]
  );

  if (existingRequest.rows.length > 0) {
    const existing = existingRequest.rows[0];
    if (existing.status === 'pending') {
      throw new AppError('У вас уже есть активная заявка на верификацию', 409);
    }
    if (existing.status === 'approved') {
      throw new AppError('Вы уже верифицированы', 409);
    }
  }

  const result = await query(`
    INSERT INTO verification_requests (
      user_id, manufacturer_name, email, phone, company, 
      address, description, employees, experience, documents, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *
  `, [
    userId,
    manufacturerName,
    email,
    phone,
    company || null,
    address || null,
    description || null,
    employees || null,
    experience || null,
    JSON.stringify(documents),
    'pending'
  ]);

  res.status(201).json(createSuccessResponse({
    id: result.rows[0].id,
    manufacturerName: result.rows[0].manufacturer_name,
    email: result.rows[0].email,
    phone: result.rows[0].phone,
    company: result.rows[0].company,
    status: result.rows[0].status,
    submittedAt: result.rows[0].submitted_at
  }, 'Заявка на верификацию подана'));
}));

/**
 * GET /api/verifications/requests
 * Получение списка заявок на верификацию (только админ)
 */
router.get('/requests', adminOnly, [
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
      vr.*,
      u.name as user_name,
      u.email as user_email,
      ua.name as processed_by_name
    FROM verification_requests vr
    LEFT JOIN users u ON vr.user_id = u.id
    LEFT JOIN users ua ON vr.processed_by = ua.id
  `;

  const params = [];
  let paramCount = 0;

  if (status !== 'all') {
    baseQuery += ` WHERE vr.status = $${++paramCount}`;
    params.push(status);
  }

  baseQuery += ` ORDER BY vr.submitted_at DESC LIMIT $${++paramCount} OFFSET $${++paramCount}`;
  params.push(parseInt(limit), parseInt(offset));

  const result = await query(baseQuery, params);

  // Получаем общее количество
  let countQuery = 'SELECT COUNT(*)::int as total FROM verification_requests';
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
    manufacturerName: request.manufacturer_name,
    email: request.email,
    phone: request.phone,
    company: request.company,
    address: request.address,
    description: request.description,
    employees: request.employees,
    experience: request.experience,
    documents: request.documents,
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
  }, 'Заявки на верификацию'));
}));

/**
 * GET /api/verifications/my-request
 * Получение своей заявки на верификацию
 */
router.get('/my-request', manufacturerOnly, catchAsync(async (req, res) => {
  const userId = req.user.id;

  const result = await query(`
    SELECT 
      vr.*,
      ua.name as processed_by_name
    FROM verification_requests vr
    LEFT JOIN users ua ON vr.processed_by = ua.id
    WHERE vr.user_id = $1
    ORDER BY vr.submitted_at DESC
    LIMIT 1
  `, [userId]);

  if (result.rows.length === 0) {
    throw new AppError('Заявка на верификацию не найдена', 404);
  }

  const request = result.rows[0];

  res.json(createSuccessResponse({
    id: request.id,
    manufacturerName: request.manufacturer_name,
    email: request.email,
    phone: request.phone,
    company: request.company,
    address: request.address,
    description: request.description,
    employees: request.employees,
    experience: request.experience,
    documents: request.documents,
    status: request.status,
    submittedAt: request.submitted_at,
    processedAt: request.processed_at,
    processedByName: request.processed_by_name,
    rejectionReason: request.rejection_reason,
    notes: request.notes
  }, 'Заявка на верификацию'));
}));

/**
 * PUT /api/verifications/requests/:id/approve
 * Одобрение заявки на верификацию (только админ)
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
      'SELECT user_id, status FROM verification_requests WHERE id = $1',
      [id]
    );

    if (requestResult.rows.length === 0) {
      throw new AppError('Заявка на верификацию не найдена', 404);
    }

    const request = requestResult.rows[0];

    if (request.status !== 'pending') {
      throw new AppError('Можно одобрить только ожидающие заявки', 400);
    }

    // Одобряем заявку
    const updateRequestResult = await client.query(`
      UPDATE verification_requests 
      SET 
        status = 'approved',
        processed_at = CURRENT_TIMESTAMP,
        processed_by = $1,
        notes = $2
      WHERE id = $3
      RETURNING *
    `, [adminId, notes, id]);

    // Верифицируем пользователя
    await client.query(`
      UPDATE users 
      SET 
        verified = true,
        verified_at = CURRENT_TIMESTAMP,
        verified_by = $1,
        verification_status = 'approved',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `, [adminId, request.user_id]);

    return updateRequestResult.rows[0];
  });

  res.json(createSuccessResponse({
    id: result.id,
    status: result.status,
    processedAt: result.processed_at,
    notes: result.notes
  }, 'Заявка на верификацию одобрена'));
}));

/**
 * PUT /api/verifications/requests/:id/reject
 * Отклонение заявки на верификацию (только админ)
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

  const result = await transaction(async (client) => {
    // Получаем заявку
    const requestResult = await client.query(
      'SELECT user_id, status FROM verification_requests WHERE id = $1',
      [id]
    );

    if (requestResult.rows.length === 0) {
      throw new AppError('Заявка на верификацию не найдена', 404);
    }

    const request = requestResult.rows[0];

    if (request.status !== 'pending') {
      throw new AppError('Можно отклонить только ожидающие заявки', 400);
    }

    // Отклоняем заявку
    const updateRequestResult = await client.query(`
      UPDATE verification_requests 
      SET 
        status = 'rejected',
        processed_at = CURRENT_TIMESTAMP,
        processed_by = $1,
        rejection_reason = $2,
        notes = $3
      WHERE id = $4
      RETURNING *
    `, [adminId, rejectionReason, notes, id]);

    // Обновляем статус пользователя
    await client.query(`
      UPDATE users 
      SET 
        verification_status = 'rejected',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [request.user_id]);

    return updateRequestResult.rows[0];
  });

  res.json(createSuccessResponse({
    id: result.id,
    status: result.status,
    processedAt: result.processed_at,
    rejectionReason: result.rejection_reason,
    notes: result.notes
  }, 'Заявка на верификацию отклонена'));
}));

export default router;
