/**
 * Скрипт для запуска ngrok туннеля
 * Файловая структура:
 * - Подключается к локальному серверу на порту из переменной окружения PORT или 5000
 * - Создает публичный URL для доступа к локальному серверу
 * - Выводит публичный URL в консоль
 */

import ngrok from 'ngrok';
import dotenv from 'dotenv';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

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
    
    console.log('🔑 Использование токена авторизации...');
    
    // Остановка всех процессов ngrok через системную команду
    try {
      console.log('🧹 Очистка существующих процессов ngrok...');
      // Для macOS и Linux
      try {
        await execAsync('pkill -f ngrok || true');
      } catch (e) {
        // Игнорируем ошибки
      }
      // Дополнительная очистка через API ngrok
      try {
        await ngrok.disconnect();
        await ngrok.kill();
      } catch (e) {
        // Игнорируем ошибки
      }
      // Задержка для завершения остановки
      await new Promise(resolve => setTimeout(resolve, 1500));
    } catch (e) {
      // Игнорируем ошибки
    }
    
    // Установка токена авторизации
    await ngrok.authtoken(process.env.NGROK_AUTH_TOKEN);
    
    // Запуск туннеля - передаем порт напрямую
    const url = await ngrok.connect(port);
    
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
    if (error.body) {
      console.error('Детали ошибки:', JSON.stringify(error.body, null, 2));
    }
    console.log('\n💡 Подсказки:');
    if (error.body && error.body.details && error.body.details.err && error.body.details.err.includes('already exists')) {
      console.log('   - Обнаружен существующий туннель. Попробуйте запустить скрипт снова.');
      console.log('   - Или выполните: npm run ngrok (скрипт автоматически очистит старые туннели)');
    } else {
      console.log('   - Убедитесь, что локальный сервер запущен на порту', parseInt(process.env.PORT || 5000, 10));
      console.log('   - Проверьте, что NGROK_AUTH_TOKEN в .env файле корректен');
      console.log('   - Получите новый токен на https://dashboard.ngrok.com/get-started/your-authtoken');
      console.log('   - Убедитесь, что токен не содержит лишних пробелов или символов');
    }
    process.exit(1);
  }
};

// Запуск
startNgrok();

