/**
 * Контекст для управления диалогами (подтверждение, уведомления)
 */

import React, { createContext, useContext, useState, ReactNode } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';

/**
 * Тип диалога
 */
export type DialogType = 'confirm' | 'alert' | 'success' | 'error';

/**
 * Интерфейс для состояния диалога
 */
interface DialogState {
  isOpen: boolean;
  title: string;
  message: string;
  type: DialogType;
  confirmText: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel?: () => void;
}

/**
 * Интерфейс для контекста диалогов
 */
interface DialogContextType {
  confirm: (message: string, title?: string) => Promise<boolean>;
  alert: (message: string, title?: string) => Promise<void>;
  success: (message: string, title?: string) => Promise<void>;
  error: (message: string, title?: string) => Promise<void>;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

/**
 * Хук для использования контекста диалогов
 * @returns Объект с методами для показа диалогов
 * @throws Если используется вне DialogProvider
 */
export const useDialog = (): DialogContextType => {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within DialogProvider');
  }
  return context;
};

/**
 * Интерфейс для провайдера
 */
interface DialogProviderProps {
  children: ReactNode;
}

/**
 * Провайдер контекста диалогов
 * @param children - Дочерние компоненты
 */
export const DialogProvider: React.FC<DialogProviderProps> = ({ children }) => {
  const [dialog, setDialog] = useState<DialogState>({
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
   * @param message - Текст сообщения
   * @param title - Заголовок (опционально)
   * @returns Promise с результатом (true если подтверждено, false если отменено)
   */
  const confirm = (message: string, title: string = 'Подтверждение'): Promise<boolean> => {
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
   * @param message - Текст сообщения
   * @param title - Заголовок (опционально)
   * @returns Promise
   */
  const alert = (message: string, title: string = 'Уведомление'): Promise<void> => {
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
   * @param message - Текст сообщения
   * @param title - Заголовок (опционально)
   * @returns Promise
   */
  const success = (message: string, title: string = 'Успешно'): Promise<void> => {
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
   * @param message - Текст сообщения
   * @param title - Заголовок (опционально)
   * @returns Promise
   */
  const error = (message: string, title: string = 'Ошибка'): Promise<void> => {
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

  const value: DialogContextType = {
    confirm,
    alert,
    success,
    error
  };

  return (
    <DialogContext.Provider value={value}>
      {children}
      <ConfirmDialog {...dialog} />
    </DialogContext.Provider>
  );
};

