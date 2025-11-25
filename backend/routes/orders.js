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
    .withMessage('Смещение должно быть неотрицательным'),
  expressQuery('myOrders')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('myOrders должен быть true или false')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { status = 'all', category, limit = 50, offset = 0, myOrders } = req.query;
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
    // Если запрашиваются только мои заказы (myOrders=true), показываем только заказы где производитель выбран исполнителем
    // И исключаем открытые заказы (показываем только те, что в работе или завершены)
    const isMyOrdersRequest = myOrders === 'true' || myOrders === true || myOrders === 'True';
    
    if (isMyOrdersRequest) {
      conditions.push(`o.selected_manufacturer_id = $${++paramCount}`);
      params.push(userId);
      // Исключаем открытые заказы - показываем только те, что в работе или завершены
      conditions.push(`o.status != 'open'`);
    } else {
      // Иначе производитель видит только открытые заказы (не в работе)
      // Заказы в работе (in_progress) показываются только в "моих заказах"
      conditions.push(`o.status = 'open'`);
    }
  }
  // Администратор видит все заказы (условие не добавляется)

  // Фильтрация по статусу
  // Если myOrders=true, не применяем фильтр по статусу из query, так как уже есть фильтр status != 'open'
  if (status !== 'all' && !(myOrders === 'true' || myOrders === true)) {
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

  const orders = result.rows.map(order => {
    // Фильтруем пустые и невалидные URL изображений
    const imageUrls = Array.isArray(order.image_urls) 
      ? order.image_urls.filter(url => {
          // Строгая проверка: только строки, не пустые, не объекты
          return url && typeof url === 'string' && typeof url !== 'object' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]';
        })
      : [];
    
    return {
    ...order,
      // Добавляем camelCase версии полей для совместимости с фронтендом
      productionStatus: order.production_status,
      productionStatusUpdatedAt: order.production_status_updated_at,
      customerId: order.customer_id,
      customerName: order.customer_name,
      selectedManufacturerId: order.selected_manufacturer_id,
      selectedManufacturerName: order.selected_manufacturer_name,
      imageUrls,
      images: imageUrls, // Для обратной совместимости
    tags: order.tags || [],
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    workStartedAt: order.work_started_at,
    completedAt: order.completed_at,
    confirmedAt: order.confirmed_at,
    lastMessage: order.last_message,
    lastMessageAt: order.last_message_at,
    unreadCount: order.unread_count || 0,
    responseCount: order.response_count || 0
    };
  });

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
    tags = [],
    imageUrls = [],
    customer_id,
    selected_manufacturer_id
  } = req.body;

  // Фильтруем пустые и невалидные URL изображений
  const validImageUrls = Array.isArray(imageUrls) 
    ? imageUrls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        if (!url) return false;
        if (typeof url === 'object' && url !== null) return false;
        if (typeof url !== 'string') return false;
        const trimmed = url.trim();
        return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]' && trimmed !== '[object Object]';
      })
    : [];

  // Определяем заказчика: если админ указал customer_id, используем его, иначе текущего пользователя
  let finalCustomerId = req.user.id;
  let finalCustomerName = req.user.name;

  if (req.user.role === 'admin' && customer_id) {
    // Админ может указать другого заказчика
    const customerCheck = await query('SELECT id, name, email, role FROM users WHERE id = $1', [customer_id]);
    if (customerCheck.rows.length === 0) {
      throw new AppError('Заказчик не найден', 404);
    }
    if (!['customer', 'tester_customer', 'admin'].includes(customerCheck.rows[0].role)) {
      throw new AppError('Пользователь не является заказчиком', 400);
    }
    finalCustomerId = customer_id;
    finalCustomerName = customerCheck.rows[0].name || customerCheck.rows[0].email;
  }

  // Определяем производителя, если указан
  let finalManufacturerId = null;
  let finalManufacturerName = null;
  let finalStatus = 'open';

  if (selected_manufacturer_id && req.user.role === 'admin') {
    const manufacturerCheck = await query('SELECT id, name, email, role FROM users WHERE id = $1', [selected_manufacturer_id]);
    if (manufacturerCheck.rows.length === 0) {
      throw new AppError('Производитель не найден', 404);
    }
    if (!['manufacturer', 'tester_manufacturer', 'admin'].includes(manufacturerCheck.rows[0].role)) {
      throw new AppError('Пользователь не является производителем', 400);
    }
    finalManufacturerId = selected_manufacturer_id;
    finalManufacturerName = manufacturerCheck.rows[0].name || manufacturerCheck.rows[0].email;
    finalStatus = 'in_progress'; // Если назначен производитель, статус меняется на in_progress
  }

  const result = await query(`
    INSERT INTO orders (
      customer_id, customer_name, title, category, quantity, 
      description, budget, deadline, fabric, 
      tags, image_urls, status, selected_manufacturer_id, selected_manufacturer_name, work_started_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    RETURNING *
  `, [
    finalCustomerId,
    finalCustomerName,
    title,
    category,
    parseInt(quantity),
    description,
    budget ? parseInt(budget) : null,
    deadline || null,
    fabric || null,
    tags,
    validImageUrls,
    finalStatus,
    finalManufacturerId,
    finalManufacturerName,
    finalManufacturerId ? new Date() : null
  ]);

  const order = result.rows[0];

  // Фильтруем пустые и невалидные URL изображений
  const orderImageUrls = Array.isArray(order.image_urls) 
    ? order.image_urls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        if (!url) return false;
        if (typeof url !== 'string') return false;
        if (typeof url === 'object' && url !== null) return false;
        const trimmed = url.trim();
        return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]';
      })
    : [];
  res.status(201).json(createSuccessResponse({
    ...order,
    imageUrls: orderImageUrls,
    images: orderImageUrls, // Для обратной совместимости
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

  // Фильтруем пустые и невалидные URL изображений
  const imageUrls = Array.isArray(order.image_urls) 
    ? order.image_urls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        return url && typeof url === 'string' && typeof url !== 'object' && url.trim().length > 0 && url.trim() !== '{}' && url.trim() !== '[]';
      })
    : [];
  res.json(createSuccessResponse({
    ...order,
    // Добавляем camelCase версии полей для совместимости с фронтендом
    customerId: order.customer_id,
    customerName: order.customer_name,
    customerEmail: order.customer_email,
    customerPhone: order.customer_phone,
    selectedManufacturerId: order.selected_manufacturer_id,
    selectedManufacturerName: order.selected_manufacturer_name,
    selectedManufacturerEmail: order.selected_manufacturer_email,
    selectedManufacturerPhone: order.selected_manufacturer_phone,
    productionStatus: order.production_status,
    productionStatusUpdatedAt: order.production_status_updated_at,
    responseCount: responsesResult.rows.length,
    response_count: responsesResult.rows.length,
    imageUrls,
    images: imageUrls, // Для обратной совместимости
    tags: order.tags || [],
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    workStartedAt: order.work_started_at,
    completedAt: order.completed_at,
    confirmedAt: order.confirmed_at,
    responses: responsesResult.rows.map(response => ({
      ...response,
      manufacturerId: response.manufacturer_id,
      manufacturerName: response.manufacturer_name,
      manufacturerVerified: response.manufacturer_verified,
      proposedPrice: response.proposed_price,
      proposedDeadline: response.proposed_deadline,
      submittedAt: response.submitted_at
    }))
  }, 'Детали заказа'));
}));

