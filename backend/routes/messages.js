/**
 * Маршруты для чат-системы и сообщений
 * Файловая структура:
 * - GET  /api/messages/:orderId - Получение сообщений чата
 * - POST /api/messages/:orderId - Отправка сообщения
 * - PUT  /api/messages/:id/read - Отметка сообщения как прочитанного
 * - PUT  /api/messages/:id - Редактирование сообщения
 * - DELETE /api/messages/:id - Удаление сообщения
 * - GET  /api/messages/unread/count - Количество непрочитанных сообщений
 */

import express from 'express';
import { body, param, query as expressQuery, validationResult } from 'express-validator';
import { query, transaction } from '../config/database.js';
import { adminOnly } from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';
import { io } from '../server.js';

const router = express.Router();

/**
 * GET /api/messages/chats
 * Получение списка чатов пользователя
 * ВАЖНО: Этот маршрут должен быть ПЕРЕД /:orderId, иначе /chats будет перехвачен как orderId
 */
router.get('/chats', catchAsync(async (req, res) => {
  const userId = req.user.id;
  const userRole = req.user.role;

  try {
    let chatsQuery;
    let params;

    if (userRole === 'admin') {
      // Админ видит все чаты (заказы и direct чаты)
      chatsQuery = `
        WITH latest_messages AS (
          SELECT DISTINCT ON (m.order_id)
            m.order_id,
            m.message as last_message,
            m.timestamp as last_message_at,
            m.sender_id as last_sender_id,
            m.sender_name as last_sender_name,
            m.sender_role as last_sender_role,
            m.message_type as last_message_type
          FROM messages m
          WHERE m.order_id LIKE 'direct_%' OR EXISTS (
            SELECT 1 FROM orders o WHERE o.id::text = m.order_id
          )
          ORDER BY m.order_id, m.timestamp DESC NULLS LAST
        )
        SELECT 
          lm.*,
          CASE 
            WHEN lm.order_id LIKE 'direct_admin_%' THEN 
              (SELECT u.name FROM users u WHERE u.id::text = REPLACE(lm.order_id, 'direct_admin_', ''))
            WHEN lm.order_id LIKE 'direct_%' THEN 
              (SELECT u.name FROM users u WHERE u.id::text = REPLACE(lm.order_id, 'direct_', ''))
            ELSE 
              (SELECT u.name FROM users u 
               JOIN orders o ON o.id::text = lm.order_id 
               WHERE u.id::text = CASE 
                 WHEN o.customer_id::text = $1::text THEN o.selected_manufacturer_id::text
                 ELSE o.customer_id::text
               END)
          END as chat_partner_name,
          CASE 
            WHEN lm.order_id LIKE 'direct_%' THEN true
            ELSE false
          END as is_direct,
          (
            SELECT COUNT(*)::int 
            FROM messages m2 
            WHERE m2.order_id = lm.order_id 
            AND m2.sender_id::text != $1::text 
            AND m2.is_read = false
          ) as unread_count
        FROM latest_messages lm
        ORDER BY lm.last_message_at DESC
      `;
      params = [userId];
    } else {
      // Обычные пользователи видят только свои чаты
      chatsQuery = `
        WITH latest_messages AS (
          SELECT DISTINCT ON (m.order_id)
            m.order_id,
            m.message as last_message,
            m.timestamp as last_message_at,
            m.sender_id as last_sender_id,
            m.sender_name as last_sender_name,
            m.sender_role as last_sender_role,
            m.message_type as last_message_type
          FROM messages m
          WHERE (
            m.order_id LIKE 'direct_admin_%' 
            OR m.order_id = 'direct_' || $1::text
            OR EXISTS (
              SELECT 1 FROM orders o 
              WHERE o.id::text = m.order_id 
              AND (
                o.customer_id::text = $1::text 
                OR o.selected_manufacturer_id::text = $1::text
                OR EXISTS (
                  SELECT 1 FROM order_responses r 
                  WHERE r.order_id::text = m.order_id 
                  AND r.manufacturer_id::text = $1::text
                )
              )
            )
          )
          AND m.message IS NOT NULL
          ORDER BY m.order_id, m.timestamp DESC NULLS LAST
        )
        SELECT 
          lm.*,
          CASE 
            WHEN lm.order_id LIKE 'direct_admin_%' THEN 'Администратор'
            WHEN lm.order_id LIKE 'direct_%' THEN 
              (SELECT u.name FROM users u WHERE u.id::text = REPLACE(lm.order_id, 'direct_', ''))
            ELSE 
              (SELECT u.name FROM users u 
               JOIN orders o ON o.id::text = lm.order_id 
               WHERE u.id::text = CASE 
                 WHEN o.customer_id::text = $1::text THEN o.selected_manufacturer_id::text
                 ELSE o.customer_id::text
               END)
          END as chat_partner_name,
          CASE 
            WHEN lm.order_id LIKE 'direct_%' THEN true
            ELSE false
          END as is_direct,
          (
            SELECT COUNT(*)::int 
            FROM messages m2 
            WHERE m2.order_id = lm.order_id 
            AND m2.sender_id::text != $1::text 
            AND m2.is_read = false
          ) as unread_count
        FROM latest_messages lm
        ORDER BY lm.last_message_at DESC
      `;
      params = [userId];
    }

    const result = await query(chatsQuery, params);

    let chats = result.rows
      .filter(row => row.last_message_at !== null) // Фильтруем пустые чаты
      .map(row => ({
        id: row.order_id,
        orderId: row.order_id,
        isDirect: row.is_direct || false,
        chatPartnerName: (row.chat_partner_name || 'Неизвестный').trim(),
        lastMessage: row.last_message || '',
        lastMessageAt: row.last_message_at || null,
        lastSenderId: row.last_sender_id || null,
        lastSenderName: row.last_sender_name || '',
        lastSenderRole: row.last_sender_role || '',
        lastMessageType: row.last_message_type || 'text',
        unreadCount: row.unread_count || 0
      }));

    // Для обычных пользователей: объединяем direct_admin_ и direct_ чаты
    if (userRole !== 'admin') {
      const chatMap = new Map();
      chats.forEach(chat => {
        // Нормализуем order_id для direct чатов с админом
        let normalizedId = chat.orderId;
        if (chat.orderId.startsWith('direct_admin_')) {
          normalizedId = `direct_admin_${userId}`;
        }
        
        // Если уже есть чат с таким нормализованным ID, выбираем тот, у которого есть сообщения
        if (chatMap.has(normalizedId)) {
          const existing = chatMap.get(normalizedId);
          // Предпочитаем чат с более поздним сообщением
          if (chat.lastMessageAt && (!existing.lastMessageAt || new Date(chat.lastMessageAt) > new Date(existing.lastMessageAt))) {
            chatMap.set(normalizedId, { ...chat, id: normalizedId, orderId: normalizedId });
          }
        } else {
          chatMap.set(normalizedId, { ...chat, id: normalizedId, orderId: normalizedId });
        }
      });
      chats = Array.from(chatMap.values());
    }

    // Сортируем по времени последнего сообщения (новые сверху)
    chats.sort((a, b) => {
      if (!a.lastMessageAt && !b.lastMessageAt) return 0;
      if (!a.lastMessageAt) return 1;
      if (!b.lastMessageAt) return -1;
      const timeA = new Date(a.lastMessageAt).getTime();
      const timeB = new Date(b.lastMessageAt).getTime();
      return timeB - timeA;
    });

    res.json(createSuccessResponse({
      chats,
      total: chats.length
    }, 'Список чатов'));
  } catch (error) {
    console.error('❌ Ошибка получения списка чатов:', error);
    console.error('❌ Детали ошибки:', {
      message: error.message,
      stack: error.stack,
      userId,
      userRole
    });
    throw new AppError(`Не удалось загрузить список чатов: ${error.message}`, 500);
  }
}));

