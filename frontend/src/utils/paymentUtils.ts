/**
 * Утилиты для генерации ссылок на банковские приложения
 * Поддерживает M-Bank и Bakai Bank для оплаты подписок
 */

/**
 * Генерирует ссылку для оплаты через M-Bank
 * Подставляет сумму в готовую ссылку QR кода
 * @param amount - Сумма к оплате в сомах
 * @returns Ссылка для M-Bank приложения
 */
export const generateMBankLink = (amount: number): string => {
  // Базовая ссылка M-Bank с суммой 1111 сом
  const baseLink = "https://app.mbank.kg/qr/#00020101021132500012c2c.mbank.kg010202101299655099770912021113021152049999530341754061111006304a0ed";
  
  // Заменяем сумму 1111 на нужную сумму
  const linkWithAmount = baseLink.replace("4061111", `406${amount}`);
  
  return linkWithAmount;
};

/**
 * Возвращает универсальную ссылку для Bakai Bank
 * @returns Ссылка для Bakai Bank приложения  
 */
export const getBakaiBankLink = (): string => {
  return "https://bakai.app/#00020101021132460011qr.bakai.kg010131016124207010974127513021233120008BAKAIAPP5204653853034175912Zhediger%20ZH.6304D972";
};

/**
 * Генерирует текст SMS для отправки пользователю с ссылками на оплату
 * @param amount - Сумма к оплате
 * @param period - Период подписки ('month' или 'quarter')
 * @param manufacturerName - Название производителя
 * @returns Текст SMS сообщения
 */
export const generateSMSText = (amount: number, period: 'month' | 'quarter', manufacturerName: string): string => {
  const periodText = period === 'month' ? 'месячная' : 'квартальная';
  const mbankLink = generateMBankLink(amount);
  const bakaiLink = getBakaiBankLink();
  
  return `🧵 ШвейМост - Оплата подписки

${manufacturerName}
${periodText} подписка: ${amount.toLocaleString()} сом

Выберите банк для оплаты:

📱 M-Bank: ${mbankLink}

🏦 Bakai Bank: ${bakaiLink}

После оплаты загрузите чек в приложении ШвейМост.

Поддержка: +996 XXX XXX XXX`;
};

/**
 * Проверяет поддержку банковского приложения на устройстве
 * @param bankType - Тип банка ('mbank' или 'bakai')
 * @returns Поддерживается ли приложение
 */
export const isBankAppSupported = (bankType: 'mbank' | 'bakai'): boolean => {
  // Проверяем user agent для определения типа устройства
  const userAgent = navigator.userAgent.toLowerCase();
  const isMobile = /android|iphone|ipad|ipod|mobile/.test(userAgent);
  
  if (!isMobile) {
    return false; // Банковские приложения работают только на мобильных
  }
  
  // Для более точной проверки можно добавить логику определения
  // установленных приложений, но это ограничено в веб-браузерах
  return true;
};

/**
 * Открывает банковское приложение или показывает инструкцию
 * @param link - Ссылка на банковское приложение
 * @param bankName - Название банка для отображения
 */
export const openBankApp = (link: string, bankName: string): void => {
  const userAgent = navigator.userAgent.toLowerCase();
  const isMobile = /android|iphone|ipad|ipod|mobile/.test(userAgent);
  
  if (isMobile) {
    // На мобильном устройстве пытаемся открыть приложение
    window.location.href = link;
  } else {
    // На десктопе показываем QR код или инструкцию
    alert(`Для оплаты через ${bankName} откройте эту ссылку на мобильном устройстве или отсканируйте QR код в приложении банка.`);
  }
};

/**
 * Генерирует данные для QR кода (для десктопной версии)
 * @param link - Ссылка для QR кода
 * @returns Данные для генерации QR кода
 */
export const generateQRData = (link: string): string => {
  return link;
};

/**
 * Копирует ссылку в буфер обмена
 * @param link - Ссылка для копирования
 * @param bankName - Название банка
 * @returns Успешность копирования
 */
export const copyPaymentLink = async (link: string, bankName: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch (error) {
    console.error('Ошибка копирования ссылки:', error);
    
    // Fallback для старых браузеров
    const textArea = document.createElement('textarea');
    textArea.value = link;
    document.body.appendChild(textArea);
    textArea.select();
    
    try {
      document.execCommand('copy');
      document.body.removeChild(textArea);
      return true;
    } catch (fallbackError) {
      document.body.removeChild(textArea);
      return false;
    }
  }
};

/**
 * Интерфейс для банка
 */
export interface Bank {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string;
}

/**
 * Определяет подходящие банки для пользователя
 * Можно расширить логикой определения региона, языка и т.д.
 * @returns Список доступных банков
 */
export const getAvailableBanks = (): Bank[] => {
  return [
    {
      id: 'mbank',
      name: 'M-Bank',
      icon: '📱',
      color: 'bg-blue-500',
      description: 'Быстрая оплата через M-Bank приложение'
    },
    {
      id: 'bakai',
      name: 'Bakai Bank', 
      icon: '🏦',
      color: 'bg-green-500',
      description: 'Оплата через Bakai Bank приложение'
    }
  ];
};

/**
 * Форматирует номер телефона для SMS
 * @param phone - Номер телефона
 * @returns Отформатированный номер
 */
export const formatPhoneForSMS = (phone: string): string => {
  // Убираем все символы кроме цифр
  let cleaned = phone.replace(/\D/g, '');
  
  // Добавляем код страны если его нет
  if (cleaned.length === 9 && !cleaned.startsWith('996')) {
    cleaned = '996' + cleaned;
  }
  
  // Форматируем как +996 XXX XXX XXX
  if (cleaned.length === 12 && cleaned.startsWith('996')) {
    return `+${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6, 9)} ${cleaned.slice(9)}`;
  }
  
  return phone; // Возвращаем исходный если не удалось отформатировать
};

