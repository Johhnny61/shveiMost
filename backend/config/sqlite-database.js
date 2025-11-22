/**
 * Конфигурация и подключение к базе данных SQLite
 * Упрощенная версия для быстрого запуска без PostgreSQL
 */

import sqlite3 from 'sqlite3';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcrypt';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Путь к файлу базы данных
const DB_PATH = path.join(__dirname, '..', 'shveimost.db');

let db = null;

/**
 * SQL схема базы данных для SQLite
 */
const createTablesSQL = `
-- Таблица пользователей
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    role TEXT NOT NULL CHECK (role IN ('admin', 'manufacturer', 'customer', 'tester_manufacturer', 'tester_customer')),
    company TEXT,
    verified BOOLEAN DEFAULT 0,
    verified_at DATETIME,
    verified_by TEXT,
    has_active_subscription BOOLEAN DEFAULT 0,
    subscription_end_date DATETIME,
    verification_status TEXT DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
    last_login_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_by TEXT,
    FOREIGN KEY (verified_by) REFERENCES users(id),
    FOREIGN KEY (updated_by) REFERENCES users(id)
);

-- Таблица заказов
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    customer_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    fabric TEXT,
    description TEXT NOT NULL,
    budget INTEGER,
    deadline TEXT,
    image_urls TEXT, -- JSON массив
    region TEXT,
    priority TEXT DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
    tags TEXT, -- JSON массив
    
    status TEXT DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
    production_status TEXT,
    
    selected_manufacturer_id TEXT,
    selected_manufacturer_name TEXT,
    selected_response TEXT, -- JSON
    
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    work_started_at DATETIME,
    completed_at DATETIME,
    cancelled_at DATETIME,
    confirmed_at DATETIME,
    confirmed_by_customer BOOLEAN DEFAULT 0,
    production_status_updated_at DATETIME,
    last_updated_by TEXT,
    
    last_message TEXT, -- JSON
    last_message_at DATETIME,
    unread_count INTEGER DEFAULT 0,
    
    FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (selected_manufacturer_id) REFERENCES users(id),
    FOREIGN KEY (last_updated_by) REFERENCES users(id)
);

-- Таблица откликов на заказы
CREATE TABLE IF NOT EXISTS order_responses (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    order_id TEXT NOT NULL,
    manufacturer_id TEXT NOT NULL,
    manufacturer_name TEXT NOT NULL,
    company TEXT,
    proposed_price INTEGER NOT NULL,
    proposed_deadline TEXT NOT NULL,
    message TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (manufacturer_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(order_id, manufacturer_id)
);

-- Таблица сообщений
CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    order_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    message TEXT,
    message_type TEXT DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'file')),
    
    file_url TEXT,
    file_name TEXT,
    file_size INTEGER,
    file_type TEXT,
    image_url TEXT,
    image_file_name TEXT,
    image_size INTEGER,
    
    is_read BOOLEAN DEFAULT 0,
    is_edited BOOLEAN DEFAULT 0,
    is_deleted BOOLEAN DEFAULT 0,
    reply_to TEXT,
    
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    edited_at DATETIME,
    edited_by TEXT,
    deleted_at DATETIME,
    deleted_by TEXT,
    
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (reply_to) REFERENCES messages(id),
    FOREIGN KEY (edited_by) REFERENCES users(id),
    FOREIGN KEY (deleted_by) REFERENCES users(id)
);

-- Таблица заявок на верификацию
CREATE TABLE IF NOT EXISTS verification_requests (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_id TEXT NOT NULL,
    manufacturer_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    company TEXT,
    address TEXT,
    description TEXT,
    
    documents TEXT, -- JSON
    
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    processed_at DATETIME,
    processed_by TEXT,
    rejection_reason TEXT,
    notes TEXT,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (processed_by) REFERENCES users(id)
);

-- Таблица заявок на оплату
CREATE TABLE IF NOT EXISTS payment_requests (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    period TEXT NOT NULL,
    receipt_url TEXT NOT NULL,
    receipt_file_name TEXT,
    
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    processed_at DATETIME,
    processed_by TEXT,
    rejection_reason TEXT,
    notes TEXT,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (processed_by) REFERENCES users(id)
);

-- Таблица уведомлений
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL,
    related_id TEXT,
    is_read BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    read_at DATETIME,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Таблица публичной статистики
CREATE TABLE IF NOT EXISTS public_stats (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL, -- JSON
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Создание индексов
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
`;

