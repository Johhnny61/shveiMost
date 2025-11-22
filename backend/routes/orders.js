/**
 * Маршруты для управления заказами
 * Файловая структура:
 * - GET  /api/orders - Список заказов (с фильтрацией по роли)
 * - POST /api/orders - Создание заказа (только заказчики)
 * - GET  /api/orders/:id - Детали заказа
 * - PUT  /api/orders/:id - Обновление заказа
 * - DELETE /api/orders/:id - Удаление заказа (только админ)
 * - POST /api/orders/:id/responses - Создание отклика (производители)
 * - PUT  /api/orders/:id/select-manufacturer - Выбор производителя (заказчики)
 * - PUT  /api/orders/:id/status - Обновление статуса заказа
 * - PUT  /api/orders/:id/production-status - Обновление производственного статуса
 */

import express from 'express';
import { body, query as expressQuery, param, validationResult } from 'express-validator';
import { query, transaction } from '../config/database.js';
import { 
  adminOnly, 
  customerOnly, 
  manufacturerOnly, 
  verifiedManufacturerOnly,
  requireRoles 
} from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';

const router = express.Router();

/**
 * GET /api/orders
 * Получение списка заказов с фильтрацией по роли пользователя
 */
router.get('/', [
  expressQuery('status')
    .optional()
    .isIn(['open', 'in_progress', 'completed', 'cancelled', 'all'])
    .withMessage('Неверный статус заказа'),
  expressQuery('category')
    .optional()
    .isLength({ max: 100 })
    .withMessage('Категория слишком длинная'),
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

  const { status = 'all', category, limit = 50, offset = 0 } = req.query;
  const { role, id: userId } = req.user;

  let baseQuery = `
    SELECT 
      o.*,
      u.name as customer_name,
      um.name as selected_manufacturer_name,
      (
        SELECT COUNT(*)::int 
        FROM order_responses r 
        WHERE r.order_id = o.id
      ) as response_count
    FROM orders o
    LEFT JOIN users u ON o.customer_id = u.id
    LEFT JOIN users um ON o.selected_manufacturer_id = um.id
  `;

  const conditions = [];
  const params = [];
  let paramCount = 0;

  // Фильтрация по роли пользователя
  if (role === 'customer' || role === 'tester_customer') {
    // Заказчик видит только свои заказы
    conditions.push(`o.customer_id = $${++paramCount}`);
    params.push(userId);
  } else if (role === 'manufacturer' || role === 'tester_manufacturer') {
    // Производитель видит открытые заказы и заказы где он выбран исполнителем
    conditions.push(`(o.status = 'open' OR o.selected_manufacturer_id = $${++paramCount})`);
    params.push(userId);
  }
  // Администратор видит все заказы (условие не добавляется)

  // Фильтрация по статусу
  if (status !== 'all') {
    conditions.push(`o.status = $${++paramCount}`);
    params.push(status);
  }

  // Фильтрация по категории
  if (category) {
    conditions.push(`o.category = $${++paramCount}`);
    params.push(category);
  }

  // Собираем финальный запрос
  if (conditions.length > 0) {
    baseQuery += ` WHERE ${conditions.join(' AND ')}`;
  }

  baseQuery += ` ORDER BY o.created_at DESC`;
  baseQuery += ` LIMIT $${++paramCount} OFFSET $${++paramCount}`;
  params.push(parseInt(limit), parseInt(offset));

  const result = await query(baseQuery, params);

  // Получаем общее количество для пагинации
  let countQuery = `
    SELECT COUNT(*)::int as total 
    FROM orders o
  `;
  
  if (conditions.length > 0) {
    countQuery += ` WHERE ${conditions.join(' AND ')}`;
  }

  const countResult = await query(countQuery, params.slice(0, -2)); // Убираем LIMIT и OFFSET

  const orders = result.rows.map(order => ({
    ...order,
    imageUrls: order.image_urls || [],
    tags: order.tags || [],
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    workStartedAt: order.work_started_at,
    completedAt: order.completed_at,
    lastMessage: order.last_message,
    lastMessageAt: order.last_message_at,
    unreadCount: order.unread_count || 0,
    responseCount: order.response_count || 0
  }));

  res.json(createSuccessResponse({
    orders,
    pagination: {
      total: countResult.rows[0].total,
      limit: parseInt(limit),
      offset: parseInt(offset),
      hasMore: countResult.rows[0].total > parseInt(offset) + orders.length
    }
  }, 'Список заказов'));
}));