/**
 * PUT /api/orders/:id/select-manufacturer
 * Выбор производителя для выполнения заказа (только заказчики)
 * ВАЖНО: Этот роут должен быть ПЕРЕД PUT /:id, иначе он не будет работать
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
    // При принятии заказа в работу устанавливаем начальный производственный статус
    // Обновляем budget заказа на предложенную цену из отклика
    const updateResult = await client.query(`
      UPDATE orders 
      SET 
        selected_manufacturer_id = $1,
        selected_manufacturer_name = $2,
        selected_response = $3,
        budget = $4,
        status = 'in_progress',
        production_status = 'awaiting_payment',
        production_status_updated_at = CURRENT_TIMESTAMP,
        work_started_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $5
      RETURNING *
    `, [
      selectedResponse.manufacturer_id,
      selectedResponse.manufacturer_name,
      JSON.stringify(selectedResponse),
      selectedResponse.proposed_price,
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

  // Фильтруем пустые и невалидные URL изображений
  const orderImageUrls = Array.isArray(result.image_urls) 
    ? result.image_urls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        if (!url) return false;
        if (typeof url !== 'string') return false;
        if (typeof url === 'object' && url !== null) return false;
        const trimmed = url.trim();
        return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]';
      })
    : [];
  res.json(createSuccessResponse({
    ...result,
    // Добавляем camelCase версии полей для совместимости с фронтендом
    productionStatus: result.production_status,
    productionStatusUpdatedAt: result.production_status_updated_at,
    customerId: result.customer_id,
    selectedManufacturerId: result.selected_manufacturer_id,
    imageUrls: orderImageUrls,
    images: orderImageUrls, // Для обратной совместимости
    tags: result.tags || [],
    createdAt: result.created_at,
    updatedAt: result.updated_at,
    workStartedAt: result.work_started_at,
    completedAt: result.completed_at,
    confirmedAt: result.confirmed_at
  }, 'Производитель успешно выбран'));
}));

/**
 * PUT /api/orders/:id/status
 * Обновление статуса заказа
 * ВАЖНО: Этот роут должен быть ПЕРЕД PUT /:id, иначе он не будет работать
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

  // Фильтруем пустые и невалидные URL изображений
  const imageUrls = Array.isArray(result.rows[0].image_urls) 
    ? result.rows[0].image_urls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        if (!url) return false;
        if (typeof url !== 'string') return false;
        if (typeof url === 'object' && url !== null) return false;
        const trimmed = url.trim();
        return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]';
      })
    : [];
  res.json(createSuccessResponse({
    ...result.rows[0],
    imageUrls,
    images: imageUrls, // Для обратной совместимости
    tags: result.rows[0].tags || []
  }, 'Статус заказа обновлен'));
}));

/**
 * PUT /api/orders/:id/production-status
 * Обновление производственного статуса (только производители)
 * ВАЖНО: Этот роут должен быть ПЕРЕД PUT /:id, иначе он не будет работать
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
  const { productionStatus } = req.body;

  // Проверяем права доступа
  const orderResult = await query(
    'SELECT selected_manufacturer_id FROM orders WHERE id = $1',
    [id]
  );

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  const order = orderResult.rows[0];

  if (order.selected_manufacturer_id !== req.user.id) {
    throw new AppError('У вас нет прав для обновления производственного статуса этого заказа', 403);
  }

  const result = await query(`
    UPDATE orders 
    SET production_status = $1, production_status_updated_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
    WHERE id = $2
    RETURNING *
  `, [productionStatus, id]);

  // Фильтруем пустые и невалидные URL изображений
  const imageUrls = Array.isArray(result.rows[0].image_urls) 
    ? result.rows[0].image_urls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        if (!url) return false;
        if (typeof url !== 'string') return false;
        if (typeof url === 'object' && url !== null) return false;
        const trimmed = url.trim();
        return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]';
      })
    : [];
  res.json(createSuccessResponse({
    ...result.rows[0],
    // Добавляем camelCase версии полей для совместимости с фронтендом
    productionStatus: result.rows[0].production_status,
    productionStatusUpdatedAt: result.rows[0].production_status_updated_at,
    customerId: result.rows[0].customer_id,
    selectedManufacturerId: result.rows[0].selected_manufacturer_id,
    imageUrls,
    images: imageUrls, // Для обратной совместимости
    tags: result.rows[0].tags || [],
    createdAt: result.rows[0].created_at,
    updatedAt: result.rows[0].updated_at,
    workStartedAt: result.rows[0].work_started_at,
    completedAt: result.rows[0].completed_at,
    confirmedAt: result.rows[0].confirmed_at
  }, 'Производственный статус обновлен'));
}));

/**
 * PUT /api/orders/:id
 * Обновление заказа (админ или заказчик своего заказа)
 */
