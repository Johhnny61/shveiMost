import React, { createContext, useContext, useEffect, useState } from 'react';
import api, { 
  setAuthTokens, 
  clearAuthTokens, 
  setUser, 
  getUser, 
  isAuthenticated,
  initSocket,
  disconnectSocket
} from '../config/api';

// Создаем контекст для управления аутентификацией пользователей
const AuthContext = createContext();

/**
 * Хук для использования контекста аутентификации
 * Позволяет любому компоненту получить доступ к данным пользователя и функциям авторизации
 * @returns {Object} Объект с данными пользователя и методами аутентификации
 * @throws {Error} Если используется вне AuthProvider
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return context;
};

/**
 * Провайдер контекста аутентификации
 * Управляет состоянием пользователя и предоставляет методы для входа, регистрации и выхода
 * @param {Object} children - Дочерние компоненты
 */
export const AuthProvider = ({ children }) => {
  // Состояние текущего пользователя
  const [currentUser, setCurrentUser] = useState(null);
  // Роль пользователя (admin, manufacturer, customer, tester_*)
  const [userRole, setUserRole] = useState(null);
  // Состояние загрузки (показывается пока проверяется аутентификация)
  const [loading, setLoading] = useState(true);

  /**
   * Функция регистрации нового пользователя
   * Отправляет запрос на backend API для создания аккаунта
   * @param {string} email - Email пользователя
   * @param {string} password - Пароль пользователя  
   * @param {Object} userData - Дополнительные данные пользователя (имя, телефон, роль, компания)
   * @returns {Object} Данные пользователя
   */
  const signup = async (email, password, userData) => {
    try {
      const response = await api.post('/auth/register', {
        email,
        password,
        name: userData.name,
        phone: userData.phone,
        role: userData.role,
        company: userData.company || ''
      });

      // API возвращает данные в формате { success: true, data: { user: {...}, tokens: {...} }, message: "..." }
      const responseData = response.data.data || response.data;
      const { user, tokens } = responseData;

      // Сохраняем токены и данные пользователя
      setAuthTokens(tokens.accessToken, tokens.refreshToken);
      setUser(user);
      setCurrentUser(user);
      setUserRole(user.role);

      // Инициализируем WebSocket соединение
      initSocket();

      return user;
    } catch (error) {
      console.error('Ошибка регистрации:', error);
      throw new Error(error.message || 'Ошибка регистрации');
    }
  };

  /**
   * Функция входа пользователя в систему
   * @param {string} email - Email пользователя
   * @param {string} password - Пароль пользователя
   * @returns {Promise} Promise с результатом входа
   */
  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/login', {
        email,
        password
      });

      // API возвращает данные в формате { success: true, data: { user: {...}, tokens: {...} }, message: "..." }
      const responseData = response.data.data || response.data;
      const { user, tokens } = responseData;

      // Сохраняем токены и данные пользователя
      setAuthTokens(tokens.accessToken, tokens.refreshToken);
      setUser(user);
      setCurrentUser(user);
      setUserRole(user.role);

      // Инициализируем WebSocket соединение
      initSocket();

      return user;
    } catch (error) {
      console.error('Ошибка входа:', error);
      throw new Error(error.message || 'Ошибка входа в систему');
    }
  };

  /**
   * Функция выхода пользователя из системы
   * Очищает данные аутентификации и отключает WebSocket
   * @returns {Promise} Promise с результатом выхода
   */
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Ошибка выхода:', error);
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
   * @param {Object} profileData - Новые данные профиля
   * @returns {Promise} Promise с обновленными данными
   */
  const updateProfile = async (profileData) => {
    try {
      const response = await api.put('/auth/profile', profileData);
      // API возвращает данные в формате { success: true, data: {...}, message: "..." }
      const updatedUser = response.data.data || response.data;

      setUser(updatedUser);
      setCurrentUser(updatedUser);

      return updatedUser;
    } catch (error) {
      console.error('Ошибка обновления профиля:', error);
      throw new Error(error.message || 'Ошибка обновления профиля');
    }
  };

  /**
   * Изменение пароля
   * @param {string} currentPassword - Текущий пароль
   * @param {string} newPassword - Новый пароль
   * @returns {Promise} Promise с результатом изменения
   */
  const changePassword = async (currentPassword, newPassword, confirmPassword) => {
    try {
      await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword
      });
    } catch (error) {
      console.error('Ошибка изменения пароля:', error);
      throw new Error(error.message || 'Ошибка изменения пароля');
    }
  };

  /**
   * Получение актуальных данных пользователя с сервера
   * @returns {Promise} Promise с данными пользователя
   */
  const refreshUserData = async () => {
    try {
      const response = await api.get('/auth/profile');
      // API возвращает данные в формате { success: true, data: {...}, message: "..." }
      const userData = response.data.data || response.data;

      setUser(userData);
      setCurrentUser(userData);
      setUserRole(userData.role);

      return userData;
    } catch (error) {
      console.error('Ошибка обновления данных пользователя:', error);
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
              console.error('Не удалось обновить данные пользователя:', error);
            }
          }
        }
      } catch (error) {
        console.error('Ошибка проверки аутентификации:', error);
        clearAuthTokens();
      } finally {
        setLoading(false);
      }
    };

    checkAuthStatus();
  }, []);

  const value = {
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
