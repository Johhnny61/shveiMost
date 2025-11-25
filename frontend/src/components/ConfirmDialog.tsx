/**
 * Универсальный компонент кастомного диалога подтверждения
 * Заменяет стандартные browser alert() и confirm()
 */

import React from 'react';
import { DialogType } from '../contexts/DialogContext';

/**
 * Интерфейс для пропсов ConfirmDialog
 */
interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  type?: DialogType;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel?: () => void;
}

/**
 * Интерфейс для стилей диалога
 */
interface DialogStyles {
  bg: string;
  border: string;
  icon: string;
  button: string;
}

/**
 * Компонент диалога подтверждения
 */
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ 
  isOpen, 
  title, 
  message, 
  type = 'confirm',
  confirmText = 'Подтвердить', 
  cancelText = 'Отмена',
  onConfirm, 
  onCancel 
}) => {
  if (!isOpen) return null;

  /**
   * Получает иконку для типа диалога
   */
  const getIcon = (): string => {
    switch (type) {
      case 'success': return '✅';
      case 'error': return '❌';
      case 'alert': return '⚠️';
      case 'confirm': return '❓';
      default: return '💬';
    }
  };

  /**
   * Получает стили для типа диалога
   */
  const getStyles = (): DialogStyles => {
    switch (type) {
      case 'success':
        return {
          bg: 'bg-green-50',
          border: 'border-green-200',
          icon: 'text-green-600',
          button: 'btn-primary bg-green-600 hover:bg-green-700'
        };
      case 'error':
        return {
          bg: 'bg-red-50',
          border: 'border-red-200',
          icon: 'text-red-600',
          button: 'btn-primary bg-red-600 hover:bg-red-700'
        };
      case 'alert':
        return {
          bg: 'bg-yellow-50',
          border: 'border-yellow-200',
          icon: 'text-yellow-600',
          button: 'btn-primary bg-yellow-600 hover:bg-yellow-700'
        };
      default:
        return {
          bg: 'bg-blue-50',
          border: 'border-blue-200',
          icon: 'text-blue-600',
          button: 'btn-primary'
        };
    }
  };

  const styles = getStyles();

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
      <div className="bg-white rounded-lg max-w-md w-full shadow-2xl animate-fadeIn">
        {/* Иконка и заголовок */}
        <div className={`${styles.bg} ${styles.border} border-b px-6 py-4 rounded-t-lg`}>
          <div className="flex items-center">
            <span className={`text-4xl ${styles.icon} mr-3`}>
              {getIcon()}
            </span>
            <h3 className="text-xl font-semibold text-gray-900">
              {title}
            </h3>
          </div>
        </div>

        {/* Сообщение */}
        <div className="px-6 py-4">
          <p className="text-gray-700 whitespace-pre-line">
            {message}
          </p>
        </div>

        {/* Кнопки */}
        <div className="px-6 py-4 bg-gray-50 rounded-b-lg flex gap-3">
          {type === 'confirm' && onCancel && (
            <button
              onClick={onCancel}
              className="flex-1 btn-secondary"
            >
              {cancelText}
            </button>
          )}
          <button
            onClick={onConfirm}
            className={`flex-1 ${styles.button}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;

