/**
 * Скрипт для запуска ngrok туннеля
 * Файловая структура:
 * - Подключается к локальному серверу на порту из переменной окружения PORT или 5000
 * - Создает публичный URL для доступа к локальному серверу
 * - Выводит публичный URL в консоль
 */

import ngrok from 'ngrok';
import dotenv from 'dotenv';

// Загрузка переменных окружения
dotenv.config();

/**
 * Запуск ngrok туннеля
 */
const startNgrok = async () => {
  try {
    const port = parseInt(process.env.PORT || 5000, 10);
    
    console.log('🚇 Запуск ngrok туннеля...');
    console.log(`📡 Подключение к локальному порту: ${port}`);
    
    // Установка токена авторизации (обязательно для ngrok 5.0+)
    if (!process.env.NGROK_AUTH_TOKEN) {
      console.error('❌ Ошибка: NGROK_AUTH_TOKEN не установлен в .env файле');
      console.log('\n💡 Получите бесплатный токен:');
      console.log('   1. Зарегистрируйтесь на https://dashboard.ngrok.com');
      console.log('   2. Перейдите в раздел "Your Authtoken"');
      console.log('   3. Добавьте токен в .env файл: NGROK_AUTH_TOKEN=ваш_токен');
      process.exit(1);
    }
    
    console.log('🔑 Установка токена авторизации...');
    await ngrok.authtoken(process.env.NGROK_AUTH_TOKEN);
    
    // Запуск туннеля - можно передать порт напрямую или объект с опциями
    // Согласно документации, addr может быть числом порта
    const url = await ngrok.connect({
      addr: port,
    });
    
    console.log('✅ Ngrok туннель успешно создан!');
    console.log(`🌍 Публичный URL: ${url}`);
    console.log(`📋 API доступен по адресу: ${url}/api`);
    console.log('⚠️  Для остановки нажмите Ctrl+C');
    
    // Обработка завершения процесса
    process.on('SIGINT', async () => {
      console.log('\n🛑 Остановка ngrok туннеля...');
      await ngrok.disconnect();
      await ngrok.kill();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('❌ Ошибка при запуске ngrok:', error.message);
    console.log('\n💡 Подсказки:');
    console.log('   - Убедитесь, что локальный сервер запущен');
    console.log('   - Для стабильных URL зарегистрируйтесь на https://ngrok.com и добавьте NGROK_AUTH_TOKEN в .env');
    process.exit(1);
  }
};

// Запуск
startNgrok();

