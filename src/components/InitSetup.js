import React, { useState } from 'react';
import { initializeTestUsers, createTestAdmin } from '../utils/initAdmin';

/**
 * Компонент для инициальной настройки приложения
 * Позволяет создать тестовых пользователей для демонстрации
 * ВАЖНО: Использовать только в режиме разработки!
 * Удалить из продакшн версии!
 */
const InitSetup = () => {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [showSetup, setShowSetup] = useState(false);

  /**
   * Создает всех тестовых пользователей
   */
  const handleInitializeAll = async () => {
    setLoading(true);
    setResults(null);
    
    try {
      const initResults = await initializeTestUsers();
      setResults(initResults);
    } catch (error) {
      console.error('Ошибка инициализации:', error);
      setResults({ error: error.message });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Создает только администратора
   */
  const handleCreateAdmin = async () => {
    setLoading(true);
    setResults(null);

    try {
      const adminResult = await createTestAdmin();
      setResults({ admin: adminResult });
    } catch (error) {
      console.error('Ошибка создания админа:', error);
      setResults({ error: error.message });
    } finally {
      setLoading(false);
    }
  };

  if (!showSetup) {
    return (
      <div className="fixed bottom-4 right-4">
        <button
          onClick={() => setShowSetup(true)}
          className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg shadow-lg transition duration-200"
        >
          🔧 Настройка
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full mx-4">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            🔧 Инициализация ШвейМост
          </h3>
          <button
            onClick={() => setShowSetup(false)}
            className="text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        </div>

        <div className="mb-6">
          <p className="text-sm text-gray-600 mb-4">
            Создайте тестовых пользователей для демонстрации платформы:
          </p>
          
          <div className="space-y-2 text-sm">
            <div className="flex items-center">
              <span className="w-4 h-4 bg-red-100 text-red-800 rounded-full text-xs flex items-center justify-center mr-2">👑</span>
              <span>Администратор: admin@shveimost.kg</span>
            </div>
            <div className="flex items-center">
              <span className="w-4 h-4 bg-green-100 text-green-800 rounded-full text-xs flex items-center justify-center mr-2">🛍️</span>
              <span>Заказчик: customer@test.kg</span>
            </div>
            <div className="flex items-center">
              <span className="w-4 h-4 bg-blue-100 text-blue-800 rounded-full text-xs flex items-center justify-center mr-2">🏭</span>
              <span>Производитель: manufacturer@test.kg</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <button
            onClick={handleCreateAdmin}
            disabled={loading}
            className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white py-2 px-4 rounded-lg transition duration-200"
          >
            {loading ? 'Создание...' : '👑 Создать только Админа'}
          </button>

          <button
            onClick={handleInitializeAll}
            disabled={loading}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white py-2 px-4 rounded-lg transition duration-200"
          >
            {loading ? 'Создание...' : '🚀 Создать всех тестовых пользователей'}
          </button>
        </div>

        {/* Результаты */}
        {results && (
          <div className="mt-4 p-3 bg-gray-50 rounded-lg">
            <h4 className="font-medium text-gray-900 mb-2">Результаты:</h4>
            
            {results.error ? (
              <div className="text-red-600 text-sm">
                ❌ Ошибка: {results.error}
              </div>
            ) : (
              <div className="space-y-1 text-sm">
                {results.admin && (
                  <div className={`flex items-center ${results.admin.success ? 'text-green-600' : 'text-red-600'}`}>
                    <span className="mr-2">{results.admin.success ? '✅' : '❌'}</span>
                    <span>Администратор: {results.admin.message || 'Создан'}</span>
                  </div>
                )}
                
                {results.customer && (
                  <div className={`flex items-center ${results.customer.success ? 'text-green-600' : 'text-red-600'}`}>
                    <span className="mr-2">{results.customer.success ? '✅' : '❌'}</span>
                    <span>Заказчик: {results.customer.success ? 'Создан' : results.customer.message}</span>
                  </div>
                )}
                
                {results.manufacturer && (
                  <div className={`flex items-center ${results.manufacturer.success ? 'text-green-600' : 'text-red-600'}`}>
                    <span className="mr-2">{results.manufacturer.success ? '✅' : '❌'}</span>
                    <span>Производитель: {results.manufacturer.success ? 'Создан' : results.manufacturer.message}</span>
                  </div>
                )}
              </div>
            )}

            {results.admin?.credentials && (
              <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded text-xs">
                <p className="font-medium text-yellow-800">Данные для входа:</p>
                <p>Email: {results.admin.credentials.email}</p>
                <p>Password: {results.admin.credentials.password}</p>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded">
          <p className="text-xs text-orange-800">
            ⚠️ <strong>Важно:</strong> Удалите этот компонент перед продакшн релизом!
          </p>
        </div>
      </div>
    </div>
  );
};

export default InitSetup;