/**
 * Инициализация базы данных
 */
export const initDatabase = async () => {
  return new Promise(async (resolve, reject) => {
    try {
      console.log('📊 Создание SQLite базы данных...');
      
      // Создаем SQLite базу данных
      db = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
          console.error('❌ Ошибка создания базы данных:', err);
          reject(err);
          return;
        }
      });

      // Включаем foreign keys
      db.run('PRAGMA foreign_keys = ON');

      // Выполняем SQL для создания таблиц
      db.exec(createTablesSQL, async (err) => {
        if (err) {
          console.error('❌ Ошибка создания таблиц:', err);
          reject(err);
          return;
        }

        console.log('✅ Таблицы созданы успешно');
        
        // Создаем админа по умолчанию
        await createDefaultAdmin();
        
        resolve();
      });

    } catch (error) {
      console.error('❌ Ошибка инициализации базы данных:', error);
      reject(error);
    }
  });
};

/**
 * Создание администратора по умолчанию
 */
const createDefaultAdmin = async () => {
  return new Promise(async (resolve, reject) => {
    try {
      const adminEmail = 'admin@shveimost.kg';
      
      // Проверяем существует ли админ
      db.get('SELECT id FROM users WHERE email = ?', [adminEmail], async (err, row) => {
        if (err) {
          console.error('❌ Ошибка проверки админа:', err);
          resolve(); // Не блокируем запуск
          return;
        }

        if (!row) {
          // Создаем админа
          const hashedPassword = await bcrypt.hash('admin123456', 10);
          
          db.run(`
            INSERT INTO users (email, password_hash, name, role, verified, has_active_subscription)
            VALUES (?, ?, ?, ?, ?, ?)
          `, [adminEmail, hashedPassword, 'Системный администратор', 'admin', 1, 1], (err) => {
            if (err) {
              console.error('❌ Ошибка создания админа:', err);
            } else {
              console.log('👑 Создан администратор по умолчанию:');
              console.log(`   Email: ${adminEmail}`);
              console.log('   Пароль: admin123456');
              console.log('   ⚠️  ОБЯЗАТЕЛЬНО смените пароль после первого входа!');
            }
            resolve();
          });
        } else {
          resolve();
        }
      });
    } catch (error) {
      console.error('❌ Ошибка создания администратора:', error);
      resolve(); // Не блокируем запуск
    }
  });
};

/**
 * Получение подключения к базе данных
 */
export const getDatabase = () => db;

/**
 * Выполнение SQL запроса
 */
export const query = async (sql, params = []) => {
  return new Promise((resolve, reject) => {
    if (sql.trim().toLowerCase().startsWith('select')) {
      // SELECT запросы
      db.all(sql, params, (err, rows) => {
        if (err) {
          console.error('❌ Query error:', err);
          reject(err);
        } else {
          resolve({ rows });
        }
      });
    } else {
      // INSERT, UPDATE, DELETE запросы
      db.run(sql, params, function(err) {
        if (err) {
          console.error('❌ Query error:', err);
          reject(err);
        } else {
          resolve({ 
            rows: [],
            lastID: this.lastID,
            changes: this.changes 
          });
        }
      });
    }
  });
};

/**
 * Транзакция (упрощенная версия для SQLite)
 */
export const transaction = async (callback) => {
  try {
    await query('BEGIN TRANSACTION');
    const result = await callback({ query });
    await query('COMMIT');
    return result;
  } catch (error) {
    await query('ROLLBACK');
    throw error;
  }
};

/**
 * Закрытие подключения к базе данных
 */
export const closeDatabase = async () => {
  return new Promise((resolve) => {
    if (db) {
      db.close((err) => {
        if (err) {
          console.error('❌ Ошибка закрытия базы данных:', err);
        } else {
          console.log('📊 SQLite база данных отключена');
        }
        resolve();
      });
    } else {
      resolve();
    }
  });
};

// Обработка закрытия приложения
process.on('SIGINT', async () => {
  console.log('📊 Закрытие подключения к базе данных...');
  await closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('📊 Закрытие подключения к базе данных...');
  await closeDatabase();
  process.exit(0);
});

export default db;