/**
 * GET /api/messages/:orderId
 * Получение сообщений чата заказа
 */
router.get('/:orderId', [
  param('orderId')
    .notEmpty()
    .withMessage('ID заказа обязателен'),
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

  const { orderId } = req.params;
  const { limit = 50, offset = 0 } = req.query;
  const userId = req.user.id;
  const userRole = req.user.role;

  // Проверяем доступ к чату
  const hasAccess = await checkChatAccess(orderId, userId, userRole);
  if (!hasAccess) {
    throw new AppError('У вас нет доступа к этому чату', 403);
  }

  // Получаем сообщения
  const messagesResult = await query(`
    SELECT 
      m.*,
      u.name as sender_name
    FROM messages m
    LEFT JOIN users u ON m.sender_id = u.id
    WHERE m.order_id = $1
    ORDER BY m.timestamp DESC
    LIMIT $2 OFFSET $3
  `, [orderId, parseInt(limit), parseInt(offset)]);

  const messages = messagesResult.rows.map(message => ({
    id: message.id,
    orderId: message.order_id,
    senderId: message.sender_id,
    senderName: message.sender_name,
    senderRole: message.sender_role,
    message: message.message,
    messageType: message.message_type,
    fileUrl: message.file_url,
    fileName: message.file_name,
    fileSize: message.file_size,
    fileType: message.file_type,
    imageUrl: message.image_url,
    imageFileName: message.image_file_name,
    imageSize: message.image_size,
    isRead: message.is_read,
    isEdited: message.is_edited,
    isDeleted: message.is_deleted,
    replyTo: message.reply_to,
    timestamp: message.timestamp,
    editedAt: message.edited_at,
    deletedAt: message.deleted_at
  })).reverse(); // Возвращаем в хронологическом порядке

  // Отмечаем сообщения как прочитанные (сообщения от других пользователей)
  await markMessagesAsRead(orderId, userId);

  res.json(createSuccessResponse({
    messages,
    pagination: {
      limit: parseInt(limit),
      offset: parseInt(offset),
      hasMore: messages.length === parseInt(limit)
    }
  }, 'Сообщения чата'));
}));

