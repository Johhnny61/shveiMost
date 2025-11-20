import React, { useState } from 'react';
import { generateSMSText, formatPhoneForSMS, copyPaymentLink } from '../utils/paymentUtils';
import { getSubscriptionPlans } from '../services/subscriptionService';

/**
 * Компонент для отправки SMS с платежными ссылками
 * Показывает готовый текст SMS который пользователь может скопировать и отправить себе
 */
const PaymentSMS = ({ 
  selectedPlan, 
  manufacturerName, 
  userPhone,
  onClose 
}) => {
  const [phone, setPhone] = useState(formatPhoneForSMS(userPhone || ''));
  const [copied, setCopied] = useState(false);
  
  const plans = getSubscriptionPlans();
  const plan = plans[selectedPlan];
  
  const smsText = generateSMSText(
    plan.price,
    plan.period,
    manufacturerName
  );

  /**
   * Копирует SMS текст в буфер обмена
   */
  const copySMSText = async () => {
    try {
      await navigator.clipboard.writeText(smsText);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (error) {
      console.error('Ошибка копирования SMS:', error);
      alert('❌ Не удалось скопировать текст');
    }
  };

  /**
   * Открывает SMS приложение с готовым текстом (на мобильных устройствах)
   */
  const openSMSApp = () => {
    const encodedText = encodeURIComponent(smsText);
    const encodedPhone = encodeURIComponent(phone);
    
    // Пытаемся открыть SMS приложение
    window.location.href = `sms:${encodedPhone}?body=${encodedText}`;
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-screen overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-xl font-semibold text-gray-900">
            📱 Отправить ссылки по SMS
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-6">
          {/* Информация о платеже */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <h3 className="font-semibold text-blue-900 mb-2">Детали оплаты</h3>
            <div className="text-sm text-blue-800">
              <p><strong>Компания:</strong> {manufacturerName}</p>
              <p><strong>Тариф:</strong> {plan.name}</p>
              <p><strong>Сумма:</strong> {plan.price.toLocaleString()} сом</p>
            </div>
          </div>

          {/* Поле для номера телефона */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Ваш номер телефона
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input-field"
              placeholder="+996 XXX XXX XXX"
            />
            <p className="text-xs text-gray-500 mt-1">
              На этот номер вы отправите себе SMS с ссылками для оплаты
            </p>
          </div>

          {/* Текст SMS */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Готовый текст SMS
            </label>
            <div className="bg-gray-50 border border-gray-300 rounded-lg p-4 max-h-48 overflow-y-auto">
              <pre className="text-sm text-gray-800 whitespace-pre-wrap font-mono">
                {smsText}
              </pre>
            </div>
          </div>

          {/* Кнопки действий */}
          <div className="space-y-3">
            <button
              onClick={copySMSText}
              className={`w-full flex items-center justify-center px-4 py-3 rounded-lg transition duration-200 ${
                copied 
                  ? 'bg-green-600 text-white' 
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              <span className="text-xl mr-2">
                {copied ? '✅' : '📋'}
              </span>
              {copied ? 'Скопировано!' : 'Скопировать текст SMS'}
            </button>

            <button
              onClick={openSMSApp}
              className="w-full flex items-center justify-center px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg transition duration-200"
            >
              <span className="text-xl mr-2">💬</span>
              Открыть SMS приложение
            </button>
          </div>

          {/* Инструкция */}
          <div className="mt-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex items-start">
              <span className="text-yellow-600 text-xl mr-3">💡</span>
              <div className="text-sm text-yellow-800">
                <p className="font-medium mb-1">Как использовать:</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Скопируйте готовый текст SMS</li>
                  <li>Отправьте его себе на телефон</li>
                  <li>Откройте SMS на телефоне</li>
                  <li>Нажмите на ссылку нужного банка</li>
                  <li>Подтвердите платеж в банковском приложении</li>
                </ol>
              </div>
            </div>
          </div>

          {/* Альтернативные способы */}
          <div className="mt-4">
            <details className="group">
              <summary className="flex cursor-pointer items-center text-sm text-gray-600 hover:text-gray-800">
                <span className="mr-2">🔗</span>
                Другие способы отправки ссылок
              </summary>
              <div className="mt-3 pl-6 text-sm text-gray-600 space-y-2">
                <p>• Отправьте через WhatsApp, Telegram или другой мессенджер</p>
                <p>• Сохраните в заметки телефона</p>
                <p>• Отправьте на email и откройте на телефоне</p>
                <p>• Используйте QR код (будет добавлен в следующей версии)</p>
              </div>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentSMS;
