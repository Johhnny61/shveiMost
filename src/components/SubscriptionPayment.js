import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { submitPayment, getSubscriptionPlans } from '../services/subscriptionService';
import PaymentSMS from './PaymentSMS';
import { 
  SUPPORTED_BANKS, 
  generateQRCodeDataURL
} from '../utils/qrCodeGenerator';
import { formatPhoneForSMS } from '../utils/paymentUtils';

/**
 * Компонент оплаты подписки для производителей
 * Позволяет выбрать тариф, увидеть реквизиты для оплаты и загрузить чек
 */
const SubscriptionPayment = ({ onClose, onSuccess }) => {
  const { currentUser } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState('month');
  const [receiptFile, setReceiptFile] = useState(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(1); // 1: выбор тарифа, 2: выбор банка, 3: загрузка чека
  const [selectedBank, setSelectedBank] = useState('mbank');
  const [qrCodeImage, setQrCodeImage] = useState(null);
  const [qrCode, setQrCode] = useState('');
  const [paymentLink, setPaymentLink] = useState('');
  const [showSMSModal, setShowSMSModal] = useState(false);
  const [formData, setFormData] = useState({});

  const plans = getSubscriptionPlans();

  /**
   * Обработчик выбора файла чека
   */
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Проверяем тип файла
      if (!file.type.startsWith('image/')) {
        setError('Пожалуйста, загрузите изображение чека');
        return;
      }
      
      // Проверяем размер файла (максимум 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setError('Размер файла не должен превышать 10MB');
        return;
      }

      setReceiptFile(file);
      setError('');
    }
  };

  /**
   * Отправка заявки на подписку
   */
  const handleSubmit = async () => {
    if (!receiptFile) {
      setError('Пожалуйста, загрузите чек об оплате');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const paymentData = {
        manufacturerName: currentUser.company || currentUser.name,
        amount: plans[selectedPlan].price,
        period: plans[selectedPlan].period,
        paymentMethod: selectedBank ? SUPPORTED_BANKS.find(b => b.id === selectedBank)?.name : 'Неизвестно',
        paymentLink: paymentLink,
        phone: formatPhoneForSMS(currentUser.phone || ''),
        notes: notes.trim()
      };

      await submitPayment(currentUser.uid, paymentData, receiptFile);
      
      if (onSuccess) {
        onSuccess();
      }
      
      alert('✅ Заявка на подписку отправлена!\nОна будет рассмотрена в течение 24 часов.');
      onClose();
      
    } catch (error) {
      console.error('Ошибка отправки заявки:', error);
      setError('Ошибка отправки заявки: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Выбор банка для оплаты
   */
  const handleBankSelect = async (bankId) => {
    setSelectedBank(bankId);
    setPaymentLink('');
    setQrCode('');
    
    const bank = SUPPORTED_BANKS.find(b => b.id === bankId);
    if (!bank) return;

    const amount = plans[selectedPlan].price;
    const qrData = bank.generateQR(amount);
    
    // Сохраняем данные банка для последующего использования
    setFormData({
      ...formData,
      paymentMethod: bank.name,
      paymentLink: qrData.data
    });

    if (qrData.type === 'qr') {
      // Генерируем изображение QR кода для отображения
      const qrImage = await generateQRCodeDataURL(qrData.data);
      setQrCodeImage(qrImage);
      setQrCode(qrData.data); // Сохраняем текстовые данные QR
    } else {
      // Это ссылка (для M-Bank, Bakai Bank)
      setPaymentLink(qrData.data);
      setQrCodeImage(null);
      setQrCode('');
    }
  };

  /**
   * Переход к следующему шагу
   */
  const handleNextStep = () => {
    if (step === 1) {
      // Переход к выбору банка
      setStep(2);
      // Автоматически устанавливаем данные для выбранного банка
      handleBankSelect(selectedBank);
    } else if (step === 2) {
      // Переход к загрузке чека
      setStep(3);
    }
  };

  /**
   * Возврат к предыдущему шагу
   */
  const handlePrevStep = () => {
    if (step > 1) {
      setStep(step - 1);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl mx-4 max-h-screen overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">
            💳 Оформление подписки
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        {/* Индикатор шагов */}
        <div className="flex items-center justify-center mb-8">
          {[1, 2, 3].map((stepNumber) => (
            <React.Fragment key={stepNumber}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                step >= stepNumber 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-200 text-gray-600'
              }`}>
                {stepNumber}
              </div>
              {stepNumber < 3 && (
                <div className={`w-16 h-0.5 ${
                  step > stepNumber ? 'bg-blue-600' : 'bg-gray-200'
                }`}></div>
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Шаг 1: Выбор тарифа */}
        {step === 1 && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 text-center">
              Выберите тарифный план
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.entries(plans).map(([planId, plan]) => (
                <div
                  key={planId}
                  className={`border-2 rounded-lg p-6 cursor-pointer transition duration-200 ${
                    selectedPlan === planId
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => setSelectedPlan(planId)}
                >
                  <div className="text-center">
                    <div className="text-2xl mb-2">{plan.icon}</div>
                    <h4 className="text-lg font-semibold text-gray-900">
                      {plan.name}
                    </h4>
                    <div className="text-3xl font-bold text-blue-600 my-2">
                      {plan.price.toLocaleString()} сом
                    </div>
                    <p className="text-sm text-gray-600">{plan.description}</p>
                    
                    {plan.savings && (
                      <div className="mt-2 text-sm text-green-600 font-medium">
                        💰 Экономия: {plan.savings} сом
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            
            <div className="flex justify-end">
              <button
                onClick={handleNextStep}
                className="btn-primary"
              >
                Продолжить →
              </button>
            </div>
          </div>
        )}

        {/* Шаг 2: Выбор способа оплаты */}
        {step === 2 && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 text-center">
              Выберите способ оплаты
            </h3>
            
            {/* Информация о выбранном тарифе */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-blue-900">
                    {plans[selectedPlan].name}
                  </h4>
                  <p className="text-sm text-blue-700">
                    Сумма к оплате: {plans[selectedPlan].price.toLocaleString()} сом
                  </p>
                </div>
                <div className="text-2xl">
                  {plans[selectedPlan].icon}
                </div>
              </div>
            </div>

            {/* Выбор банка */}
            <div className="space-y-3">
              {SUPPORTED_BANKS.map((bank) => (
                <button
                  key={bank.id}
                  onClick={async () => {
                    setSelectedBank(bank.id);
                    
                    const amount = plans[selectedPlan].price;
                    const qrData = bank.generateQR(amount);
                    
                    if (qrData.type === 'qr') {
                      const qrImage = await generateQRCodeDataURL(qrData.data);
                      setQrCodeImage(qrImage);
                      setQrCode(qrData.data);
                    } else {
                      setPaymentLink(qrData.data);
                      setQrCodeImage(null);
                    }
                  }}
                  className={`w-full flex items-center p-4 border-2 rounded-lg transition duration-200 ${
                    selectedBank === bank.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <span className="text-2xl mr-3">{bank.logo}</span>
                  <div className="text-left">
                    <div className="font-medium text-gray-900">{bank.name}</div>
                    <div className="text-sm text-gray-500">
                      {bank.id === 'universal' ? 'QR код для любого банка' : 'Прямая ссылка на приложение'}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Отображение выбранного способа оплаты */}
            {selectedBank && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center">
                  <span className="text-green-600 text-xl mr-3">
                    {SUPPORTED_BANKS.find(b => b.id === selectedBank)?.logo}
                  </span>
                  <div>
                    <p className="font-medium text-green-900">
                      Способ оплаты: {SUPPORTED_BANKS.find(b => b.id === selectedBank)?.name}
                    </p>
                    <p className="text-sm text-green-700">
                      Сумма: {plans[selectedPlan].price.toLocaleString()} сом
                    </p>
                  </div>
                </div>

                {paymentLink && selectedBank !== 'universal' && (
                  <div className="space-y-3 mt-4">
                    <button
                      onClick={() => window.open(paymentLink, '_blank')}
                      className="w-full flex items-center justify-center px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg transition duration-200"
                    >
                      <span className="text-xl mr-2">📱</span>
                      Открыть приложение {SUPPORTED_BANKS.find(b => b.id === selectedBank)?.name}
                    </button>

                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(paymentLink);
                          alert('✅ Ссылка скопирована в буфер обмена!');
                        } catch (error) {
                          alert('❌ Не удалось скопировать ссылку');
                        }
                      }}
                      className="w-full flex items-center justify-center px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition duration-200"
                    >
                      <span className="text-xl mr-2">📋</span>
                      Скопировать ссылку
                    </button>
                  </div>
                )}
                
                {qrCodeImage && (
                  <div className="text-center mt-4">
                    <h5 className="font-medium text-green-900 mb-3">Сканируйте QR код в приложении банка:</h5>
                    <div className="inline-block bg-white p-4 rounded-lg border-2 border-green-300 shadow-lg">
                      <img 
                        src={qrCodeImage} 
                        alt="QR код для оплаты" 
                        className="w-48 h-48 mx-auto"
                      />
                    </div>
                    <p className="text-sm text-green-700 mt-3">
                      Откройте приложение любого банка и отсканируйте этот QR код
                    </p>
                  </div>
                )}
              </div>
            )}
            
            <div className="flex justify-between">
              <button
                onClick={handlePrevStep}
                className="btn-secondary"
              >
                ← Назад
              </button>
              <button
                onClick={handleNextStep}
                className="btn-primary"
              >
                Продолжить →
              </button>
            </div>
          </div>
        )}

        {/* Шаг 3: Загрузка чека */}
        {step === 3 && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 text-center">
              Загрузите чек об оплате
            </h3>
            
            {/* Информация об оплате */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
              <div className="flex items-center">
                <span className="text-blue-600 text-xl mr-3">
                  {SUPPORTED_BANKS.find(b => b.id === selectedBank)?.logo}
                </span>
                <div>
                  <p className="font-medium text-blue-900">
                    Способ оплаты: {SUPPORTED_BANKS.find(b => b.id === selectedBank)?.name}
                  </p>
                  <p className="text-sm text-blue-700">
                    Сумма: {plans[selectedPlan].price.toLocaleString()} сом
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {/* Загрузка файла */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Чек об оплате *
                </label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                    id="receipt-upload"
                  />
                  <label
                    htmlFor="receipt-upload"
                    className="cursor-pointer"
                  >
                    {receiptFile ? (
                      <div className="space-y-2">
                        <div className="text-green-600 text-4xl">✅</div>
                        <p className="text-sm font-medium text-green-700">
                          Файл загружен: {receiptFile.name}
                        </p>
                        <p className="text-xs text-green-600">
                          Размер: {(receiptFile.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-gray-400 text-4xl">📷</div>
                        <p className="text-sm font-medium text-gray-700">
                          Нажмите для загрузки чека
                        </p>
                        <p className="text-xs text-gray-500">
                          Поддерживаются: JPG, PNG (до 10MB)
                        </p>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              {/* Комментарий */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Комментарий (опционально)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows={3}
                  placeholder="Дополнительная информация об оплате..."
                />
              </div>
            </div>
            
            <div className="flex justify-between">
              <button
                onClick={handlePrevStep}
                className="btn-secondary"
                disabled={loading}
              >
                ← Назад
              </button>
              <button
                onClick={handleSubmit}
                disabled={loading || !receiptFile}
                className="btn-primary"
              >
                {loading ? '⏳ Отправляем...' : '📤 Отправить заявку'}
              </button>
            </div>
          </div>
        )}

        {/* SMS Modal */}
        {showSMSModal && (
          <PaymentSMS
            onClose={() => setShowSMSModal(false)}
            bank={selectedBank}
            amount={plans[selectedPlan].price}
          />
        )}
      </div>
    </div>
  );
};

export default SubscriptionPayment;