/**
 * POST /api/messages/:orderId
 * Отправка сообщения в чат
 */
router.post('/:orderId', [
  param('orderId')
    .notEmpty()
    .withMessage('ID заказа обязателен'),
  body('message')
    .optional({ nullable: true, checkFalsy: true })
    .isLength({ max: 2000 })
    .withMessage('Сообщение не должно превышать 2000 символов'),
  body('messageType')
    .optional()
    .isIn(['text', 'image', 'file'])
    .withMessage('Тип сообщения должен быть text, image или file'),
  body('fileUrl')
    .optional({ nullable: true, checkFalsy: true })
    .isURL({ 
      require_protocol: true,
      require_tld: false, // Разрешаем localhost
      allow_protocol_relative_urls: false
    })
    .withMessage('Неверный URL файла'),
  body('imageUrl')
    .optional({ nullable: true, checkFalsy: true })
    .isURL({ 
      require_protocol: true,
      require_tld: false, // Разрешаем localhost
      allow_protocol_relative_urls: false
    })
    .withMessage('Неверный URL изображения'),
  body('imageFileName')
    .optional({ nullable: true, checkFalsy: true })
    .isLength({ max: 255 })
    .withMessage('Имя файла изображения не должно превышать 255 символов'),
  body('imageSize')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 })
    .withMessage('Размер изображения должен быть неотрицательным числом'),
  body('fileName')
    .optional({ nullable: true, checkFalsy: true })
    .isLength({ max: 255 })
    .withMessage('Имя файла не должно превышать 255 символов'),
  body('fileSize')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 })
    .withMessage('Размер файла должен быть неотрицательным числом'),
  body('replyTo')
    .optional({ nullable: true, checkFalsy: true })
    .isUUID()
    .withMessage('Неверный ID сообщения для ответа')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    console.error('❌ Ошибки валидации сообщения:', errors.array());
    console.error('📤 Полученные данные:', {
      orderId: req.params.orderId,
      message: req.body.message,
      messageType: req.body.messageType,
      imageUrl: req.body.imageUrl,
      imageFileName: req.body.imageFileName,
      imageSize: req.body.imageSize,
      fileUrl: req.body.fileUrl
    });
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { orderId } = req.params;
  const {
    message = '',
    messageType = 'text',
    fileUrl,
    fileName,
    fileSize,
    fileType,
    imageUrl,
    imageFileName,
    imageSize,
    replyTo
  } = req.body;

  // Преобразуем размеры в числа, если они есть
  const parsedImageSize = imageSize !== undefined && imageSize !== null ? parseInt(imageSize, 10) : null;
  const parsedFileSize = fileSize !== undefined && fileSize !== null ? parseInt(fileSize, 10) : null;

  const userId = req.user.id;
  const userRole = req.user.role;
  const userName = req.user.name;

  // Проверяем доступ к чату
  const hasAccess = await checkChatAccess(orderId, userId, userRole);
  if (!hasAccess) {
    throw new AppError('У вас нет доступа к этому чату', 403);
  }

  // Валидация в зависимости от типа сообщения
  if (messageType === 'text' && !message.trim()) {
    throw new AppError('Текстовое сообщение не может быть пустым', 400);
  }

  if ((messageType === 'file' || messageType === 'image') && !fileUrl && !imageUrl) {
    throw new AppError('URL файла обязателен для файловых сообщений', 400);
  }

  const result = await transaction(async (client) => {
    // Создаем сообщение
    const messageResult = await client.query(`
      INSERT INTO messages (
        order_id, sender_id, sender_name, sender_role, message,
        message_type, file_url, file_name, file_size, file_type,
        image_url, image_file_name, image_size, reply_to
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `, [
      orderId,
      userId,
      userName,
      userRole,
      message.trim(),
      messageType,
      fileUrl || null,
      fileName || null,
      parsedFileSize,
      fileType || null,
      imageUrl || null,
      imageFileName || null,
      parsedImageSize,
      replyTo || null
    ]);

    // Обновляем последнее сообщение заказа (если это не прямой чат с админом)
    if (!orderId.startsWith('direct_')) {
      const lastMessageText = messageType === 'text' 
        ? (message.length > 50 ? message.substring(0, 50) + '...' : message)
        : messageType === 'image' 
        ? '📷 Изображение'
        : `📎 ${fileName || 'Файл'}`;

      await client.query(`
        UPDATE orders 
        SET 
          last_message = $1,
          last_message_at = CURRENT_TIMESTAMP,
          unread_count = unread_count + 1
        WHERE id = $2
      `, [
        JSON.stringify({
          text: lastMessageText,
          senderId: userId,
          senderName: userName,
          timestamp: new Date().toISOString()
        }),
        orderId
      ]);
    }

    return messageResult.rows[0];
  });

  const newMessage = {
    id: result.id,
    orderId: result.order_id,
    senderId: result.sender_id,
    senderName: result.sender_name,
    senderRole: result.sender_role,
    message: result.message,
    messageType: result.message_type,
    fileUrl: result.file_url,
    fileName: result.file_name,
    fileSize: result.file_size,
    fileType: result.file_type,
    imageUrl: result.image_url,
    imageFileName: result.image_file_name,
    imageSize: result.image_size,
    isRead: result.is_read,
    isEdited: result.is_edited,
    replyTo: result.reply_to,
    timestamp: result.timestamp
  };

  // Отправляем сообщение через WebSocket
  io.to(`order-${orderId}`).emit('new-message', newMessage);

  res.status(201).json(createSuccessResponse(
    newMessage,
    'Сообщение отправлено'
  ));
}));

