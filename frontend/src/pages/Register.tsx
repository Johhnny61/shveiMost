/**
 * Компонент страницы регистрации новых пользователей
 * Двухэтапный процесс: 1) Выбор роли 2) Заполнение данных
 * Поддерживает роли: Заказчик (customer) и Производитель (manufacturer)
 */

import React, { useState, FormEvent, ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types';

/**
 * Интерфейс для данных формы регистрации
 */
interface RegisterFormData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  phone: string;
  company: string;
}

/**
 * Компонент страницы регистрации
 */
const Register: React.FC = () => {
  // Текущий шаг регистрации (1 - выбор роли, 2 - заполнение данных)
  const [step, setStep] = useState<number>(1);
  // Выбранная пользователем роль
  const [selectedRole, setSelectedRole] = useState<UserRole | ''>('');
  // Данные формы регистрации
  const [formData, setFormData] = useState<RegisterFormData>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    company: ''
  });
  // Состояние загрузки
  const [loading, setLoading] = useState<boolean>(false);
  // Сообщение об ошибке
  const [error, setError] = useState<string>('');
  
  const { signup } = useAuth();
  const navigate = useNavigate();

  /**
   * Обработчик изменения полей формы регистрации
   * @param e - Событие изменения input
   */
  const handleChange = (e: ChangeEvent<HTMLInputElement>): void => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  /**
   * Обработчик выбора роли пользователя
   * Сохраняет выбранную роль и переходит ко второму шагу
   * @param role - Выбранная роль ('customer' или 'manufacturer')
   */
  const handleRoleSelect = (role: UserRole): void => {
    setSelectedRole(role);
    setStep(2);
  };

  /**
   * Обработчик отправки формы регистрации
   * Валидирует данные, создает аккаунт и перенаправляет пользователя
   * @param e - Событие отправки формы
   */
  const handleSubmit = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Валидация
    if (formData.password !== formData.confirmPassword) {
      setError('Пароли не совпадают');
      setLoading(false);
      return;
    }

    if (formData.password.length < 6) {
      setError('Пароль должен содержать минимум 6 символов');
      setLoading(false);
      return;
    }

    if (!selectedRole) {
      setError('Выберите тип аккаунта');
      setLoading(false);
      return;
    }

    try {
      const userData = {
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        role: selectedRole as UserRole,
        company: formData.company
      };

      await signup(formData.email, formData.password, userData);
      navigate('/dashboard');
    } catch (error: any) {
      if (error.code === 'auth/email-already-in-use') {
        setError('Пользователь с таким email уже существует');
      } else if (error.code === 'auth/weak-password') {
        setError('Пароль слишком простой');
      } else {
        setError('Произошла ошибка при регистрации');
      }
    } finally {
      setLoading(false);
    }
  };

  if (step === 1) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-8">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-gray-900 mb-2">🧵 ШвейМост</h1>
            <h2 className="text-2xl font-semibold text-gray-700 mb-2">Выберите тип аккаунта</h2>
            <p className="text-gray-600">
              Кто вы на нашей платформе?
            </p>
          </div>

          <div className="space-y-4">
            <button
              onClick={() => handleRoleSelect('customer')}
              className="w-full p-6 bg-white border-2 border-gray-300 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition duration-200 text-left"
            >
              <div className="flex items-center">
                <div className="text-3xl mr-4">🛍️</div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Я Заказчик</h3>
                  <p className="text-gray-600">Размещаю заказы на пошив одежды</p>
                  <p className="text-sm text-green-600 mt-1">✓ Бесплатный доступ</p>
                </div>
              </div>
            </button>

            <button
              onClick={() => handleRoleSelect('manufacturer')}
              className="w-full p-6 bg-white border-2 border-gray-300 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition duration-200 text-left"
            >
              <div className="flex items-center">
                <div className="text-3xl mr-4">🏭</div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Я Производитель</h3>
                  <p className="text-gray-600">Швейный цех, выполняю заказы</p>
                  <p className="text-sm text-blue-600 mt-1">ℹ️ Требуется верификация и подписка</p>
                </div>
              </div>
            </button>
          </div>

          <div className="text-center">
            <Link 
              to="/login" 
              className="font-medium text-blue-600 hover:text-blue-500 transition duration-200"
            >
              ← Вернуться к входу
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">🧵 ШвейМост</h1>
          <h2 className="text-2xl font-semibold text-gray-700 mb-2">Регистрация</h2>
          <p className="text-gray-600">
            {selectedRole === 'customer' ? 'Аккаунт Заказчика' : 'Аккаунт Производителя'}
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                Имя и фамилия *
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                className="input-field"
                placeholder="Иван Иванов"
                value={formData.name}
                onChange={handleChange}
              />
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email адрес *
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                className="input-field"
                placeholder="example@email.com"
                value={formData.email}
                onChange={handleChange}
              />
            </div>

            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                Номер телефона *
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                className="input-field"
                placeholder="+996 XXX XXX XXX"
                value={formData.phone}
                onChange={handleChange}
              />
            </div>

            <div>
              <label htmlFor="company" className="block text-sm font-medium text-gray-700 mb-1">
                {selectedRole === 'customer' ? 'Название бренда/магазина' : 'Название цеха'}
                {selectedRole === 'manufacturer' ? ' *' : ' (опционально)'}
              </label>
              <input
                id="company"
                name="company"
                type="text"
                required={selectedRole === 'manufacturer'}
                className="input-field"
                placeholder={selectedRole === 'customer' ? 'Мой бренд' : 'Швейный цех "Качество"'}
                value={formData.company}
                onChange={handleChange}
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Пароль *
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                className="input-field"
                placeholder="Минимум 6 символов"
                value={formData.password}
                onChange={handleChange}
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                Подтвердите пароль *
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                className="input-field"
                placeholder="Повторите пароль"
                value={formData.confirmPassword}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="flex space-x-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex-1 btn-secondary"
            >
              ← Назад
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`flex-1 flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white 
                         ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} 
                         focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition duration-200`}
            >
              {loading ? 'Регистрация...' : 'Зарегистрироваться'}
            </button>
          </div>

          <div className="text-center">
            <span className="text-gray-600">
              Есть аккаунт?{' '}
              <Link 
                to="/login" 
                className="font-medium text-blue-600 hover:text-blue-500 transition duration-200"
              >
                Войти
              </Link>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Register;

