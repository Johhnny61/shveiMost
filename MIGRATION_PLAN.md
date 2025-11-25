# План миграции на TypeScript

## Структура проекта

```
ShveiMost/
├── backend/          # Backend (Node.js/Express)
├── frontend/         # Frontend (React + TypeScript)
│   ├── src/
│   │   ├── config/      # Конфигурация
│   │   ├── utils/       # Утилиты
│   │   ├── services/    # API сервисы
│   │   ├── contexts/    # React контексты
│   │   ├── hooks/       # React хуки
│   │   ├── pages/       # Страницы
│   │   └── components/  # Компоненты
│   └── public/
└── ...
```

## Этапы миграции

### Этап 1: Настройка инфраструктуры ✅
- [x] Создать папку `frontend/`
- [x] Переместить фронтенд в `frontend/`
- [x] Настроить `tsconfig.json`
- [x] Добавить TypeScript зависимости

### Этап 2: Раздел 1 - Конфигурация и утилиты ✅
**Файлы:**
- `src/config/api.js` → `src/config/api.ts` ✅
- `src/utils/paymentUtils.js` → `src/utils/paymentUtils.ts` ✅
- `src/utils/qrCodeGenerator.js` → `src/utils/qrCodeGenerator.ts` ✅

**Типы:**
- Типы для API конфигурации ✅
- Типы для утилит платежей ✅
- Типы для QR-кодов ✅

### Этап 3: Раздел 2 - Сервисы ✅
**Файлы:**
- `src/services/orderService.js` → `src/services/orderService.ts` ✅
- `src/services/userService.js` → `src/services/userService.ts` ✅
- `src/services/chatService.js` → `src/services/chatService.ts` ✅
- `src/services/settingsService.js` → `src/services/settingsService.ts` ✅
- `src/services/subscriptionService.js` → `src/services/subscriptionService.ts` ✅
- `src/services/uploadService.js` → `src/services/uploadService.ts` ✅

**Типы:**
- Интерфейсы для заказов (Order, OrderResponse) ✅
- Интерфейсы для пользователей (User, UserRole) ✅
- Интерфейсы для сообщений (Message, Chat) ✅
- Интерфейсы для настроек (PlatformSettings) ✅
- Интерфейсы для подписок (Subscription) ✅
- Интерфейсы для загрузок (UploadResponse) ✅

### Этап 4: Раздел 3 - Контексты ✅
**Файлы:**
- `src/contexts/AuthContext.js` → `src/contexts/AuthContext.tsx` ✅
- `src/contexts/DialogContext.js` → `src/contexts/DialogContext.tsx` ✅

**Типы:**
- Типы для контекста аутентификации ✅
- Типы для контекста диалогов ✅

### Этап 5: Раздел 4 - Страницы ✅
**Файлы:**
- `src/pages/Login.js` → `src/pages/Login.tsx` ✅
- `src/pages/Register.js` → `src/pages/Register.tsx` ✅
- `src/pages/Dashboard.js` → `src/pages/Dashboard.tsx` ✅

**Типы:**
- Типы для форм входа/регистрации ✅
- Типы для дашборда ✅

### Этап 6: Раздел 5 - Компоненты (по частям) 🔄

#### 5.1: Базовые компоненты ✅
- `src/components/LoadingSpinner.js` → `src/components/LoadingSpinner.tsx` ✅
- `src/components/ConfirmDialog.js` → `src/components/ConfirmDialog.tsx` ✅

#### 5.2: Формы ✅
- `src/components/CreateOrderForm.js` → `src/components/CreateOrderForm.tsx` ✅
- `src/components/EditOrderModal.js` → `src/components/EditOrderModal.tsx` ✅
- `src/components/VerificationForm.js` → `src/components/VerificationForm.tsx` ✅

#### 5.3: Модальные окна ✅
- `src/components/ResponsesModal.js` → `src/components/ResponsesModal.tsx` ✅
- `src/components/ResponseDetailModal.js` → `src/components/ResponseDetailModal.tsx` ✅
- `src/components/ChatModal.js` → `src/components/ChatModal.tsx` ✅
- `src/components/ManufacturerProfileModal.js` → `src/components/ManufacturerProfileModal.tsx` ✅

#### 5.4: Дашборды 🔄
- `src/components/CustomerDashboard.js` → `src/components/CustomerDashboard.tsx` ✅
- `src/components/ManufacturerDashboard.js` → `src/components/ManufacturerDashboard.tsx` ⏳
- `src/components/AdminDashboard.js` → `src/components/AdminDashboard.tsx` ⏳

#### 5.5: Страницы и сложные компоненты
- `src/components/OrderPage.js` → `src/components/OrderPage.tsx`
- `src/components/MessengerPage.js` → `src/components/MessengerPage.tsx`
- `src/components/ManufacturerProfile.js` → `src/components/ManufacturerProfile.tsx`
- `src/components/ChatComponent.js` → `src/components/ChatComponent.tsx`
- `src/components/ChatNotifications.js` → `src/components/ChatNotifications.tsx`
- `src/components/PaymentSMS.js` → `src/components/PaymentSMS.tsx`
- `src/components/SubscriptionPayment.js` → `src/components/SubscriptionPayment.tsx`

#### 5.6: Главный файл
- `src/App.js` → `src/App.tsx`
- `src/index.js` → `src/index.tsx`

### Этап 7: Раздел 6 - Хуки
- `src/hooks/useManufacturerProfile.js` → `src/hooks/useManufacturerProfile.ts`

### Этап 8: Backend (опционально)
- Настроить TypeScript для бэкенда
- Мигрировать routes, middleware, config

## Общие типы

Создать файл `src/types/index.ts` с общими типами:
- User, UserRole
- Order, OrderStatus, ProductionStatus
- Message, Chat
- Response
- Settings
- и т.д.

## Стратегия миграции

1. **Постепенная миграция**: Файлы мигрируются по одному, проект продолжает работать
2. **Совместимость**: Используется `allowJs: true` для поддержки JS и TS одновременно
3. **Типизация**: Начинаем с базовых типов, постепенно добавляем строгую типизацию
4. **Тестирование**: После каждого раздела проверяем работоспособность