/**
 * PUT /api/messages/:id/read
 * Отметка сообщения как прочитанного
 */
router.put('/:id/read', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID сообщения')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const userId = req.user.id;

  const result = await query(`
    UPDATE messages 
    SET is_read = true
    WHERE id = $1 AND sender_id != $2 AND is_read = false
    RETURNING order_id
  `, [id, userId]);

  if (result.rows.length === 0) {
    throw new AppError('Сообщение не найдено или уже прочитано', 404);
  }

  res.json(createSuccessResponse(
    null,
    'Сообщение отмечено как прочитанное'
  ));
}));

/**
 * PUT /api/messages/:id
 * Редактирование текстового сообщения (только отправитель)
 */
router.put('/:id', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID сообщения'),
  body('message')
    .isLength({ min: 1, max: 2000 })
    .withMessage('Сообщение должно содержать от 1 до 2000 символов')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const { message } = req.body;
  const userId = req.user.id;

  // Проверяем что это текстовое сообщение отправителя
  const messageResult = await query(
    'SELECT sender_id, message_type, order_id FROM messages WHERE id = $1',
    [id]
  );

  if (messageResult.rows.length === 0) {
    throw new AppError('Сообщение не найдено', 404);
  }

  const existingMessage = messageResult.rows[0];

  if (existingMessage.sender_id !== userId && req.user.role !== 'admin') {
    throw new AppError('Можно редактировать только свои сообщения', 403);
  }

  if (existingMessage.message_type !== 'text') {
    throw new AppError('Можно редактировать только текстовые сообщения', 400);
  }

  const result = await query(`
    UPDATE messages 
    SET 
      message = $1,
      is_edited = true,
      edited_at = CURRENT_TIMESTAMP,
      edited_by = $2
    WHERE id = $3
    RETURNING *
  `, [message.trim(), userId, id]);

  const updatedMessage = {
    id: result.rows[0].id,
    orderId: result.rows[0].order_id,
    senderId: result.rows[0].sender_id,
    senderName: result.rows[0].sender_name,
    senderRole: result.rows[0].sender_role,
    message: result.rows[0].message,
    messageType: result.rows[0].message_type,
    isRead: result.rows[0].is_read,
    isEdited: result.rows[0].is_edited,
    timestamp: result.rows[0].timestamp,
    editedAt: result.rows[0].edited_at
  };

  // Уведомляем через WebSocket
  io.to(`order-${existingMessage.order_id}`).emit('message-edited', updatedMessage);

  res.json(createSuccessResponse(
    updatedMessage,
    'Сообщение отредактировано'
  ));
}));