router.put('/:id', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  body('title')
    .optional()
    .isLength({ min: 5, max: 255 })
    .withMessage('Заголовок должен содержать от 5 до 255 символов'),
  body('category')
    .optional()
    .isLength({ min: 2, max: 100 })
    .withMessage('Категория должна содержать от 2 до 100 символов'),
  body('quantity')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Количество должно быть положительным числом'),
  body('description')
    .optional()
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
  body('status')
    .optional()
    .isIn(['open', 'in_progress', 'completed', 'cancelled'])
    .withMessage('Неверный статус заказа'),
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

  const { id } = req.params;
  const userId = req.user.id;
  const userRole = req.user.role;
  const {
    title,
    category,
    quantity,
    description,
    budget,
    deadline,
    fabric,
    tags,
    imageUrls,
    status,
    customer_id,
    selected_manufacturer_id
  } = req.body;

  // Проверяем существование заказа
  const orderResult = await query(
    'SELECT * FROM orders WHERE id = $1',
    [id]
  );

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  const order = orderResult.rows[0];

  // Проверяем права доступа
  const isAdmin = userRole === 'admin';
  const isOrderOwner = order.customer_id === userId;

  if (!isAdmin && !isOrderOwner) {
    throw new AppError('У вас нет прав для редактирования этого заказа', 403);
  }

  // Заказчики могут редактировать только открытые заказы
  if (!isAdmin && isOrderOwner && order.status !== 'open') {
    throw new AppError('Можно редактировать только открытые заказы', 400);
  }

  // Только админ может изменять customer_id и selected_manufacturer_id
  if (!isAdmin && (customer_id !== undefined || selected_manufacturer_id !== undefined)) {
    throw new AppError('Только администратор может изменять заказчика и производителя', 403);
  }

  // Только админ может изменять статус напрямую (заказчики используют PUT /:id/status)
  if (!isAdmin && status !== undefined && status !== order.status) {
    throw new AppError('Используйте отдельный эндпоинт для изменения статуса', 400);
  }

  // Формируем объект обновления
  const updateFields = [];
  const updateValues = [];
  let paramCount = 0;

  if (title !== undefined) {
    updateFields.push(`title = $${++paramCount}`);
    updateValues.push(title);
  }
  if (category !== undefined) {
    updateFields.push(`category = $${++paramCount}`);
    updateValues.push(category);
  }
  if (quantity !== undefined) {
    updateFields.push(`quantity = $${++paramCount}`);
    updateValues.push(parseInt(quantity));
  }
  if (description !== undefined) {
    updateFields.push(`description = $${++paramCount}`);
    updateValues.push(description);
  }
  if (budget !== undefined) {
    updateFields.push(`budget = $${++paramCount}`);
    updateValues.push(budget ? parseInt(budget) : null);
  }
  if (deadline !== undefined) {
    updateFields.push(`deadline = $${++paramCount}`);
    updateValues.push(deadline || null);
  }
  if (fabric !== undefined) {
    updateFields.push(`fabric = $${++paramCount}`);
    updateValues.push(fabric || null);
  }
  if (tags !== undefined) {
    updateFields.push(`tags = $${++paramCount}`);
    updateValues.push(tags);
  }
  if (imageUrls !== undefined) {
    // Фильтруем пустые и невалидные URL изображений
    const validImageUrls = Array.isArray(imageUrls) 
      ? imageUrls.filter(url => {
          // Строгая проверка: только строки, не пустые, не объекты
          if (!url) return false;
          if (typeof url === 'object' && url !== null) return false;
          if (typeof url !== 'string') return false;
          const trimmed = url.trim();
          return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]' && trimmed !== '[object Object]';
        })
      : [];
    
    updateFields.push(`image_urls = $${++paramCount}`);
    updateValues.push(validImageUrls);
  }
  // Отслеживаем, был ли уже добавлен status, чтобы избежать двойного добавления
  let statusAdded = false;
  
  if (status !== undefined) {
    updateFields.push(`status = $${++paramCount}`);
    updateValues.push(status);
    statusAdded = true;
  }
  
  // Обновляем customer_id и customer_name только если customer_id действительно изменился
  if (customer_id !== undefined && customer_id !== null) {
    // Проверяем, что customer_id это строка (не объект)
    const customerIdStr = typeof customer_id === 'string' ? customer_id.trim() : String(customer_id).trim();
    
    // Нормализуем текущий customer_id для сравнения
    const currentCustomerId = order.customer_id ? String(order.customer_id).trim() : null;
    
    // Если customer_id не пустой и действительно изменился
    if (customerIdStr !== '' && currentCustomerId !== customerIdStr) {
      // Проверяем существование пользователя-заказчика
      const customerCheck = await query('SELECT id, role, name, email FROM users WHERE id = $1', [customerIdStr]);
      if (customerCheck.rows.length === 0) {
        throw new AppError('Заказчик не найден', 404);
      }
      if (!['customer', 'tester_customer', 'admin'].includes(customerCheck.rows[0].role)) {
        throw new AppError('Пользователь не является заказчиком', 400);
      }
      
      // Получаем имя заказчика ПЕРЕД добавлением в updateFields
      const customerName = customerCheck.rows[0].name || customerCheck.rows[0].email;
      if (!customerName || customerName.trim() === '') {
        throw new AppError('Не удалось получить имя заказчика', 400);
      }
      
      // Добавляем customer_id и customer_name вместе
      updateFields.push(`customer_id = $${++paramCount}`);
      updateValues.push(customerIdStr);
      updateFields.push(`customer_name = $${++paramCount}`);
      updateValues.push(customerName.trim());
    }
    // Если customer_id не изменился или пустой, не обновляем его
  }
  
  if (selected_manufacturer_id !== undefined) {
    if (selected_manufacturer_id === null || selected_manufacturer_id === '') {
      // Снимаем назначение производителя
      updateFields.push(`selected_manufacturer_id = NULL`);
      updateFields.push(`selected_manufacturer_name = NULL`);
      updateFields.push(`selected_response = NULL`);
    } else {
      // Проверяем существование пользователя-производителя
      const manufacturerCheck = await query('SELECT id, role, name, email FROM users WHERE id = $1', [selected_manufacturer_id]);
      if (manufacturerCheck.rows.length === 0) {
        throw new AppError('Производитель не найден', 404);
      }
      if (!['manufacturer', 'tester_manufacturer', 'admin'].includes(manufacturerCheck.rows[0].role)) {
        throw new AppError('Пользователь не является производителем', 400);
      }
      updateFields.push(`selected_manufacturer_id = $${++paramCount}`);
      updateValues.push(selected_manufacturer_id);
      // Обновляем имя производителя
      const manufacturerName = manufacturerCheck.rows[0].name || manufacturerCheck.rows[0].email;
      updateFields.push(`selected_manufacturer_name = $${++paramCount}`);
      updateValues.push(manufacturerName);
      // Если заказ был открыт и status еще не был добавлен, меняем статус на in_progress
      // и устанавливаем начальный производственный статус
      if (order.status === 'open' && !statusAdded) {
        updateFields.push(`status = 'in_progress'`);
        updateFields.push(`production_status = 'awaiting_payment'`);
        updateFields.push(`production_status_updated_at = CURRENT_TIMESTAMP`);
        updateFields.push(`work_started_at = CURRENT_TIMESTAMP`);
        statusAdded = true;
      }
    }
  }

  if (updateFields.length === 0) {
    throw new AppError('Нет полей для обновления', 400);
  }

  updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
  updateValues.push(id);

  const result = await query(`
    UPDATE orders 
    SET ${updateFields.join(', ')}
    WHERE id = $${++paramCount}
    RETURNING *
  `, updateValues);

  // Фильтруем пустые и невалидные URL изображений
  const orderImageUrls = Array.isArray(result.rows[0].image_urls) 
    ? result.rows[0].image_urls.filter(url => url && typeof url === 'string' && url.trim().length > 0)
    : [];
  res.json(createSuccessResponse({
    ...result.rows[0],
    imageUrls: orderImageUrls,
    images: orderImageUrls, // Для обратной совместимости
    tags: result.rows[0].tags || [],
    createdAt: result.rows[0].created_at,
    updatedAt: result.rows[0].updated_at
  }, 'Заказ успешно обновлен'));
}));

