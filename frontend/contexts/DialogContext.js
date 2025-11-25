import React, { createContext, useContext, useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';

const DialogContext = createContext();

export const useDialog = () => {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within DialogProvider');
  }
  return context;
};

export const DialogProvider = ({ children }) => {
  const [dialog, setDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'confirm',
    confirmText: 'OK',
    cancelText: 'Отмена',
    onConfirm: () => {},
    onCancel: () => {}
  });

  /**
   * Показать диалог подтверждения
   * @param {string} message - Текст сообщения
   * @param {string} title - Заголовок (опционально)
   * @returns {Promise<boolean>} true если подтверждено, false если отменено
   */
  const confirm = (message, title = 'Подтверждение') => {
    return new Promise((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'confirm',
        confirmText: 'Подтвердить',
        cancelText: 'Отмена',
        onConfirm: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve(true);
        },
        onCancel: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve(false);
        }
      });
    });
  };

  /**
   * Показать информационное сообщение
   * @param {string} message - Текст сообщения
   * @param {string} title - Заголовок (опционально)
   */
  const alert = (message, title = 'Уведомление') => {
    return new Promise((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'alert',
        confirmText: 'OK',
        onConfirm: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve();
        }
      });
    });
  };

  /**
   * Показать сообщение об успехе
   * @param {string} message - Текст сообщения
   * @param {string} title - Заголовок (опционально)
   */
  const success = (message, title = 'Успешно') => {
    return new Promise((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'success',
        confirmText: 'OK',
        onConfirm: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve();
        }
      });
    });
  };

  /**
   * Показать сообщение об ошибке
   * @param {string} message - Текст сообщения
   * @param {string} title - Заголовок (опционально)
   */
  const error = (message, title = 'Ошибка') => {
    return new Promise((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'error',
        confirmText: 'OK',
        onConfirm: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve();
        }
      });
    });
  };

  return (
    <DialogContext.Provider value={{ confirm, alert, success, error }}>
      {children}
      <ConfirmDialog {...dialog} />
    </DialogContext.Provider>
  );
};
