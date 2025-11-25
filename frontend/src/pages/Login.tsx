/**
 * Компонент страницы входа в систему
 * Позволяет пользователям войти с помощью email и пароля
 * После успешного входа перенаправляет в личный кабинет
 */

import React, { useState, FormEvent, ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

/**
 * Интерфейс для данных формы входа
 */
interface LoginFormData {
  email: string;
  password: string;
}

/**
 * Компонент страницы входа
 */
const Login: React.FC = () => {
  // Состояние формы входа
  const [formData, setFormData] = useState<LoginFormData>({
    email: '',
    password: ''
  });
  // Состояние загрузки для блокировки кнопки во время запроса
  const [loading, setLoading] = useState<boolean>(false);
  // Состояние ошибки для отображения пользователю
  const [error, setError] = useState<string>('');
  
  const { login } = useAuth();
  const navigate = useNavigate();

  /**
   * Обработчик изменения полей формы
   * Обновляет состояние формы при вводе пользователя
   * @param e - Событие изменения input
   */
  const handleChange = (e: ChangeEvent<HTMLInputElement>): void => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  /**
   * Обработчик отправки формы входа
   * Выполняет вход через API и обрабатывает ошибки
   * @param e - Событие отправки формы
   */
  const handleSubmit = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await login(formData.email, formData.password);
      navigate('/dashboard');
    } catch (error: any) {
      setError('Неправильный email или пароль');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">🧵 ШвейМост</h1>
          <h2 className="text-2xl font-semibold text-gray-700 mb-2">Вход в систему</h2>
          <p className="text-gray-600">
            Платформа для швейных заказов в Кыргызстане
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
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email адрес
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
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Пароль
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                className="input-field"
                placeholder="Введите пароль"
                value={formData.password}
                onChange={handleChange}
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className={`w-full flex justify-center items-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white 
                         ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} 
                         focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition duration-200`}
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-3 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                  Вход в систему...
                </>
              ) : (
                'Войти'
              )}
            </button>
          </div>

          <div className="text-center">
            <span className="text-gray-600">
              Нет аккаунта?{' '}
              <Link 
                to="/register" 
                className="font-medium text-blue-600 hover:text-blue-500 transition duration-200"
              >
                Зарегистрироваться
              </Link>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Login;

