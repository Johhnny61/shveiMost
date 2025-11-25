/**
 * Компонент индикатора загрузки
 */

import React from 'react';
import { DialogType } from '../contexts/DialogContext';

/**
 * Интерфейс для пропсов LoadingSpinner
 */
interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  text?: string;
}

/**
 * Компонент индикатора загрузки
 * @param size - Размер спиннера
 * @param text - Текст под спиннером
 */
const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ size = 'lg', text = 'Загрузка...' }) => {
  const sizeClasses: Record<string, string> = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16'
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
      <div className={`${sizeClasses[size]} animate-spin`}>
        <div className="w-full h-full border-4 border-blue-200 border-t-blue-600 rounded-full"></div>
      </div>
      {text && (
        <p className="mt-4 text-gray-600 font-medium">{text}</p>
      )}
    </div>
  );
};

export default LoadingSpinner;

