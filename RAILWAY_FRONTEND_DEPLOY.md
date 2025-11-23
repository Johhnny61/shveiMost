# 🎨 Деплой Frontend на Railway

## ⚠️ Важно!

**Frontend и Backend должны быть разными сервисами в Railway!**

- **Backend сервис**: Root Directory = `backend`
- **Frontend сервис**: Root Directory = `.` (корень проекта) или не указывайте

## 📋 Шаги для деплоя Frontend

### 1. Создание Frontend сервиса

1. В Railway Dashboard откройте ваш проект
2. Нажмите **"+ New"** → **"GitHub Repo"**
3. Выберите тот же репозиторий
4. Railway создаст новый сервис

### 2. Настройка Frontend сервиса

1. Откройте настройки нового сервиса
2. **Settings** → **"Source"**:
   - **Root Directory**: оставьте пустым (или `.`)
   - **Build Command**: `npm run build`
   - **Start Command**: `npx serve -s build -l $PORT`

### 3. Переименование конфигурационных файлов

Для frontend сервиса нужно использовать правильные конфигурационные файлы:

**Вариант A: Использовать готовые файлы**

1. Переименуйте в корне проекта:
   - `frontend-railway.json` → `railway.json`
   - `frontend-nixpacks.toml` → `nixpacks.toml`

2. Закоммитьте изменения:
   ```bash
   git add railway.json nixpacks.toml
   git commit -m "Add frontend railway config"
   git push
   ```

**Вариант B: Настроить вручную в Railway**

1. В настройках сервиса → **"Settings"** → **"Build"**:
   - **Build Command**: `npm run build`
2. В **"Settings"** → **"Deploy"**:
   - **Start Command**: `npx serve -s build -l $PORT`

### 4. Переменные окружения для Frontend

В настройках frontend сервиса → **"Variables"** добавьте:

```env
# URL вашего backend API
REACT_APP_API_URL=https://ваш-backend-domain.railway.app

# Если используете Socket.IO
REACT_APP_SOCKET_URL=https://ваш-backend-domain.railway.app
```

**⚠️ Важно:** 
- Переменные для React должны начинаться с `REACT_APP_`
- После добавления переменных нужно пересобрать проект

### 5. Генерация домена

1. В настройках frontend сервиса → **"Settings"** → **"Networking"**
2. Нажмите **"Generate Domain"**
3. Скопируйте полученный URL

### 6. Обновление Backend CORS

После получения домена frontend, обновите переменные окружения в **backend сервисе**:

```env
FRONTEND_URL=https://ваш-frontend-domain.railway.app
CORS_ORIGIN=https://ваш-frontend-domain.railway.app
```

### 7. Проверка деплоя

1. Дождитесь завершения сборки (обычно 2-3 минуты)
2. Откройте домен frontend в браузере
3. Проверьте, что приложение загружается
4. Проверьте консоль браузера на наличие ошибок

## 🔧 Структура проекта на Railway

```
Railway Project
├── PostgreSQL Database
├── Backend Service
│   ├── Root Directory: backend
│   ├── Start Command: npm start
│   └── Variables: DATABASE_URL, JWT_SECRET, etc.
└── Frontend Service
    ├── Root Directory: . (корень)
    ├── Build Command: npm run build
    ├── Start Command: npx serve -s build -l $PORT
    └── Variables: REACT_APP_API_URL
```

## 📝 Важные замечания

1. **Разные сервисы**: Frontend и Backend должны быть **разными сервисами** в одном проекте Railway

2. **Конфигурационные файлы**: 
   - В корне проекта не должно быть `railway.json` и `nixpacks.toml`, которые указывают на backend
   - Для frontend используйте `frontend-railway.json` и `frontend-nixpacks.toml` (переименуйте их)

3. **Переменные окружения**: 
   - React переменные должны начинаться с `REACT_APP_`
   - После изменения переменных нужно пересобрать проект

4. **CORS**: 
   - Убедитесь, что в backend указан правильный `FRONTEND_URL` и `CORS_ORIGIN`

## 🚨 Troubleshooting

### Проблема: Frontend пытается запустить backend

**Причина:** В корне проекта есть `railway.json` или `nixpacks.toml`, которые указывают на backend.

**Решение:**
1. Удалите `railway.json` и `nixpacks.toml` из корня проекта
2. Используйте настройки в Railway Dashboard вместо файлов
3. Или переименуйте `frontend-railway.json` → `railway.json` для frontend сервиса

### Проблема: "Cannot find module 'serve'"

**Решение:**
1. Убедитесь, что `serve` добавлен в `package.json` dependencies
2. Или используйте: `npx serve -s build -l $PORT` (npx установит serve автоматически)

### Проблема: Переменные окружения не работают

**Решение:**
1. Убедитесь, что переменные начинаются с `REACT_APP_`
2. Пересоберите проект после изменения переменных
3. Проверьте, что переменные добавлены в правильный сервис (frontend, а не backend)

## 📚 Полезные ссылки

- [Railway Static Sites](https://docs.railway.app/guides/static-sites)
- [React Environment Variables](https://create-react-app.dev/docs/adding-custom-environment-variables/)

