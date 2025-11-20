import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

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
   * Создает аккаунт в Firebase Auth и сохраняет дополнительные данные в Firestore
   * @param {string} email - Email пользователя
   * @param {string} password - Пароль пользователя  
   * @param {Object} userData - Дополнительные данные пользователя (имя, телефон, роль, компания)
   * @returns {Object} Объект пользователя Firebase
   */
  const signup = async (email, password, userData) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    // Обновляем профиль пользователя
    await updateProfile(user, {
      displayName: userData.name
    });

    // Сохраняем дополнительные данные в Firestore
    await setDoc(doc(db, 'users', user.uid), {
      name: userData.name,
      email: userData.email,
      phone: userData.phone,
      role: userData.role, // 'manufacturer', 'customer', 'admin', 'tester_manufacturer', 'tester_customer'
      company: userData.company || '',
      createdAt: new Date().toISOString(),
      isVerified: userData.role === 'customer' ? true : false, // Заказчики сразу верифицированы
      hasActiveSubscription: userData.role === 'customer' ? true : false, // Заказчики имеют бесплатный доступ
      subscriptionEndDate: null,
      verificationStatus: userData.role === 'manufacturer' ? 'pending' : 'approved'
    });

    return user;
  };

  /**
   * Функция входа пользователя в систему
   * @param {string} email - Email пользователя
   * @param {string} password - Пароль пользователя
   * @returns {Promise} Promise с результатом входа
   */
  const login = (email, password) => {
    return signInWithEmailAndPassword(auth, email, password);
  };

  /**
   * Функция выхода пользователя из системы
   * Очищает данные аутентификации
   * @returns {Promise} Promise с результатом выхода
   */
  const logout = () => {
    return signOut(auth);
  };

  /**
   * Получение дополнительных данных пользователя из Firestore
   * Firebase Auth хранит только базовую информацию, остальное в Firestore
   * @param {string} uid - Уникальный идентификатор пользователя
   * @returns {Object|null} Данные пользователя или null если не найдены
   */
  const getUserData = async (uid) => {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (userDoc.exists()) {
      return userDoc.data();
    }
    return null;
  };

  // Эффект для отслеживания изменений состояния аутентификации
  useEffect(() => {
    /**
     * Подписка на изменения состояния аутентификации
     * Автоматически обновляет данные пользователя при входе/выходе
     */
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        // Если пользователь вошел в систему, получаем его данные из Firestore
        const userData = await getUserData(user.uid);
        setCurrentUser({ ...user, ...userData });
        setUserRole(userData?.role || null);
      } else {
        // Если пользователь вышел, очищаем состояние
        setCurrentUser(null);
        setUserRole(null);
      }
      setLoading(false);
    });

    // Отписываемся при размонтировании компонента
    return unsubscribe;
  }, []);

  const value = {
    currentUser,
    userRole,
    signup,
    login,
    logout,
    getUserData
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
