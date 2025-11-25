/**
 * Маршруты для управления настройками платформы
 * Файловая структура:
 * - GET  /api/settings - Получение настроек платформы
 * - PUT  /api/settings - Обновление настроек платформы (только админ)
 */

import express from 'express';
import { body, validationResult } from 'express-validator';
import { query } from '../config/database.js';
import { adminOnly } from '../middleware/auth.js';
import { AppError, catchAsync, createSuccessResponse } from '../middleware/errorHandler.js';

const router = express.Router();

/**
 * GET /api/settings
 * Получение настроек платформы
 */
router.get('/', catchAsync(async (req, res) => {
  const result = await query(
    'SELECT data FROM public_stats WHERE id = $1',
    ['platform_settings']
  );

  if (result.rows.length === 0) {
    // Возвращаем настройки по умолчанию
    const defaultSettings = {
      monthlySubscriptionPrice: 2000,
      quarterlySubscriptionPrice: 5500,
      maxFileSize: 10,
      allowedFileTypes: ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'],
      verificationRequired: true,
      autoApproveCustomers: true,
      platformCommission: 5,
      minOrderAmount: 500,
      maxOrderAmount: 1000000,
      supportEmail: 'support@shveimost.kg',
      supportPhone: '+996 700 123 456'
    };
    
    return res.json(createSuccessResponse(defaultSettings, 'Настройки платформы'));
  }

  const settings = typeof result.rows[0].data === 'string' 
    ? JSON.parse(result.rows[0].data) 
    : result.rows[0].data;

  res.json(createSuccessResponse(settings, 'Настройки платформы'));
}));

/**
 * PUT /api/settings
 * Обновление настроек платформы (только админ)
 */
router.put('/', adminOnly, [
  body('monthlySubscriptionPrice')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 })
    .withMessage('Месячная подписка должна быть положительным числом'),
  body('quarterlySubscriptionPrice')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 })
    .withMessage('Квартальная подписка должна быть положительным числом'),
  body('maxFileSize')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1, max: 100 })
    .withMessage('Максимальный размер файла должен быть от 1 до 100 МБ'),
  body('allowedFileTypes')
    .optional({ nullable: true })
    .isArray()
    .withMessage('Разрешенные типы файлов должны быть массивом'),
  body('verificationRequired')
    .optional({ nullable: true })
    .isBoolean()
    .withMessage('verificationRequired должен быть булевым значением'),
  body('autoApproveCustomers')
    .optional({ nullable: true })
    .isBoolean()
    .withMessage('autoApproveCustomers должен быть булевым значением'),
  body('platformCommission')
    .optional({ nullable: true, checkFalsy: true })
    .isFloat({ min: 0, max: 100 })
    .withMessage('Комиссия платформы должна быть от 0 до 100%'),
  body('minOrderAmount')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 })
    .withMessage('Минимальная сумма заказа должна быть положительным числом'),
  body('maxOrderAmount')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 })
    .withMessage('Максимальная сумма заказа должна быть положительным числом'),
  body('supportEmail')
    .optional({ nullable: true, checkFalsy: true })
    .isEmail()
    .withMessage('Некорректный email поддержки'),
  body('supportPhone')
    .optional({ nullable: true, checkFalsy: true })
    .matches(/^\+?[1-9]\d{1,14}$/)
    .withMessage('Некорректный номер телефона поддержки')
], catchAsync(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации данных',
      details: errors.array()
    });
  }

  // Удаляем пустые строки и undefined значения перед обработкой
  const settings = {};
  Object.keys(req.body).forEach(key => {
    const value = req.body[key];
    if (value !== '' && value !== null && value !== undefined) {
      settings[key] = value;
    }
  });

  // Получаем текущие настройки
  const currentResult = await query(
    'SELECT data FROM public_stats WHERE id = $1',
    ['platform_settings']
  );

  let updatedSettings;
  if (currentResult.rows.length === 0) {
    // Создаем новые настройки
    const defaultSettings = {
      monthlySubscriptionPrice: 2000,
      quarterlySubscriptionPrice: 5500,
      maxFileSize: 10,
      allowedFileTypes: ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'],
      verificationRequired: true,
      autoApproveCustomers: true,
      platformCommission: 5,
      minOrderAmount: 500,
      maxOrderAmount: 1000000,
      supportEmail: 'support@shveimost.kg',
      supportPhone: '+996 700 123 456'
    };
    updatedSettings = { ...defaultSettings, ...settings };
    
    await query(
      'INSERT INTO public_stats (id, data, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP)',
      ['platform_settings', JSON.stringify(updatedSettings)]
    );
  } else {
    // Обновляем существующие настройки
    const currentSettings = typeof currentResult.rows[0].data === 'string'
      ? JSON.parse(currentResult.rows[0].data)
      : currentResult.rows[0].data;
    
    updatedSettings = { ...currentSettings, ...settings };
    
    await query(
      'UPDATE public_stats SET data = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [JSON.stringify(updatedSettings), 'platform_settings']
    );
  }

  res.json(createSuccessResponse(updatedSettings, 'Настройки успешно обновлены'));
}));

export default router;

