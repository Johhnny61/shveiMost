# ShveiMost Backend

Express.js backend для B2B платформы ShveiMost с PostgreSQL базой данных.

## 🚀 Быстрый запуск

### 1. Установка зависимостей
```bash
npm install
```

### 2. Настройка переменных окружения
Скопируйте пример и настройте файл:
```bash
cp .env.example .env
nano .env
```

### 3. 🔑 Генерация JWT токенов

**Основной JWT секрет:**
```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

**Refresh токен секрет:**
```bash
node -e "console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

**Или сгенерируйте оба сразу:**
```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex')); console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

### 4. Настройте .env файл:
```env
# Конфигурация сервера
NODE_ENV=development
PORT=3001
BASE_URL=http://localhost:3001
FRONTEND_URL=http://localhost:3000

# База данных PostgreSQL (Railway)
DATABASE_PUBLIC_URL=postgresql://user:password@host:port/database

# JWT секретные ключи (ОБЯЗАТЕЛЬНО поменяйте!)
JWT_SECRET=ваш_сгенерированный_секрет_основной
JWT_REFRESH_SECRET=ваш_сгенерированный_секрет_refresh
JWT_EXPIRES_IN=24h

# CORS настройки
CORS_ORIGIN=http://localhost:3000
```

### 5. Запуск сервера
```bash
# Development режим
npm run dev

# Production режим  
npm start
```

Сервер будет доступен по адресу: **http://localhost:3001**

### 6. 🌐 Запуск с ngrok (публичный доступ)

Для создания публичного URL к локальному серверу используйте ngrok:

```bash
# Запуск только ngrok туннеля (сервер должен быть запущен отдельно)
npm run ngrok

# Запуск сервера и ngrok одновременно
npm run dev:ngrok
```

**Для стабильных URL (опционально):**
1. Зарегистрируйтесь на [ngrok.com](https://ngrok.com)
2. Получите авторизационный токен
3. Добавьте в `.env` файл:
```env
NGROK_AUTH_TOKEN=ваш_токен_ngrok
```

После запуска ngrok вы получите публичный URL вида: `https://xxxx-xx-xx-xx-xx.ngrok-free.app`

## 📋 API Endpoints

### Проверка здоровья
```bash
curl http://localhost:3001/api/health
```

### Аутентификация
```bash
# Вход администратора
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@shveimost.kg", "password": "admin123456"}'
```

## 🔧 Структура проекта

```
backend/
├── config/
│   └── database.js          # Конфигурация PostgreSQL
├── middleware/
│   ├── auth.js             # JWT аутентификация
│   └── errorHandler.js     # Обработка ошибок
├── routes/
│   ├── auth.js             # Аутентификация пользователей
│   ├── orders.js           # Управление заказами
│   ├── messages.js         # Чат система
│   ├── users.js            # Управление пользователями
│   ├── verifications.js    # Верификация производителей
│   ├── payments.js         # Платежи и подписки
│   └── uploads.js          # Загрузка файлов
├── uploads/                # Папка для файлов
├── server.js              # Основной сервер
├── package.json
└── README.md
```

## 🛠️ Технологии

- **Node.js** + **Express.js** - Backend фреймворк
- **PostgreSQL** - База данных (Railway)  
- **Socket.IO** - Real-time коммуникация
- **JWT** - Аутентификация
- **Multer** - Загрузка файлов
- **bcryptjs** - Хеширование паролей
- **Helmet** - Безопасность
- **CORS** - Cross-Origin Resource Sharing

## 🔐 Безопасность

### Администратор по умолчанию:
- **Email:** `admin@shveimost.kg`
- **Пароль:** `admin123456`

⚠️ **ОБЯЗАТЕЛЬНО смените пароль после первого входа!**

### JWT Токены:
- **Access Token:** Время жизни 24 часа
- **Refresh Token:** Время жизни 7 дней
- Используйте сгенерированные секреты из шагов выше

## 🗄️ База данных

Проект использует **PostgreSQL** базу данных на **Railway**.

**Основные таблицы:**
- `users` - Пользователи системы
- `orders` - Заказы
- `order_responses` - Отклики на заказы
- `messages` - Сообщения чата
- `verification_requests` - Заявки на верификацию
- `payment_requests` - Заявки на оплату
- `notifications` - Уведомления
- `public_stats` - Публичная статистика

## 📦 Скрипты

```bash
# Разработка с автоперезагрузкой
npm run dev

# Запуск продакшн сервера
npm start

# Запуск ngrok туннеля (сервер должен быть запущен)
npm run ngrok

# Запуск сервера и ngrok одновременно
npm run dev:ngrok

# Установка зависимостей
npm install
```

## 🌐 Переменные окружения

| Переменная | Описание | Пример |
|------------|----------|--------|
| `NODE_ENV` | Режим работы | `development` |
| `PORT` | Порт сервера | `3001` |
| `DATABASE_PUBLIC_URL` | URL PostgreSQL базы | `postgresql://user:pass@host:port/db` |
| `JWT_SECRET` | Секрет для JWT | Сгенерированный ключ |
| `JWT_REFRESH_SECRET` | Секрет для refresh токенов | Сгенерированный ключ |
| `JWT_EXPIRES_IN` | Время жизни JWT | `24h` |
| `FRONTEND_URL` | URL фронтенда | `http://localhost:3000` |
| `CORS_ORIGIN` | Разрешенные домены CORS | `http://localhost:3000` |
| `NGROK_AUTH_TOKEN` | Токен ngrok (опционально) | Токен с ngrok.com |

## 🚨 Troubleshooting

### Порт уже используется:
```bash
# Найти и убить процесс на порту 3001
lsof -ti:3001 | xargs kill -9
```

### Проблемы с базой данных:
- Проверьте `DATABASE_PUBLIC_URL` в .env файле
- Убедитесь что база данных доступна
- Проверьте логи подключения в консоли

### JWT ошибки:
- Убедитесь что `JWT_SECRET` установлен в .env
- Проверьте что токен не истек
- Используйте Bearer токен в заголовке Authorization

## 📄 Лицензия

© 2025 ShveiMost. Все права защищены.