/**
 * DELETE /api/orders/:id
 * Удаление заказа (только админ)
 */
router.delete('/:id', adminOnly, [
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

  // Проверяем существование заказа
  const orderResult = await query(
    'SELECT id FROM orders WHERE id = $1',
    [id]
  );

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  // Удаляем связанные отклики
  await query('DELETE FROM order_responses WHERE order_id = $1', [id]);

  // Удаляем заказ
  await query('DELETE FROM orders WHERE id = $1', [id]);

  res.json(createSuccessResponse(null, 'Заказ успешно удален'));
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
 * PUT /api/orders/:id/responses/:responseId
 * Обновление отклика производителем (только свой отклик)
 */
router.put('/:id/responses/:responseId', verifiedManufacturerOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  param('responseId')
    .isUUID()
    .withMessage('Неверный ID отклика'),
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

  const { id, responseId } = req.params;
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
    throw new AppError('На этот заказ нельзя редактировать отклики', 400);
  }

  // Проверяем существующий отклик и что он принадлежит текущему производителю
  const existingResponse = await query(
    'SELECT id, status FROM order_responses WHERE id = $1 AND order_id = $2 AND manufacturer_id = $3',
    [responseId, id, req.user.id]
  );

  if (existingResponse.rows.length === 0) {
    throw new AppError('Отклик не найден или у вас нет прав для его редактирования', 404);
  }

  const response = existingResponse.rows[0];

  // Нельзя редактировать принятый или отклоненный отклик
  if (response.status === 'accepted' || response.status === 'rejected') {
    throw new AppError('Нельзя редактировать отклик с таким статусом', 400);
  }

  // Обновляем отклик
  const result = await query(`
    UPDATE order_responses 
    SET 
      proposed_price = $1,
      proposed_deadline = $2,
      message = $3,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $4 AND order_id = $5 AND manufacturer_id = $6
    RETURNING *
  `, [
    parseInt(proposedPrice),
    proposedDeadline,
    message,
    responseId,
    id,
    req.user.id
  ]);

  res.json(createSuccessResponse({
    ...result.rows[0],
    submittedAt: result.rows[0].submitted_at
  }, 'Отклик успешно обновлен'));
}));

