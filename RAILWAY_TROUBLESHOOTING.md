# 🔧 Решение проблем при деплое на Railway

## ❌ Ошибка: "Cannot find package 'cors'"

### Причина:
Railway не может найти зависимости, потому что:
1. **Root Directory не установлен** в `backend`
2. Зависимости не установлены во время сборки

### Решение:

#### Шаг 1: Проверьте Root Directory
1. В Railway Dashboard откройте ваш сервис
2. Перейдите в **"Settings"** → **"Source"**
3. Убедитесь, что **Root Directory** установлен в `backend`
4. Если нет - установите и сохраните

#### Шаг 2: Пересоберите проект
1. В Railway Dashboard откройте **"Deployments"**
2. Нажмите **"Redeploy"** на последнем деплое
3. Или создайте новый деплой через **"Deploy"** → **"Deploy Now"**

#### Шаг 3: Проверьте логи сборки
1. В Railway Dashboard откройте последний деплой
2. Проверьте логи сборки (Build Logs)
3. Убедитесь, что видите строку: `npm install` или `npm ci`
4. Если нет - Railway не определил Node.js проект

#### Шаг 4: Ручная настройка Build Command
Если автоматическая установка не работает:
1. В **"Settings"** → **"Build"**
2. Установите **Build Command**: `npm ci --production`
3. Сохраните и пересоберите

## ❌ Ошибка: "Cannot find module"

### Причина:
Модуль не установлен или находится в неправильной директории

### Решение:
1. Проверьте, что все зависимости указаны в `backend/package.json`
2. Убедитесь, что `backend/node_modules` не закоммичен в git (должен быть в `.gitignore`)
3. Проверьте Root Directory в настройках Railway

## ❌ Ошибка: "Port already in use"

### Причина:
Несколько процессов пытаются использовать один порт

### Решение:
1. Убедитесь, что в `server.js` используется: `const PORT = process.env.PORT || 5000;`
2. Railway автоматически устанавливает переменную `PORT`
3. Не указывайте порт вручную в переменных окружения

## ❌ Ошибка подключения к базе данных

### Причина:
1. База данных не создана
2. Неправильная переменная окружения
3. База данных в другом проекте Railway

### Решение:

#### Шаг 1: Проверьте базу данных
1. В Railway Dashboard убедитесь, что PostgreSQL сервис запущен
2. Проверьте, что база данных находится в том же проекте, что и backend

#### Шаг 2: Добавьте DATABASE_URL в переменные окружения
⚠️ **ВАЖНО:** Railway НЕ передает `DATABASE_URL` автоматически в backend сервис!

1. В Railway Dashboard откройте ваш **backend сервис**
2. Перейдите в **"Variables"** (или **"Settings"** → **"Variables"**)
3. Нажмите **"+ New Variable"** или **"Add Variable"**
4. **Name**: `DATABASE_URL`
5. **Value**: `${{Postgres.DATABASE_URL}}`
   - Если ваша база данных называется по-другому, замените `Postgres` на имя вашей базы данных
   - Например: `${{MyDatabase.DATABASE_URL}}`
6. Нажмите **"Add"** или **"Save"**
7. Пересоберите проект (Railway автоматически пересоберет при изменении переменных)

**Альтернатива:** Если синтаксис `${{...}}` не работает:
1. Откройте настройки вашей **PostgreSQL базы данных** в Railway
2. Скопируйте **Connection URL** или **DATABASE_URL**
3. Вставьте его как значение переменной `DATABASE_URL` в backend сервисе

#### Шаг 3: Проверьте код
Убедитесь, что в `backend/config/database.js` используется:
```javascript
const connectionString = process.env.DATABASE_URL || process.env.DATABASE_PUBLIC_URL;
```

## ❌ Ошибка: "Build failed"

### Причина:
Ошибка во время сборки проекта

### Решение:
1. Проверьте логи сборки в Railway Dashboard
2. Убедитесь, что все зависимости совместимы с Node.js версией
3. Проверьте, что нет синтаксических ошибок в коде
4. Убедитесь, что `package.json` корректен

## ❌ Ошибка: CORS

### Причина:
Неправильно настроены CORS настройки

### Решение:
1. В переменных окружения установите:
   ```env
   FRONTEND_URL=https://ваш-frontend-domain.railway.app
   CORS_ORIGIN=https://ваш-frontend-domain.railway.app
   ```
2. Убедитесь, что домен не содержит слеш в конце
3. Проверьте, что в `server.js` используется:
   ```javascript
   origin: process.env.FRONTEND_URL || "http://localhost:3000"
   ```

## 📋 Чек-лист перед деплоем

- [ ] Root Directory установлен в `backend`
- [ ] Все зависимости указаны в `backend/package.json`
- [ ] `backend/node_modules` в `.gitignore`
- [ ] База данных PostgreSQL создана в Railway
- [ ] Переменные окружения установлены:
  - [ ] `NODE_ENV=production`
  - [ ] `JWT_SECRET` (сгенерирован)
  - [ ] `JWT_REFRESH_SECRET` (сгенерирован)
  - [ ] `DATABASE_URL` или `DATABASE_PUBLIC_URL`
  - [ ] `FRONTEND_URL`
  - [ ] `CORS_ORIGIN`
- [ ] Код закоммичен и запушен в GitHub
- [ ] Логи сборки не содержат ошибок

## 🔍 Полезные команды для отладки

### Проверка локально перед деплоем:
```bash
cd backend
npm ci --production
npm start
```

### Проверка структуры проекта:
```bash
# Убедитесь, что package.json находится в backend/
ls backend/package.json

# Проверьте, что node_modules не закоммичен
git check-ignore backend/node_modules
```

## 📞 Получение помощи

Если проблема не решена:
1. Проверьте логи в Railway Dashboard
2. Проверьте [Railway Documentation](https://docs.railway.app)
3. Задайте вопрос в [Railway Discord](https://discord.gg/railway)

