/**
 * Конфигурация и подключение к базе данных PostgreSQL
 * Файловая структура:
 * - Подключение к PostgreSQL через pg
 * - Создание таблиц при первом запуске
 * - Миграции схемы базы данных
 * - Утилиты для работы с БД
 */

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

// Настройка подключения к PostgreSQL
// Railway использует DATABASE_URL, но также поддерживаем DATABASE_PUBLIC_URL для обратной совместимости
// Приоритет: явно указанный DATABASE_URL > локальная база по умолчанию
let connectionString = null;

// Если явно указан DATABASE_URL или DATABASE_PUBLIC_URL - используем его (даже если это Railway)
const explicitUrl = process.env.DATABASE_URL || process.env.DATABASE_PUBLIC_URL;
if (explicitUrl) {
  connectionString = explicitUrl;
  console.log('✅ Используется база данных из DATABASE_URL');
} else if (process.env.NODE_ENV !== 'production') {
  // Только если DATABASE_URL не указан и мы локально - используем локальную базу по умолчанию
  connectionString = `postgresql://${process.env.DB_USER || 'postgres'}:${process.env.DB_PASSWORD || 'postgres'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'shveimost'}`;
  console.log('⚠️  DATABASE_URL не указан. Используется локальная база данных по умолчанию.');
} else {
  // В production без DATABASE_URL - ошибка
  connectionString = null;
}

// Проверка наличия строки подключения
if (!connectionString) {
  console.error('❌ Ошибка: DATABASE_URL или DATABASE_PUBLIC_URL не установлены в переменных окружения!');
  console.error('💡 Для Railway: убедитесь, что база данных PostgreSQL добавлена в проект и переменная DATABASE_URL установлена автоматически');
  console.error('💡 Для локальной разработки:');
  console.error('   1. Установите PostgreSQL локально');
  console.error('   2. Создайте базу данных: createdb shveimost');
  console.error('   3. Добавьте в .env файл:');
  console.error('      DATABASE_URL=postgresql://postgres:postgres@localhost:5432/shveimost');
  console.error('      ИЛИ используйте переменные: DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, DB_NAME');
  throw new Error('Database connection string is not configured');
}

// Определяем, нужен ли SSL (для production обычно нужен, для localhost - нет)
const isProduction = process.env.NODE_ENV === 'production';
const isLocalhost = connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
const needsSSL = isProduction && !isLocalhost;

const pool = new Pool({
  connectionString: connectionString,
  ssl: needsSSL ? { rejectUnauthorized: false } : false,
  max: 20, // максимум 20 соединений в пуле
  idleTimeoutMillis: 30000, // закрывать неактивные соединения через 30 секунд
  connectionTimeoutMillis: 10000, // таймаут подключения 10 секунд (увеличено для локальной разработки)
});

/**
 * SQL схема базы данных для платформы ШвейМост
 * Структура данных для PostgreSQL
 */
