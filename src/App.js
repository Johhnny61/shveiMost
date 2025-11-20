import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DialogProvider } from './contexts/DialogContext';

// Импорт основных страниц приложения
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import LoadingSpinner from './components/LoadingSpinner';
import InitSetup from './components/InitSetup';
import MessengerPage from './components/MessengerPage';
import OrderPage from './components/OrderPage';

/**
 * Главный компонент приложения ШвейМост
 * Настраивает провайдер аутентификации и маршрутизацию
 * Структура: AuthProvider -> DialogProvider -> Router -> Routes
 */
function App() {
  return (
    <AuthProvider>
      <DialogProvider>
        <Router>
          <div className="min-h-screen bg-gray-50">
            <AppRoutes />
            <InitSetup />
          </div>
        </Router>
      </DialogProvider>
    </AuthProvider>
  );
}

/**
 * Компонент маршрутизации приложения
 * Управляет доступом к страницам в зависимости от статуса аутентификации
 * Публичные страницы: /login, /register
 * Защищенные страницы: /dashboard (требует аутентификации)
 */
function AppRoutes() {
  const { currentUser, userRole } = useAuth();

  // Показываем загрузку пока проверяется аутентификация пользователя
  if (currentUser === undefined) {
    return <LoadingSpinner />;
  }

  return (
    <Routes>
      {/* Публичные роуты */}
      <Route 
        path="/login" 
        element={currentUser ? <Navigate to="/dashboard" /> : <Login />} 
      />
      <Route 
        path="/register" 
        element={currentUser ? <Navigate to="/dashboard" /> : <Register />} 
      />
      
      {/* Защищенные роуты */}
      <Route 
        path="/dashboard" 
        element={currentUser ? <Dashboard /> : <Navigate to="/login" />} 
      />
      <Route 
        path="/messenger" 
        element={currentUser ? <MessengerPage /> : <Navigate to="/login" />} 
      />
      <Route 
        path="/order/:orderId" 
        element={currentUser ? <OrderPage /> : <Navigate to="/login" />} 
      />
      
      {/* Редирект на главную страницу */}
      <Route 
        path="/" 
        element={
          currentUser ? 
            <Navigate to="/dashboard" /> : 
            <Navigate to="/login" />
        } 
      />
      
      {/* 404 страница */}
      <Route 
        path="*" 
        element={
          <div className="flex items-center justify-center min-h-screen">
            <div className="text-center">
              <h1 className="text-4xl font-bold text-gray-800 mb-4">404</h1>
              <p className="text-gray-600 mb-4">Страница не найдена</p>
              <button 
                onClick={() => window.history.back()}
                className="btn-primary"
              >
                Вернуться назад
              </button>
            </div>
          </div>
        } 
      />
    </Routes>
  );
}

export default App;