/**
 * POST /api/orders
 * Создание нового заказа (заказчики и админы)
 */
router.post('/', requireRoles(['customer', 'admin', 'tester_customer']), [
  body('title')
    .isLength({ min: 5, max: 255 })
    .withMessage('Заголовок должен содержать от 5 до 255 символов'),
  body('category')
    .isLength({ min: 2, max: 100 })
    .withMessage('Категория должна содержать от 2 до 100 символов'),
  body('quantity')
    .isInt({ min: 1 })
    .withMessage('Количество должно быть положительным числом'),
  body('description')
    .isLength({ min: 10, max: 2000 })
    .withMessage('Описание должно содержать от 10 до 2000 символов'),
  body('budget')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Бюджет должен быть неотрицательным числом'),
  body('deadline')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Срок выполнения слишком длинный'),
  body('fabric')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Ткань слишком длинная'),
  body('region')
    .optional()
    .isLength({ max: 100 })
    .withMessage('Регион слишком длинный'),
  body('priority')
    .optional()
    .isIn(['low', 'normal', 'high'])
    .withMessage('Приоритет должен быть low, normal или high'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Теги должны быть массивом'),
  body('imageUrls')
    .optional()
    .isArray()
    .withMessage('URL изображений должны быть массивом')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const {
    title,
    category,
    quantity,
    description,
    budget,
    deadline,
    fabric,
    region,
    priority = 'normal',
    tags = [],
    imageUrls = []
  } = req.body;

  const result = await query(`
    INSERT INTO orders (
      customer_id, customer_name, title, category, quantity, 
      description, budget, deadline, fabric, region, priority, 
      tags, image_urls, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    RETURNING *
  `, [
    req.user.id,
    req.user.name,
    title,
    category,
    parseInt(quantity),
    description,
    budget ? parseInt(budget) : null,
    deadline || null,
    fabric || null,
    region || null,
    priority,
    tags,
    imageUrls,
    'open'
  ]);

  const order = result.rows[0];

  res.status(201).json(createSuccessResponse({
    ...order,
    imageUrls: order.image_urls || [],
    tags: order.tags || [],
    createdAt: order.created_at,
    updatedAt: order.updated_at
  }, 'Заказ успешно создан'));
}));

/**
 * GET /api/orders/:id
 * Получение детальной информации о заказе
 */
router.get('/:id', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { role, id: userId } = req.user;

  // Получаем заказ с откликами
  const orderResult = await query(`
    SELECT 
      o.*,
      u.name as customer_name,
      u.email as customer_email,
      u.phone as customer_phone,
      um.name as selected_manufacturer_name,
      um.email as selected_manufacturer_email,
      um.phone as selected_manufacturer_phone
    FROM orders o
    LEFT JOIN users u ON o.customer_id = u.id
    LEFT JOIN users um ON o.selected_manufacturer_id = um.id
    WHERE o.id = $1
  `, [id]);

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  const order = orderResult.rows[0];

  // Проверяем права доступа
  const hasAccess = 
    role === 'admin' ||
    order.customer_id === userId ||
    (order.status === 'open' && (role === 'manufacturer' || role === 'tester_manufacturer')) ||
    order.selected_manufacturer_id === userId ||
    role.startsWith('tester_');

  if (!hasAccess) {
    throw new AppError('У вас нет доступа к этому заказу', 403);
  }

  // Получаем отклики на заказ
  const responsesResult = await query(`
    SELECT 
      r.*,
      u.name as manufacturer_name,
      u.company as manufacturer_company,
      u.verified as manufacturer_verified
    FROM order_responses r
    LEFT JOIN users u ON r.manufacturer_id = u.id
    WHERE r.order_id = $1
    ORDER BY r.submitted_at DESC
  `, [id]);

  res.json(createSuccessResponse({
    ...order,
    imageUrls: order.image_urls || [],
    tags: order.tags || [],
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    workStartedAt: order.work_started_at,
    completedAt: order.completed_at,
    confirmedAt: order.confirmed_at,
    responses: responsesResult.rows.map(response => ({
      ...response,
      submittedAt: response.submitted_at
    }))
  }, 'Детали заказа'));
}));

/**
 * POST /api/orders/:id/responses
 * Создание отклика на заказ (только верифицированные производители)
 */