/**
 * DELETE /api/messages/:id
 * Удаление сообщения (только отправитель или админ)
 */
router.delete('/:id', [
  param('id')
    .isUUID()
    .withMessage('Неверный ID сообщения')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации параметров',
      details: errors.array()
    });
  }

  const { id } = req.params;
  const userId = req.user.id;
  const userRole = req.user.role;

  // Проверяем права на удаление
  const messageResult = await query(
    'SELECT sender_id, order_id FROM messages WHERE id = $1',
    [id]
  );

  if (messageResult.rows.length === 0) {
    throw new AppError('Сообщение не найдено', 404);
  }

  const message = messageResult.rows[0];

  if (message.sender_id !== userId && userRole !== 'admin') {
    throw new AppError('Можно удалять только свои сообщения', 403);
  }

  const result = await query(`
    UPDATE messages 
    SET 
      message = 'Сообщение удалено',
      is_deleted = true,
      deleted_at = CURRENT_TIMESTAMP,
      deleted_by = $1
    WHERE id = $2
    RETURNING order_id
  `, [userId, id]);

  // Уведомляем через WebSocket
  io.to(`order-${message.order_id}`).emit('message-deleted', { messageId: id });

  res.json(createSuccessResponse(
    null,
    'Сообщение удалено'
  ));
}));

/**
 * GET /api/messages/unread/count
 * Получение количества непрочитанных сообщений для пользователя
 */