/**
 * POST /api/orders/:id/responses/:responseId/accept
 * Принятие отклика заказчиком
 */
router.post('/:id/responses/:responseId/accept', customerOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  param('responseId')
    .isUUID()
    .withMessage('Неверный ID отклика')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id, responseId } = req.params;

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
      throw new AppError('Только заказчик может принять отклик', 403);
    }

    if (order.status !== 'open') {
      throw new AppError('Нельзя принять отклик для этого заказа', 400);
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
    // При принятии заказа в работу устанавливаем начальный производственный статус
    // Обновляем budget заказа на предложенную цену из отклика
    const updateResult = await client.query(`
      UPDATE orders 
      SET 
        selected_manufacturer_id = $1,
        selected_manufacturer_name = $2,
        selected_response = $3,
        budget = $4,
        status = 'in_progress',
        production_status = 'awaiting_payment',
        production_status_updated_at = CURRENT_TIMESTAMP,
        work_started_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $5
      RETURNING *
    `, [
      selectedResponse.manufacturer_id,
      selectedResponse.manufacturer_name,
      JSON.stringify(selectedResponse),
      selectedResponse.proposed_price,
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

  // Добавляем camelCase версии полей для совместимости с фронтендом
  const imageUrls = Array.isArray(result.image_urls) 
    ? result.image_urls.filter(url => {
        if (!url) return false;
        if (typeof url !== 'string') return false;
        if (typeof url === 'object' && url !== null) return false;
        const trimmed = url.trim();
        return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]';
      })
    : [];
  res.json(createSuccessResponse({
    ...result,
    productionStatus: result.production_status,
    productionStatusUpdatedAt: result.production_status_updated_at,
    customerId: result.customer_id,
    selectedManufacturerId: result.selected_manufacturer_id,
    imageUrls,
    images: imageUrls,
    tags: result.tags || [],
    createdAt: result.created_at,
    updatedAt: result.updated_at,
    workStartedAt: result.work_started_at,
    completedAt: result.completed_at,
    confirmedAt: result.confirmed_at
  }, 'Отклик успешно принят'));
}));