const createTablesSQL = `
-- Включаем расширение для UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Таблица пользователей (аналог коллекции users)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    firebase_uid VARCHAR(255) UNIQUE, -- legacy field
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    role VARCHAR(50) NOT NULL CHECK (role IN ('admin', 'manufacturer', 'customer', 'tester_manufacturer', 'tester_customer')),
    company VARCHAR(255),
    verified BOOLEAN DEFAULT FALSE,
    verified_at TIMESTAMP,
    verified_by UUID REFERENCES users(id),
    has_active_subscription BOOLEAN DEFAULT FALSE,
    subscription_end_date TIMESTAMP,
    verification_status VARCHAR(50) DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
    last_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID REFERENCES users(id),
    customer_data JSONB -- Дополнительные данные для заказчиков (monthlyRevenue, sellingCategories, marketplaceLink)
);

-- Таблица заказов (аналог коллекции orders)
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    customer_name VARCHAR(255) NOT NULL,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    fabric VARCHAR(255),
    description TEXT NOT NULL,
    budget INTEGER, -- в сомах
    deadline VARCHAR(255),
    image_urls TEXT[], -- массив URL изображений
    region VARCHAR(100),
    priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
    tags TEXT[],
    
    -- Статусы и управление
    status VARCHAR(50) DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
    production_status VARCHAR(50), -- детальный статус производства
    
    -- Выбранный исполнитель
    selected_manufacturer_id UUID REFERENCES users(id),
    selected_manufacturer_name VARCHAR(255),
    selected_response JSONB, -- выбранный отклик в формате JSON
    
    -- Временные метки
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    work_started_at TIMESTAMP,
    completed_at TIMESTAMP,
    cancelled_at TIMESTAMP,
    confirmed_at TIMESTAMP,
    confirmed_by_customer BOOLEAN DEFAULT FALSE,
    production_status_updated_at TIMESTAMP,
    last_updated_by UUID REFERENCES users(id),
    
    -- Чат и уведомления
    last_message JSONB, -- последнее сообщение в чате
    last_message_at TIMESTAMP,
    unread_count INTEGER DEFAULT 0
);

-- Таблица откликов на заказы (отдельная таблица для нормализации)
CREATE TABLE IF NOT EXISTS order_responses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    manufacturer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    manufacturer_name VARCHAR(255) NOT NULL,
    company VARCHAR(255),
    proposed_price INTEGER NOT NULL, -- в сомах
    proposed_deadline VARCHAR(255) NOT NULL,
    message TEXT,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(order_id, manufacturer_id) -- один отклик от производителя на заказ
);

-- Таблица сообщений чата (аналог коллекции messages)
CREATE TABLE IF NOT EXISTS messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id VARCHAR(255) NOT NULL, -- может быть UUID заказа или 'direct_admin_userId'
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_name VARCHAR(255) NOT NULL,
    sender_role VARCHAR(50) NOT NULL,
    message TEXT,
    message_type VARCHAR(20) DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'file')),
    
    -- Данные файлов
    file_url TEXT,
    file_name VARCHAR(255),
    file_size INTEGER,
    file_type VARCHAR(100),
    image_url TEXT,
    image_file_name VARCHAR(255),
    image_size INTEGER,
    
    -- Статусы сообщения
    is_read BOOLEAN DEFAULT FALSE,
    is_edited BOOLEAN DEFAULT FALSE,
    is_deleted BOOLEAN DEFAULT FALSE,
    reply_to UUID REFERENCES messages(id),
    
    -- Временные метки
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    edited_at TIMESTAMP,
    edited_by UUID REFERENCES users(id),
    deleted_at TIMESTAMP,
    deleted_by UUID REFERENCES users(id)
);

-- Таблица заявок на верификацию (аналог коллекции verification_requests)
CREATE TABLE IF NOT EXISTS verification_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    manufacturer_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    company VARCHAR(255),
    address TEXT,
    description TEXT,
    employees VARCHAR(255), -- Количество работников
    experience VARCHAR(255), -- Опыт работы
    
    -- Документы (JSON с URL и именами файлов)
    documents JSONB,
    
    -- Статус обработки
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP,
    processed_by UUID REFERENCES users(id),
    rejection_reason TEXT,
    notes TEXT
);

-- Таблица заявок на оплату подписок (аналог коллекции payment_requests)
CREATE TABLE IF NOT EXISTS payment_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL, -- сумма в сомах
    period VARCHAR(50) NOT NULL, -- месяц/год
    receipt_url TEXT NOT NULL, -- URL чека об оплате
    receipt_file_name VARCHAR(255),
    
    -- Статус обработки
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP,
    processed_by UUID REFERENCES users(id),
    rejection_reason TEXT,
    notes TEXT
);

-- Таблица уведомлений (аналог коллекции notifications)
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL, -- order, payment, verification, system
    related_id UUID, -- ID связанного объекта (заказа, платежа и т.д.)
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP
);

-- Таблица публичной статистики (аналог коллекции public_stats)
CREATE TABLE IF NOT EXISTS public_stats (
    id VARCHAR(50) PRIMARY KEY,
    data JSONB NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Создание индексов для производительности
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_verified ON users(verified);

CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_category ON orders(category);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_manufacturer_id ON orders(selected_manufacturer_id);

CREATE INDEX IF NOT EXISTS idx_order_responses_order_id ON order_responses(order_id);
CREATE INDEX IF NOT EXISTS idx_order_responses_manufacturer_id ON order_responses(manufacturer_id);

CREATE INDEX IF NOT EXISTS idx_messages_order_id ON messages(order_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);

CREATE INDEX IF NOT EXISTS idx_verification_requests_user_id ON verification_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests(status);

CREATE INDEX IF NOT EXISTS idx_payment_requests_user_id ON payment_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_requests_status ON payment_requests(status);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);

-- Создание функции для автоматического обновления updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Создание триггеров для автоматического обновления updated_at
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_orders_updated_at ON orders;
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON orders 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
`;

/**
 * Инициализация базы данных
 * Создает таблицы если их нет
 */
/**
 * Миграции для добавления новых полей в существующие таблицы
 */
const runMigrations = async () => {
  try {
    // Добавляем поля employees и experience в verification_requests, если их нет
    const checkColumns = await pool.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'verification_requests' 
      AND column_name IN ('employees', 'experience')
    `);
    
    const existingColumns = checkColumns.rows.map(row => row.column_name);
    
    if (!existingColumns.includes('employees')) {
      await pool.query(`
        ALTER TABLE verification_requests 
        ADD COLUMN IF NOT EXISTS employees VARCHAR(255)
      `);
      console.log('✅ Добавлено поле employees в verification_requests');
    }
    
    if (!existingColumns.includes('experience')) {
      await pool.query(`
        ALTER TABLE verification_requests 
        ADD COLUMN IF NOT EXISTS experience VARCHAR(255)
      `);
      console.log('✅ Добавлено поле experience в verification_requests');
    }

    // Проверяем наличие поля customer_data в таблице users
    const checkCustomerData = await pool.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'users' 
      AND column_name = 'customer_data'
    `);
    
    if (checkCustomerData.rows.length === 0) {
      await pool.query(`
        ALTER TABLE users 
        ADD COLUMN customer_data JSONB
      `);
      console.log('✅ Добавлено поле customer_data в users');
    }
  } catch (error) {
    console.error('⚠️ Ошибка выполнения миграций:', error);
    // Не прерываем выполнение, если миграции не удались
  }
};

