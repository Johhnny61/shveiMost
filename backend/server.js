/**
 * Основной сервер Express.js для API платформы ШвейМост
 * Файловая структура:
 * - /routes - маршруты API
 * - /middleware - промежуточные обработчики
 * - /controllers - контроллеры бизнес-логики
 * - /models - модели данных
 * - /config - конфигурация
 * - /utils - утилиты
 * - /uploads - загруженные файлы
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Импорт модулей приложения
import { initDatabase } from './config/database.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authMiddleware } from './middleware/auth.js';

// Маршруты API
import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import ordersRoutes from './routes/orders.js';
import messagesRoutes from './routes/messages.js';
import verificationsRoutes from './routes/verifications.js';
import paymentsRoutes from './routes/payments.js';
import uploadsRoutes from './routes/uploads.js';
import settingsRoutes from './routes/settings.js';

// Настройка переменных окружения
dotenv.config();

// Получение __dirname для ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Создание Express приложения
const app = express();

// Включаем trust proxy для работы за прокси (Railway, nginx и т.д.)
// Это необходимо для правильной работы rate limiting и получения реального IP
// Используем число 1 для Railway (один прокси-сервер), что безопаснее чем true
app.set('trust proxy', 1);

const server = createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Настройка порта
const PORT = process.env.PORT || 5000;

// Настройка middleware безопасности
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// CORS настройки
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true
}));

// Ограничение запросов (настраивается через .env)
// Убрана проверка по IP - используется глобальный счетчик для всех запросов
const RATE_LIMIT_ENABLED = process.env.RATE_LIMIT_ENABLED !== 'false'; // По умолчанию включено
const RATE_LIMIT_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10); // 15 минут по умолчанию
const RATE_LIMIT_MAX_REQUESTS = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '10000', 10); // 10000 запросов по умолчанию
const AUTH_RATE_LIMIT_MAX = parseInt(process.env.AUTH_RATE_LIMIT_MAX || '1000', 10); // 1000 попыток входа по умолчанию

// Глобальный счетчик без привязки к IP (keyGenerator возвращает одинаковый ключ для всех)
const limiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: RATE_LIMIT_MAX_REQUESTS,
  skip: () => !RATE_LIMIT_ENABLED, // Отключаем если RATE_LIMIT_ENABLED=false
  keyGenerator: () => 'global', // Все запросы используют один ключ (без привязки к IP)
  message: {
    error: 'Слишком много запросов, попробуйте позже.'
  }
});

if (RATE_LIMIT_ENABLED) {
  app.use(limiter);
}

// Специальное ограничение для аутентификации (настраивается через .env)
const authLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: AUTH_RATE_LIMIT_MAX,
  skip: () => !RATE_LIMIT_ENABLED, // Отключаем если RATE_LIMIT_ENABLED=false
  keyGenerator: () => 'auth-global', // Все запросы аутентификации используют один ключ
  message: {
    error: 'Слишком много попыток входа, попробуйте позже.'
  }
});

// Middleware для парсинга запросов
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Логирование запросов отключено (только ошибки в errorHandler)

// Статические файлы для загруженных изображений
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Базовый маршрут проверки здоровья API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'ShveiMost API',
    version: '1.0.0'
  });
});

// Маршруты API
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/users', authMiddleware, usersRoutes);
app.use('/api/orders', authMiddleware, ordersRoutes);
app.use('/api/messages', authMiddleware, messagesRoutes);
app.use('/api/verifications', authMiddleware, verificationsRoutes);
app.use('/api/payments', authMiddleware, paymentsRoutes);
app.use('/api/uploads', authMiddleware, uploadsRoutes);
app.use('/api/settings', authMiddleware, settingsRoutes);

// Обработка несуществующих маршрутов
app.all('*', (req, res) => {
  res.status(404).json({
    error: 'Маршрут не найден',
    path: req.path,
    method: req.method
  });
});

// Middleware для обработки ошибок (должен быть последним)
app.use(errorHandler);

// Настройка Socket.IO для реального времени (чат)
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Токен аутентификации отсутствует'));
    }
    
    // Здесь будет проверка JWT токена
    // const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // socket.userId = decoded.userId;
    
    next();
  } catch (error) {
    next(new Error('Неверный токен аутентификации'));
  }
});

io.on('connection', (socket) => {
  // Присоединение к комнате заказа для чата
  socket.on('join-order-chat', (orderId) => {
    socket.join(`order-${orderId}`);
  });
  
  // Покидание комнаты чата
  socket.on('leave-order-chat', (orderId) => {
    socket.leave(`order-${orderId}`);
  });
  
  // Отправка сообщения в чат
  socket.on('send-message', (data) => {
    socket.to(`order-${data.orderId}`).emit('new-message', data);
  });
  
  // Уведомление о новом заказе
  socket.on('new-order', (orderData) => {
    socket.broadcast.emit('order-created', orderData);
  });
  
  // Уведомление об обновлении статуса заказа
  socket.on('order-status-update', (data) => {
    socket.to(`order-${data.orderId}`).emit('status-updated', data);
  });
});

/**
 * Запуск сервера
 */
const startServer = async () => {
  try {
    // Инициализация базы данных
    console.log('🔌 Подключение к базе данных PostgreSQL...');
    await initDatabase();
    console.log('✅ База данных подключена успешно');
    
    // Запуск сервера
    server.listen(PORT, () => {
      console.log('🚀 Сервер запущен');
      console.log(`📡 API доступен по адресу: http://localhost:${PORT}/api`);
      console.log(`🌍 Окружение: ${process.env.NODE_ENV || 'development'}`);
      console.log(`💾 База данных: PostgreSQL`);
      console.log('📋 Доступные эндпоинты:');
      console.log('  GET  /api/health - Проверка состояния');
      console.log('  POST /api/auth/login - Вход пользователя');
      console.log('  POST /api/auth/register - Регистрация');
      console.log('  GET  /api/orders - Список заказов');
      console.log('  POST /api/orders - Создание заказа');
      console.log('  GET  /api/messages/:orderId - Сообщения чата');
    });
    
  } catch (error) {
    console.error('❌ Ошибка запуска сервера:', error);
    process.exit(1);
  }
};

// Обработка ошибок на уровне процесса
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception thrown:', error);
  process.exit(1);
});

// Запуск сервера
startServer();

export { io };
