/**
 * Общие типы для приложения ShveiMost
 */

// Роли пользователей
export type UserRole = 'customer' | 'manufacturer' | 'admin';

// Статусы заказа
export type OrderStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';
export type ProductionStatus = 
  | 'awaiting_payment' 
  | 'pattern_development' 
  | 'cutting' 
  | 'sewing' 
  | 'finishing' 
  | 'quality_control' 
  | 'packaging' 
  | 'shipped' 
  | 'awaiting_confirmation';

// Пользователь
export interface User {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  role: UserRole;
  verified?: boolean;
  createdAt?: string;
  updatedAt?: string;
  hasActiveSubscription?: boolean;
  subscriptionEndDate?: string;
}

// Заказ
export interface Order {
  id: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  title: string;
  description?: string;
  category: string;
  customCategory?: string;
  quantity: number;
  budget: number;
  deadline: string;
  status: OrderStatus;
  productionStatus?: ProductionStatus;
  productionStatusUpdatedAt?: string;
  selectedManufacturerId?: string;
  selectedManufacturerName?: string;
  selectedManufacturerEmail?: string;
  selectedManufacturerPhone?: string;
  images?: string[];
  tags?: string[];
  createdAt: string;
  updatedAt?: string;
  responseCount?: number;
  responses?: OrderResponse[];
}

// Отклик производителя на заказ
export interface OrderResponse {
  id: string;
  orderId: string;
  manufacturerId: string;
  manufacturerName?: string;
  manufacturerVerified?: boolean;
  proposedPrice: number;
  proposedDeadline: string;
  submittedAt: string;
  status?: 'pending' | 'accepted' | 'rejected';
}

// Сообщение в чате
export interface Message {
  id: string;
  orderId: string;
  senderId: string;
  senderName?: string;
  receiverId: string;
  receiverName?: string;
  content: string;
  attachments?: string[];
  createdAt: string;
  readAt?: string;
}

// Чат
export interface Chat {
  id: string;
  orderId: string;
  customerId: string;
  manufacturerId: string;
  customerName?: string;
  manufacturerName?: string;
  lastMessage?: Message;
  unreadCount?: number;
  updatedAt: string;
}

// Настройки платформы
export interface PlatformSettings {
  monthlySubscriptionPrice?: number;
  quarterlySubscriptionPrice?: number;
  maxFileSize?: number;
  allowedFileTypes?: string[];
  verificationRequired?: boolean;
  autoApproveCustomers?: boolean;
  platformCommission?: number;
  minOrderAmount?: number;
  maxOrderAmount?: number;
  supportEmail?: string;
  supportPhone?: string;
}

// Ответ API
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Ошибка API
export interface ApiError {
  message: string;
  status?: number;
  data?: {
    error?: string;
    details?: ValidationError[];
  };
}

// Ошибка валидации
export interface ValidationError {
  param?: string;
  path?: string;
  field?: string;
  msg?: string;
  message?: string;
}

// Загрузка файла
export interface UploadResponse {
  url: string;
  filename: string;
  size?: number;
  type?: string;
}

// Подписка
export interface Subscription {
  id: string;
  userId: string;
  type: 'monthly' | 'quarterly';
  price: number;
  startDate: string;
  endDate: string;
  status: 'active' | 'expired' | 'cancelled';
}

// Заявка на верификацию
export interface VerificationRequest {
  id: string;
  userId: string;
  status: 'pending' | 'approved' | 'rejected';
  documents?: string[];
  submittedAt: string;
  reviewedAt?: string;
}

// Заявка на оплату
export interface PaymentRequest {
  id: string;
  userId: string;
  orderId?: string;
  amount: number;
  status: 'pending' | 'confirmed' | 'rejected';
  proofImage?: string;
  submittedAt: string;
  reviewedAt?: string;
}