router.get('/unread/count', catchAsync(async (req, res) => {
  const userId = req.user.id;
  const userRole = req.user.role;

  let countQuery;
  let params;

  if (userRole === 'admin') {
    // Админ может видеть непрочитанные из всех чатов
    countQuery = `
      SELECT COUNT(*)::int as unread_count
      FROM messages m
      WHERE m.sender_id != $1 AND m.is_read = false
    `;
    params = [userId];
  } else {
    // Обычные пользователи видят непрочитанные только из доступных им чатов
    countQuery = `
      SELECT COUNT(*)::int as unread_count
      FROM messages m
      WHERE m.sender_id != $1 AND m.is_read = false
      AND (
        -- Сообщения из заказов где пользователь участвует
        (
          m.order_id NOT LIKE 'direct_%'
          AND EXISTS (
            SELECT 1 FROM orders o 
            WHERE o.id::text = m.order_id 
            AND (
              o.customer_id::text = $1::text 
              OR o.selected_manufacturer_id::text = $1::text
              OR EXISTS (
                SELECT 1 FROM order_responses r 
                WHERE r.order_id::text = m.order_id 
                AND r.manufacturer_id::text = $1::text
              )
            )
          )
        )
        OR
        -- Прямые сообщения с админом
        m.order_id = $2
      )
    `;
    params = [userId, `direct_admin_${userId}`];
  }

  const result = await query(countQuery, params);

  res.json(createSuccessResponse({
    unreadCount: result.rows[0].unread_count
  }, 'Количество непрочитанных сообщений'));
}));

/**
 * Вспомогательная функция для проверки доступа к чату
 * @param {string} orderId - ID заказа или прямого чата
 * @param {string} userId - ID пользователя
 * @param {string} userRole - Роль пользователя
 * @returns {boolean} Есть ли доступ к чату
 */
const checkChatAccess = async (orderId, userId, userRole) => {
  // Админ имеет доступ ко всем чатам
  if (userRole === 'admin') {
    return true;
  }

  // Тестеры имеют доступ ко всем чатам
  if (userRole.startsWith('tester_')) {
    return true;
  }

  // Прямой чат с админом
  if (orderId.startsWith('direct_admin_')) {
    const chatUserId = orderId.replace('direct_admin_', '');
    return chatUserId === userId;
  }

  // Обычный чат заказа - проверяем участие в заказе
  try {
    const orderResult = await query(
      'SELECT customer_id, selected_manufacturer_id, status FROM orders WHERE id = $1',
      [orderId]
    );

    if (orderResult.rows.length === 0) {
      return false;
    }

    const order = orderResult.rows[0];

    // Заказчик всегда имеет доступ к своему заказу
    if (order.customer_id === userId) {
      return true;
    }

    // Производители имеют доступ к открытым заказам, заказам где они выбраны, и заказам где они оставили отклик
    if (userRole === 'manufacturer' || userRole === 'tester_manufacturer') {
      // Проверяем, есть ли отклик от этого производителя
      const responseResult = await query(
        'SELECT id FROM order_responses WHERE order_id = $1 AND manufacturer_id = $2',
        [orderId, userId]
      );
      const hasResponse = responseResult.rows.length > 0;
      
      return order.status === 'open' || order.selected_manufacturer_id === userId || hasResponse;
    }

    return false;
  } catch (error) {
    console.error('Ошибка проверки доступа к чату:', error);
    return false;
  }
};

/**
 * Отметка сообщений как прочитанных
 * @param {string} orderId - ID заказа
 * @param {string} readerId - ID читающего пользователя
 */
const markMessagesAsRead = async (orderId, readerId) => {
  try {
    await query(`
      UPDATE messages 
      SET is_read = true
      WHERE order_id = $1 AND sender_id != $2 AND is_read = false
    `, [orderId, readerId]);

    // Сбрасываем счетчик непрочитанных для заказа (если это не прямой чат)
    if (!orderId.startsWith('direct_')) {
      await query(
        'UPDATE orders SET unread_count = 0 WHERE id = $1',
        [orderId]
      );
    }
  } catch (error) {
    console.error('Ошибка при отметке сообщений как прочитанные:', error);
  }
};

export default router;