/**
 * POST /api/orders/:id/responses/:responseId/reject
 * Отклонение отклика заказчиком
 */
router.post('/:id/responses/:responseId/reject', customerOnly, [
  param('id')
    .isUUID()
    .withMessage('Неверный ID заказа'),
  param('responseId')
    .isUUID()
    .withMessage('Неверный ID отклика'),
  body('reason')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Причина отклонения не должна превышать 500 символов')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id, responseId } = req.params;
  const { reason = '' } = req.body;

  // Проверяем заказ
  const orderResult = await query(
    'SELECT customer_id, status FROM orders WHERE id = $1',
    [id]
  );

  if (orderResult.rows.length === 0) {
    throw new AppError('Заказ не найден', 404);
  }

  const order = orderResult.rows[0];

  if (order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Только заказчик может отклонить отклик', 403);
  }

  if (order.status !== 'open') {
    throw new AppError('Нельзя отклонить отклик для этого заказа', 400);
  }

  // Проверяем отклик
  const responseResult = await query(
    'SELECT id, status FROM order_responses WHERE id = $1 AND order_id = $2',
    [responseId, id]
  );

  if (responseResult.rows.length === 0) {
    throw new AppError('Отклик не найден', 404);
  }

  const response = responseResult.rows[0];

  if (response.status === 'accepted') {
    throw new AppError('Нельзя отклонить уже принятый отклик', 400);
  }

  // Обновляем статус отклика на отклоненный
  const result = await query(
    'UPDATE order_responses SET status = $1, rejection_reason = $2 WHERE id = $3 RETURNING *',
    ['rejected', reason || null, responseId]
  );

  res.json(createSuccessResponse(result.rows[0], 'Отклик успешно отклонен'));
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
    console.error('❌ Ошибка валидации при подтверждении заказа:', errors.array());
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
      console.error('❌ Заказ не найден:', id);
      throw new AppError('Заказ не найден', 404);
    }

    const order = orderResult.rows[0];


    if (order.customer_id !== req.user.id) {
      console.error('❌ Несоответствие заказчика:', {
        orderCustomerId: order.customer_id,
        requestUserId: req.user.id
      });
      throw new AppError('Только заказчик может подтвердить получение', 403);
    }

    // Разрешаем подтверждение для статусов "shipped" и "awaiting_confirmation"
    if (order.production_status !== 'shipped' && order.production_status !== 'awaiting_confirmation') {
      console.error('❌ Неверный статус для подтверждения:', {
        currentStatus: order.production_status,
        allowedStatuses: ['shipped', 'awaiting_confirmation']
      });
      throw new AppError(`Заказ не готов к подтверждению. Текущий статус: ${order.production_status}`, 400);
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

  // Фильтруем пустые и невалидные URL изображений
  const orderImageUrls = Array.isArray(result.image_urls) 
    ? result.image_urls.filter(url => {
        // Строгая проверка: только строки, не пустые, не объекты
        if (!url) return false;
        if (typeof url !== 'string') return false;
        if (typeof url === 'object' && url !== null) return false;
        const trimmed = url.trim();
        return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]';
      })
    : [];
  res.json(createSuccessResponse({
    ...result,
    imageUrls: orderImageUrls,
    images: orderImageUrls, // Для обратной совместимости
    tags: result.tags || []
  }, 'Заказ подтвержден заказчиком'));
}));

export default router;
