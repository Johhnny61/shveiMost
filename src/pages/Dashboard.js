import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../contexts/DialogContext';
import { useNavigate } from 'react-router-dom';

// Импорт специализированных дашбордов для каждой роли
import CustomerDashboard from '../components/CustomerDashboard';
import ManufacturerDashboard from '../components/ManufacturerDashboard';
import AdminDashboard from '../components/AdminDashboard';
import ChatNotifications, { ChatNotificationsList } from '../components/ChatNotifications';

/**
 * Главная страница приложения после входа в систему
 * Определяет какой дашборд показать в зависимости от роли пользователя:
 * - admin: Панель администратора с управлением всей платформой
 * - manufacturer/tester_manufacturer: Панель производителя с заказами и верификацией
 * - customer/tester_customer: Панель заказчика с созданием и отслеживанием заказов
 */
const Dashboard = () => {
  const { currentUser, userRole, logout } = useAuth();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);

  const { confirm } = useDialog();

  /**
   * Обработчик выхода из системы
   * Очищает данные аутентификации и перенаправляет на страницу входа
   */
  const handleLogout = async () => {
    const confirmed = await confirm(
      'Вы уверены, что хотите выйти из аккаунта?',
      'Подтверждение выхода'
    );
    
    if (!confirmed) return;
    
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Ошибка выхода:', error);
    }
  };

  /**
   * Функция выбора компонента дашборда на основе роли пользователя
   * Возвращает соответствующий компонент или сообщение об ошибке
   * @returns {JSX.Element} Компонент дашборда для текущей роли
   */
  const renderDashboard = () => {
    switch (userRole) {
      case 'admin':
        return <AdminDashboard />;
      case 'manufacturer':
      case 'tester_manufacturer':
        return <ManufacturerDashboard />;
      case 'customer':
      case 'tester_customer':
        return <CustomerDashboard />;
      default:
        return (
          <div className="text-center py-12">
            <h2 className="text-2xl font-semibold text-gray-800 mb-4">
              Неизвестная роль пользователя
            </h2>
            <p className="text-gray-600 mb-4">
              Обратитесь к администратору для исправления роли
            </p>
            <button onClick={handleLogout} className="btn-primary">
              Выйти
            </button>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center flex-shrink-0">
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900">🧵 ШвейМост</h1>
              <span className="hidden sm:inline ml-4 text-xs sm:text-sm text-gray-500">
                {userRole === 'admin' && '(Администратор)'}
                {userRole === 'manufacturer' && '(Производитель)'}
                {userRole === 'customer' && '(Заказчик)'}
                {userRole === 'tester_manufacturer' && '(Тестер - Производитель)'}
                {userRole === 'tester_customer' && '(Тестер - Заказчик)'}
              </span>
            </div>
            
            <div className="flex items-center space-x-2 sm:space-x-4">
              {/* Уведомления о чате (только для заказчиков и производителей) */}
              {(userRole === 'customer' || userRole === 'manufacturer' || 
                userRole === 'tester_customer' || userRole === 'tester_manufacturer') && (
                <div className="relative">
                  <button
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="relative p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition duration-200"
                    title="Сообщения"
                  >
                    💬
                    <ChatNotifications />
                  </button>

                  {/* Dropdown с уведомлениями */}
                  {showNotifications && (
                    <div className="absolute right-0 top-12 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
                      <ChatNotificationsList
                        onMessageClick={(message) => {
                          // TODO: Открыть чат с этим заказом
                          console.log('Открыть чат для сообщения:', message);
                        }}
                        onClose={() => setShowNotifications(false)}
                      />
                    </div>
                  )}
                </div>
              )}

              <span className="hidden md:inline text-xs sm:text-sm text-gray-700 truncate max-w-xs">
                Добро пожаловать, {currentUser?.name || currentUser?.displayName}!
              </span>
              <button
                onClick={handleLogout}
                className="text-xs sm:text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 px-2 sm:px-3 py-1 sm:py-2 rounded-lg transition duration-200"
              >
                Выйти
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {renderDashboard()}
      </main>
    </div>
  );
};

export default Dashboard;
