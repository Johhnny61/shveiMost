# 🚀 Быстрый старт: Деплой на Railway

## Шаг 1: Подготовка репозитория

1. Убедитесь, что ваш код закоммичен и запушен в GitHub
2. Проверьте, что все зависимости указаны в `package.json`

## Шаг 2: Создание проекта на Railway

1. Перейдите на [railway.app](https://railway.app) и войдите через GitHub
2. Нажмите **"New Project"**
3. Выберите **"Deploy from GitHub repo"**
4. Выберите ваш репозиторий `ShveiMost`

## Шаг 3: Добавление базы данных

1. В проекте нажмите **"+ New"** → **"Database"** → **"Add PostgreSQL"**
2. Railway автоматически создаст базу данных и переменную `DATABASE_URL`

## Шаг 4: Настройка Backend сервиса

1. Railway автоматически определит backend
2. В настройках сервиса → **"Settings"** → **"Source"**:
   - **Root Directory**: `backend` ⚠️ **ОБЯЗАТЕЛЬНО установите это!**
   - **Build Command**: оставьте пустым (Railway установит зависимости автоматически)
   - **Start Command**: `npm start` (уже настроено в package.json)

**КРИТИЧЕСКИ ВАЖНО:** Если не установить Root Directory в `backend`, Railway будет искать package.json в корне проекта и не найдет зависимости!

## Шаг 5: Настройка переменных окружения

В настройках сервиса → **"Variables"** добавьте:

```env
NODE_ENV=production
FRONTEND_URL=https://ваш-frontend.railway.app
JWT_SECRET=сгенерируйте_секрет
JWT_REFRESH_SECRET=сгенерируйте_секрет
JWT_EXPIRES_IN=24h
CORS_ORIGIN=https://ваш-frontend.railway.app
```

**Генерация JWT секретов:**
```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex')); console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

**⚠️ ВАЖНО:** `DATABASE_URL` Railway НЕ добавляет автоматически в backend сервис!

После создания базы данных PostgreSQL:
1. В настройках backend сервиса → **"Variables"**
2. Нажмите **"+ New Variable"**
3. **Name**: `DATABASE_URL`
4. **Value**: `${{Postgres.DATABASE_URL}}` (или имя вашей базы данных, если отличается)
5. Сохраните и пересоберите проект

## Шаг 6: Генерация домена

1. В настройках сервиса → **"Settings"** → **"Networking"**
2. Нажмите **"Generate Domain"**
3. Скопируйте полученный URL (например: `shveimost-backend-production.up.railway.app`)

## Шаг 7: Проверка деплоя

1. Дождитесь завершения деплоя (обычно 2-3 минуты)
2. Проверьте логи в Railway Dashboard
3. Откройте: `https://ваш-домен.railway.app/api/health`
4. Должен вернуться JSON с `status: "OK"`

## ✅ Готово!

Ваш backend теперь доступен по адресу: `https://ваш-домен.railway.app`

**Следующие шаги:**
- Обновите `FRONTEND_URL` и `CORS_ORIGIN` с реальным доменом frontend
- Настройте frontend для работы с новым API URL
- Проверьте работу всех эндпоинтов

## 📖 Подробная инструкция

См. [RAILWAY_DEPLOY.md](./RAILWAY_DEPLOY.md) для детальной информации.