/**
 * Инициализация базы данных
 * Создает таблицы если их нет
 */
export const initDatabase = async () => {
  try {
    // Проверяем подключение к базе данных
    console.log('🔌 Проверка подключения к базе данных...');
    await pool.query('SELECT NOW()');
    console.log('✅ Подключение к базе данных установлено');
    
    console.log('📊 Создание таблиц базы данных...');
    
    await pool.query(createTablesSQL);
    
    console.log('✅ Таблицы созданы успешно');
    
    // Выполняем миграции для существующих таблиц
    await runMigrations();
    
    // Создаем админа по умолчанию если его нет
    await createDefaultAdmin();
    
  } catch (error) {
    console.error('❌ Ошибка инициализации базы данных:', error.message);
    if (error.code === 'ECONNREFUSED') {
      console.error('💡 База данных недоступна. Проверьте:');
      console.error('   1. PostgreSQL запущен локально? (brew services start postgresql@14)');
      console.error('   2. Правильный ли DATABASE_URL в .env файле?');
      console.error('   3. Создана ли база данных? (createdb shveimost)');
    } else if (error.code === 'ETIMEDOUT' || error.message.includes('timeout')) {
      console.error('💡 Таймаут подключения. Проверьте:');
      console.error('   1. База данных доступна по указанному адресу?');
      console.error('   2. Правильный ли хост и порт в DATABASE_URL?');
      console.error('   3. Не блокирует ли файрвол подключение?');
    } else if (error.code === '28P01') {
      console.error('💡 Ошибка аутентификации. Проверьте:');
      console.error('   1. Правильный ли пароль в DATABASE_URL?');
      console.error('   2. Существует ли пользователь базы данных?');
    }
    throw error;
  }
};

/**
 * Создание администратора по умолчанию
 */
const createDefaultAdmin = async () => {
  try {
    const adminEmail = 'admin@shveimost.kg';
    
    // Проверяем существует ли админ
    const existingAdmin = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [adminEmail]
    );
    
    if (existingAdmin.rows.length === 0) {
      // Импортируем bcrypt динамически для хеширования пароля
      const bcrypt = await import('bcrypt');
      const hashedPassword = await bcrypt.hash('admin123456', 10);
      
      await pool.query(`
        INSERT INTO users (email, password_hash, name, role, verified, has_active_subscription)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [adminEmail, hashedPassword, 'Системный администратор', 'admin', true, true]);
      
      console.log('👑 Создан администратор по умолчанию:');
      console.log(`   Email: ${adminEmail}`);
      console.log('   Пароль: admin123456');
      console.log('   ⚠️  ОБЯЗАТЕЛЬНО смените пароль после первого входа!');
    }
  } catch (error) {
    console.error('❌ Ошибка создания администратора:', error);
  }
};

/**
 * Получение подключения к базе данных
 */
export const getPool = () => pool;

/**
 * Выполнение SQL запроса
 * @param {string} text - SQL запрос
 * @param {Array} params - Параметры запроса
 * @returns {Promise} Результат запроса
 */
export const query = async (text, params = []) => {
  try {
    const res = await pool.query(text, params);
    return res;
  } catch (error) {
    console.error('❌ Query error:', error);
    console.error('❌ Query text:', text.substring(0, 200));
    console.error('❌ Query params:', params);
    throw error;
  }
};

/**
 * Транзакция базы данных
 * @param {Function} callback - Функция с операциями БД
 * @returns {Promise} Результат транзакции
 */
export const transaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Закрытие подключения к базе данных
 * Защита от повторного вызова pool.end()
 */
let isClosing = false;
export const closeDatabase = async () => {
  if (isClosing) {
    console.log('📊 База данных уже закрывается...');
    return;
  }
  
  isClosing = true;
  try {
    if (pool && !pool.ended) {
      await pool.end();
      console.log('📊 База данных отключена');
    }
  } catch (error) {
    console.error('❌ Ошибка при закрытии базы данных:', error);
  }
};

// Обработка закрытия приложения
let isShuttingDown = false;
const gracefulShutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  
  console.log(`📊 Получен сигнал ${signal}, закрытие подключения к базе данных...`);
  await closeDatabase();
  process.exit(0);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

export default pool;
