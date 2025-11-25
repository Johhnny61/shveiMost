/**
 * Модальное окно чата
 * Открывается поверх основного интерфейса для общения по заказу
 */

import React, { useEffect } from 'react';
import ChatComponent from './ChatComponent';
import { Order } from '../types';

/**
 * Интерфейс для пропсов ChatModal
 */
interface ChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  orderData?: Order | null;
}

/**
 * Компонент модального окна чата
 */
const ChatModal: React.FC<ChatModalProps> = ({ isOpen, onClose, orderId, orderData }) => {
  // Блокируем скролл страницы когда чат открыт
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }

    // Cleanup при размонтировании
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  // Закрытие по ESC
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[9999] overflow-hidden">
      {/* Overlay */}
      <div 
        className="absolute inset-0 bg-black bg-opacity-50 transition-opacity"
        onClick={onClose}
      />
      
      {/* Modal Container */}
      <div className="relative flex items-center justify-center min-h-screen p-4">
        <div 
          className="relative bg-white rounded-lg shadow-2xl w-full max-w-4xl h-[80vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Заголовок модального окна */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gray-50">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                💬 Чат по заказу
              </h2>
              <p className="text-sm text-gray-600">
                {orderData?.title}
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 text-2xl p-1 rounded-full hover:bg-gray-200 transition duration-200"
              title="Закрыть чат (ESC)"
            >
              ×
            </button>
          </div>

          {/* Чат */}
          <div className="h-full">
            <ChatComponent 
              orderId={orderId}
              orderData={orderData}
              onClose={onClose}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatModal;