router.post('/:id/responses', verifiedManufacturerOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  body('proposedPrice')
    .isInt({ min: 1 })
    .withMessage('Предложенная цена должна быть положительным числом'),
  body('proposedDeadline')
    .isLength({ min: 1, max: 255 })
    .withMessage('Предложенный срок должен содержать от 1 до 255 символов'),
  body('message')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Сообщение не должно превышать 1000 символов')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { proposedPrice, proposedDeadline, message = '' } = req.body;

  // Проверяем существование заказа и его статус
  const orderResult = await query(
    'SELECT status, customer_id FROM orders WHERE id = $1',
    [id]
  );

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  const order = orderResult.rows[0];

  if (order.status !== 'open') {
    throw new AppError('На этот заказ нельзя оставлять отклики', 400);
  }

  if (order.customer_id === req.user.id) {
    throw new AppError('Нельзя откликнуться на собственный заказ', 400);
  }

  // Проверяем существующий отклик
  const existingResponse = await query(
    'SELECT id FROM order_responses WHERE order_id = $1 AND manufacturer_id = $2',
    [id, req.user.id]
  );

  if (existingResponse.rows.length > 0) {
    throw new AppError('Вы уже оставили отклик на этот заказ', 409);
  }

  // Создаем отклик
  const result = await query(`
    INSERT INTO order_responses (
      order_id, manufacturer_id, manufacturer_name, company,
      proposed_price, proposed_deadline, message
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *
  `, [
    id,
    req.user.id,
    req.user.name,
    req.user.company || null,
    parseInt(proposedPrice),
    proposedDeadline,
    message
  ]);

  res.status(201).json(createSuccessResponse({
    ...result.rows[0],
    submittedAt: result.rows[0].submitted_at
  }, 'Отклик успешно отправлен'));
}));

/**
 * PUT /api/orders/:id/select-manufacturer
 * Выбор производителя для выполнения заказа (только заказчики)
 */
router.put('/:id/select-manufacturer', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  body('responseId')
    .isUUID()
    .withMessage('Неверный ID отклика')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { responseId } = req.body;

  const result = await transaction(async (client) => {
    // Проверяем заказ
    const orderResult = await client.query(
      'SELECT customer_id, status FROM orders WHERE id = $1',
      [id]
    );

    if (orderResult.rows.length === 0) {
      throw new AppError('Заказ не найден', 404);
    }

    const order = orderResult.rows[0];

    if (order.customer_id !== req.user.id && req.user.role !== 'admin') {
      throw new AppError('Только заказчик может выбрать производителя', 403);
    }

    if (order.status !== 'open') {
      throw new AppError('Нельзя выбрать производителя для этого заказа', 400);
    }

    // Получаем отклик
    const responseResult = await client.query(
      'SELECT * FROM order_responses WHERE id = $1 AND order_id = $2',
      [responseId, id]
    );

    if (responseResult.rows.length === 0) {
      throw new AppError('Отклик не найден', 404);
    }

    const selectedResponse = responseResult.rows[0];

    // Обновляем заказ
    const updateResult = await client.query(`
      UPDATE orders 
      SET 
        selected_manufacturer_id = $1,
        selected_manufacturer_name = $2,
        selected_response = $3,
        status = 'in_progress',
        work_started_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
    `, [
      selectedResponse.manufacturer_id,
      selectedResponse.manufacturer_name,
      JSON.stringify(selectedResponse),
      id
    ]);

    // Обновляем статус отклика на принятый
    await client.query(
      'UPDATE order_responses SET status = $1 WHERE id = $2',
      ['accepted', responseId]
    );

    // Отклоняем остальные отклики
    await client.query(
      'UPDATE order_responses SET status = $1 WHERE order_id = $2 AND id != $3',
      ['rejected', id, responseId]
    );

    return updateResult.rows[0];
  });

  res.json(createSuccessResponse({
    ...result,
    imageUrls: result.image_urls || [],
    tags: result.tags || []
  }, 'Производитель успешно выбран'));
}));

/**
 * PUT /api/orders/:id/status
 * Обновление статуса заказа
 */
