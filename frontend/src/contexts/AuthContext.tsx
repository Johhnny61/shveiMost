/**
 * Контекст для управления аутентификацией пользователей
 */

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import api, { 
  setAuthTokens, 
  clearAuthTokens, 
  setUser, 
  getUser, 
  isAuthenticated,
  initSocket,
  disconnectSocket
} from '../config/api';
import { User, UserRole, ApiResponse } from '../types';

/**
 * Интерфейс для данных регистрации
 */
export interface SignupData {
  name?: string;
  phone?: string;
  role: UserRole;
  company?: string;
}

/**
 * Интерфейс для данных профиля
 */
export interface ProfileData {
  name?: string;
  phone?: string;
  company?: string;
  [key: string]: any;
}

/**
 * Интерфейс для контекста аутентификации
 */
interface AuthContextType {
  currentUser: User | null;
  userRole: UserRole | null;
  loading: boolean;
  signup: (email: string, password: string, userData: SignupData) => Promise<User>;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  updateProfile: (profileData: ProfileData) => Promise<User>;
  changePassword: (currentPassword: string, newPassword: string, confirmPassword: string) => Promise<void>;
  refreshUserData: () => Promise<User>;
  isAuthenticated: () => boolean;
}

/**
 * Интерфейс для ответа аутентификации
 */
interface AuthResponse {
  user: User;
  tokens: {
    accessToken: string;
    refreshToken: string;
  };
}

// Создаем контекст для управления аутентификацией пользователей
const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Хук для использования контекста аутентификации
 * Позволяет любому компоненту получить доступ к данным пользователя и функциям авторизации
 * @returns Объект с данными пользователя и методами аутентификации
 * @throws Если используется вне AuthProvider
 */
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return context;
};

/**
 * Интерфейс для провайдера
 */
interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Провайдер контекста аутентификации
 * Управляет состоянием пользователя и предоставляет методы для входа, регистрации и выхода
 * @param children - Дочерние компоненты
 */
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  // Состояние текущего пользователя
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  // Роль пользователя (admin, manufacturer, customer, tester_*)
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  // Состояние загрузки (показывается пока проверяется аутентификация)
  const [loading, setLoading] = useState<boolean>(true);

  /**
   * Функция регистрации нового пользователя
   * Отправляет запрос на backend API для создания аккаунта
   * @param email - Email пользователя
   * @param password - Пароль пользователя  
   * @param userData - Дополнительные данные пользователя (имя, телефон, роль, компания)
   * @returns Данные пользователя
   */
  const signup = async (email: string, password: string, userData: SignupData): Promise<User> => {
    try {
      const response = await api.post<ApiResponse<AuthResponse>>('/auth/register', {
        email,
        password,
        name: userData.name,
        phone: userData.phone,
        role: userData.role,
        company: userData.company || ''
      });

      // API возвращает данные в формате { success: true, data: { user: {...}, tokens: {...} }, message: "..." }
      const responseData = response.data?.data || response.data;
      const { user, tokens } = responseData as AuthResponse;

      // Сохраняем токены и данные пользователя
      setAuthTokens(tokens.accessToken, tokens.refreshToken);
      setUser(user);
      setCurrentUser(user);
      setUserRole(user.role);

      // Инициализируем WebSocket соединение
      initSocket();

      return user;
    } catch (error: any) {
      throw new Error(error.message || 'Ошибка регистрации');
    }
  };

  /**
   * Функция входа пользователя в систему
   * @param email - Email пользователя
   * @param password - Пароль пользователя
   * @returns Promise с результатом входа
   */
  const login = async (email: string, password: string): Promise<User> => {
    try {
      const response = await api.post<ApiResponse<AuthResponse>>('/auth/login', {
        email,
        password
      });

      // API возвращает данные в формате { success: true, data: { user: {...}, tokens: {...} }, message: "..." }
      const responseData = response.data?.data || response.data;
      const { user, tokens } = responseData as AuthResponse;

      // Сохраняем токены и данные пользователя
      setAuthTokens(tokens.accessToken, tokens.refreshToken);
      setUser(user);
      setCurrentUser(user);
      setUserRole(user.role);

      // Инициализируем WebSocket соединение
      initSocket();

      return user;
    } catch (error: any) {
      throw new Error(error.message || 'Ошибка входа в систему');
    }
  };

  /**
   * Функция выхода пользователя из системы
   * Очищает данные аутентификации и отключает WebSocket
   * @returns Promise с результатом выхода
   */
  const logout = async (): Promise<void> => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      // Игнорируем ошибки при выходе
    } finally {
      // Очищаем локальные данные независимо от результата запроса
      clearAuthTokens();
      disconnectSocket();
      setCurrentUser(null);
      setUserRole(null);
    }
  };

  /**
   * Обновление профиля пользователя
   * @param profileData - Новые данные профиля
   * @returns Promise с обновленными данными
   */
  const updateProfile = async (profileData: ProfileData): Promise<User> => {
    try {
      const response = await api.put<ApiResponse<User>>('/auth/profile', profileData);
      // API возвращает данные в формате { success: true, data: {...}, message: "..." }
      const updatedUser = (response.data?.data || response.data) as User;

      setUser(updatedUser);
      setCurrentUser(updatedUser);

      return updatedUser;
    } catch (error: any) {
      throw new Error(error.message || 'Ошибка обновления профиля');
    }
  };

  /**
   * Изменение пароля
   * @param currentPassword - Текущий пароль
   * @param newPassword - Новый пароль
   * @param confirmPassword - Подтверждение нового пароля
   * @returns Promise с результатом изменения
   */
  const changePassword = async (currentPassword: string, newPassword: string, confirmPassword: string): Promise<void> => {
    try {
      await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword
      });
    } catch (error: any) {
      throw new Error(error.message || 'Ошибка изменения пароля');
    }
  };

  /**
   * Получение актуальных данных пользователя с сервера
   * @returns Promise с данными пользователя
   */
  const refreshUserData = async (): Promise<User> => {
    try {
      const response = await api.get<ApiResponse<User>>('/auth/profile');
      // API возвращает данные в формате { success: true, data: {...}, message: "..." }
      const userData = (response.data?.data || response.data) as User;

      setUser(userData);
      setCurrentUser(userData);
      setUserRole(userData.role);

      return userData;
    } catch (error: any) {
      // Если токен недействителен, выходим из системы
      if (error.status === 401) {
        await logout();
      }
      throw error;
    }
  };

  // Эффект для проверки состояния аутентификации при загрузке
  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        if (isAuthenticated()) {
          // Если есть токен, получаем данные пользователя
          const userData = getUser();
          if (userData) {
            setCurrentUser(userData);
            setUserRole(userData.role);

            // Инициализируем WebSocket
            initSocket();

            // Обновляем данные пользователя с сервера
            try {
              await refreshUserData();
            } catch (error) {
              // Игнорируем ошибки обновления данных
            }
          }
        }
      } catch (error) {
        clearAuthTokens();
      } finally {
        setLoading(false);
      }
    };

    checkAuthStatus();
  }, []);

  const value: AuthContextType = {
    currentUser,
    userRole,
    loading,
    signup,
    login,
    logout,
    updateProfile,
    changePassword,
    refreshUserData,
    isAuthenticated: () => !!currentUser
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

