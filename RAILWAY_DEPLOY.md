# 🚂 Деплой проекта ShveiMost на Railway

## 📋 Подготовка к деплою

### 1. Создание аккаунта на Railway

1. Перейдите на [railway.app](https://railway.app)
2. Зарегистрируйтесь через GitHub
3. Создайте новый проект

### 2. Подключение базы данных PostgreSQL

1. В проекте Railway нажмите **"+ New"** → **"Database"** → **"Add PostgreSQL"**
2. Railway автоматически создаст базу данных
3. Скопируйте **Connection URL** из настроек базы данных

### 3. Деплой Backend

#### Вариант A: Деплой через GitHub (рекомендуется)

1. В проекте Railway нажмите **"+ New"** → **"GitHub Repo"**
2. Выберите ваш репозиторий
3. Railway автоматически определит, что это Node.js проект
4. **ВАЖНО:** В настройках сервиса:
   - **Root Directory**: `backend` (обязательно!)
   - **Build Command**: `npm ci --production` (или оставьте пустым, Railway установит автоматически)
   - **Start Command**: `npm start` (уже настроено в package.json)

#### Вариант B: Деплой через Railway CLI

```bash
# Установка Railway CLI
npm i -g @railway/cli

# Вход в аккаунт
railway login

# Инициализация проекта
cd backend
railway init

# Деплой
railway up
```

### 4. Настройка переменных окружения

В настройках сервиса Railway добавьте следующие переменные окружения:

#### Обязательные переменные:

```env
# Конфигурация сервера
NODE_ENV=production
PORT=3001
FRONTEND_URL=https://ваш-frontend-domain.railway.app

# База данных PostgreSQL 
# ⚠️ ВАЖНО: Railway НЕ передает DATABASE_URL автоматически в backend сервис!
# Нужно добавить вручную в переменные окружения backend сервиса:
DATABASE_URL=${{Postgres.DATABASE_URL}}
# Или используйте имя вашей базы данных, если оно отличается:
# DATABASE_URL=${{ИмяВашейБазыДанных.DATABASE_URL}}

# JWT секретные ключи (ОБЯЗАТЕЛЬНО сгенерируйте новые!)
JWT_SECRET=ваш_сгенерированный_секрет_основной
JWT_REFRESH_SECRET=ваш_сгенерированный_секрет_refresh
JWT_EXPIRES_IN=24h

# CORS настройки
CORS_ORIGIN=https://ваш-frontend-domain.railway.app
```

#### Генерация JWT секретов:

```bash
# В терминале выполните:
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex')); console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

### 5. Настройка порта

Railway автоматически устанавливает переменную `PORT`. Убедитесь, что в `server.js` используется:

```javascript
const PORT = process.env.PORT || 5000;
```

✅ Это уже настроено в вашем проекте!

### 6. Деплой Frontend (опционально)

⚠️ **ВАЖНО:** Frontend и Backend должны быть **разными сервисами** в Railway!

**Подробная инструкция:** См. [RAILWAY_FRONTEND_DEPLOY.md](./RAILWAY_FRONTEND_DEPLOY.md)

**Кратко:**
1. Создайте **новый сервис** в том же проекте Railway
2. Подключите тот же GitHub репозиторий
3. **Root Directory**: оставьте пустым (корень проекта)
4. **Build Command**: `npm run build`
5. **Start Command**: `npx serve -s build -l $PORT`
6. Добавьте переменную: `REACT_APP_API_URL=https://ваш-backend-domain.railway.app`

**⚠️ Проблема:** Если frontend пытается запустить backend, удалите `railway.json` и `nixpacks.toml` из корня проекта или используйте настройки в Railway Dashboard.

### 7. Настройка домена

1. В настройках сервиса нажмите **"Settings"** → **"Networking"**
2. Нажмите **"Generate Domain"** для получения бесплатного домена
3. Или подключите свой домен через **"Custom Domain"**

### 8. Проверка деплоя

После деплоя проверьте:

1. **Health Check**: `https://ваш-backend-domain.railway.app/api/health`
2. **Логи**: В Railway Dashboard → **"Deployments"** → выберите деплой → **"View Logs"**

## 🔧 Структура проекта на Railway

```
Railway Project
├── PostgreSQL Database (автоматически создается)
├── Backend Service
│   ├── Root Directory: backend
│   ├── Start Command: npm start
│   └── Environment Variables: (см. выше)
└── Frontend Service (опционально)
    ├── Root Directory: ./
    ├── Build Command: npm run build
    └── Start Command: npx serve -s build
```

## 📝 Важные замечания

1. **База данных**: Railway автоматически создаст переменную `DATABASE_URL` для PostgreSQL. Код обновлен и поддерживает оба варианта (`DATABASE_URL` и `DATABASE_PUBLIC_URL`).

2. **Файлы uploads**: Файлы, загруженные на Railway, не сохраняются между деплоями. Рассмотрите использование:
   - AWS S3
   - Cloudinary
   - Railway Volume (для постоянного хранения)

3. **Логи**: Все логи доступны в Railway Dashboard

4. **Переменные окружения**: Не коммитьте `.env` файл в репозиторий. Используйте Railway Dashboard для управления переменными.

## 🚨 Troubleshooting

### Проблема: Приложение не запускается

- Проверьте логи в Railway Dashboard
- Убедитесь, что все переменные окружения установлены
- Проверьте, что порт правильно настроен

### Проблема: Ошибка подключения к базе данных

- Убедитесь, что база данных создана и запущена
- Проверьте `DATABASE_PUBLIC_URL` или `DATABASE_URL` в переменных окружения
- Убедитесь, что база данных находится в том же проекте Railway

### Проблема: CORS ошибки

- Убедитесь, что `FRONTEND_URL` и `CORS_ORIGIN` указывают на правильный домен frontend
- Проверьте, что домен не содержит слеш в конце

## 📚 Полезные ссылки

- [Railway Documentation](https://docs.railway.app)
- [Railway Discord](https://discord.gg/railway)
- [Railway Pricing](https://railway.app/pricing)