router.put('/:id/status', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  body('status')
    .isIn(['open', 'in_progress', 'completed', 'cancelled'])
    .withMessage('Неверный статус заказа')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { status } = req.body;

  // Проверяем права доступа
  const orderResult = await query(
    'SELECT customer_id, selected_manufacturer_id, status as current_status FROM orders WHERE id = $1',
    [id]
  );

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  const order = orderResult.rows[0];
  const canUpdate = 
    req.user.role === 'admin' ||
    order.customer_id === req.user.id ||
    order.selected_manufacturer_id === req.user.id;

  if (!canUpdate) {
    throw new AppError('У вас нет прав для изменения статуса этого заказа', 403);
  }

  // Логика переходов статусов
  const allowedTransitions = {
    'open': ['in_progress', 'cancelled'],
    'in_progress': ['completed', 'cancelled'],
    'completed': [], // Завершенный заказ нельзя изменить
    'cancelled': ['open'] // Только админ может вернуть отмененный заказ
  };

  if (!allowedTransitions[order.current_status]?.includes(status) && req.user.role !== 'admin') {
    throw new AppError(`Нельзя изменить статус с ${order.current_status} на ${status}`, 400);
  }

  const updateFields = ['status = $2', 'updated_at = CURRENT_TIMESTAMP'];
  const updateValues = [id, status];

  if (status === 'completed') {
    updateFields.push('completed_at = CURRENT_TIMESTAMP');
  } else if (status === 'cancelled') {
    updateFields.push('cancelled_at = CURRENT_TIMESTAMP');
  }

  const result = await query(`
    UPDATE orders 
    SET ${updateFields.join(', ')}
    WHERE id = $1
    RETURNING *
  `, updateValues);

  res.json(createSuccessResponse({
    ...result.rows[0],
    imageUrls: result.rows[0].image_urls || [],
    tags: result.rows[0].tags || []
  }, 'Статус заказа обновлен'));
}));

/**
 * PUT /api/orders/:id/production-status
 * Обновление производственного статуса (только производители)
 */
router.put('/:id/production-status', manufacturerOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  body('productionStatus')
    .isIn([
      'awaiting_payment', 'materials_purchase', 'pattern_development',
      'cutting_prep', 'sewing', 'quality_control', 'packaging',
      'shipped', 'awaiting_final_payment', 'awaiting_confirmation'
    ])
    .withMessage('Неверный производственный статус')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  let { productionStatus } = req.body;

  // Проверяем права доступа
  const orderResult = await query(
    'SELECT selected_manufacturer_id, status FROM orders WHERE id = $1',
    [id]
  );

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  const order = orderResult.rows[0];

  if (order.selected_manufacturer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Только выбранный производитель может обновлять производственный статус', 403);
  }

  if (order.status !== 'in_progress') {
    throw new AppError('Производственный статус можно обновлять только для заказов в работе', 400);
  }

  // Автоматический переход на "ожидание подтверждения" при отправке
  if (productionStatus === 'shipped') {
    productionStatus = 'awaiting_confirmation';
  }

  const result = await query(`
    UPDATE orders 
    SET 
      production_status = $2,
      production_status_updated_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING *
  `, [id, productionStatus]);

  res.json(createSuccessResponse({
    ...result.rows[0],
    imageUrls: result.rows[0].image_urls || [],
    tags: result.rows[0].tags || []
  }, 'Производственный статус обновлен'));
}));

/**
 * POST /api/orders/:id/confirm-completion
 * Подтверждение получения заказа заказчиком
 */
router.post('/:id/confirm-completion', customerOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id } = req.params;

  const result = await transaction(async (client) => {
    // Проверяем заказ
    const orderResult = await client.query(
      'SELECT customer_id, production_status, status FROM orders WHERE id = $1',
      [id]
    );

    if (orderResult.rows.length === 0) {
      throw new AppError('Заказ не найден', 404);
    }

    const order = orderResult.rows[0];

    if (order.customer_id !== req.user.id) {
      throw new AppError('Только заказчик может подтвердить получение', 403);
    }

    if (order.production_status !== 'awaiting_confirmation') {
      throw new AppError('Заказ не готов к подтверждению', 400);
    }

    // Подтверждаем завершение
    const updateResult = await client.query(`
      UPDATE orders 
      SET 
        status = 'completed',
        production_status = 'customer_confirmed',
        completed_at = CURRENT_TIMESTAMP,
        confirmed_at = CURRENT_TIMESTAMP,
        confirmed_by_customer = true,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `, [id]);

    return updateResult.rows[0];
  });

  res.json(createSuccessResponse({
    ...result,
    imageUrls: result.image_urls || [],
    tags: result.tags || []
  }, 'Заказ подтвержден заказчиком'));
}));

export default router;
