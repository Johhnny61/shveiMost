import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

/**
 * Утилита для создания тестового администратора
 * Используется только для инициализации проекта
 * ВАЖНО: Удалить после создания основного админа в продакшене!
 */

/**
 * Создает тестового администратора с предустановленными данными
 * Email: admin@shveimost.kg
 * Password: Admin123!
 * 
 * @returns {Promise<Object>} Результат создания админа
 */
export const createTestAdmin = async () => {
  try {
    const adminData = {
      email: 'admin@shveimost.kg',
      password: 'Admin123!',
      name: 'Администратор ШвейМост',
      phone: '+996 700 000 000',
      role: 'admin'
    };

    console.log('🔧 Создание тестового администратора...');

    // Создаем аккаунт в Firebase Auth
    const userCredential = await createUserWithEmailAndPassword(
      auth, 
      adminData.email, 
      adminData.password
    );
    const user = userCredential.user;

    // Обновляем профиль пользователя
    await updateProfile(user, {
      displayName: adminData.name
    });

    // Сохраняем дополнительные данные в Firestore
    await setDoc(doc(db, 'users', user.uid), {
      name: adminData.name,
      email: adminData.email,
      phone: adminData.phone,
      role: adminData.role,
      company: 'Администрация ШвейМост',
      createdAt: new Date().toISOString(),
      isVerified: true,
      hasActiveSubscription: true, // Админу не нужна подписка
      subscriptionEndDate: null,
      verificationStatus: 'approved'
    });

    console.log('✅ Тестовый администратор создан успешно!');
    console.log('📧 Email:', adminData.email);
    console.log('🔑 Password:', adminData.password);
    
    return {
      success: true,
      message: 'Администратор создан',
      credentials: {
        email: adminData.email,
        password: adminData.password
      }
    };

  } catch (error) {
    console.error('❌ Ошибка создания администратора:', error);
    
    if (error.code === 'auth/email-already-in-use') {
      return {
        success: false,
        message: 'Администратор с таким email уже существует'
      };
    }
    
    return {
      success: false,
      message: error.message
    };
  }
};

/**
 * Создает тестового заказчика для демонстрации
 * Email: customer@test.kg
 * Password: Test123!
 */
export const createTestCustomer = async () => {
  try {
    const customerData = {
      email: 'customer@test.kg',
      password: 'Test123!',
      name: 'Тестовый Заказчик',
      phone: '+996 700 000 001',
      role: 'customer'
    };

    console.log('🛍️ Создание тестового заказчика...');

    const userCredential = await createUserWithEmailAndPassword(
      auth, 
      customerData.email, 
      customerData.password
    );
    const user = userCredential.user;

    await updateProfile(user, {
      displayName: customerData.name
    });

    await setDoc(doc(db, 'users', user.uid), {
      name: customerData.name,
      email: customerData.email,
      phone: customerData.phone,
      role: customerData.role,
      company: 'Магазин "Тест"',
      createdAt: new Date().toISOString(),
      isVerified: true,
      hasActiveSubscription: true, // Заказчики имеют бесплатный доступ
      subscriptionEndDate: null,
      verificationStatus: 'approved'
    });

    console.log('✅ Тестовый заказчик создан!');
    return { success: true, credentials: customerData };

  } catch (error) {
    console.error('❌ Ошибка создания заказчика:', error);
    return { success: false, message: error.message };
  }
};

/**
 * Создает тестового производителя для демонстрации  
 * Email: manufacturer@test.kg
 * Password: Test123!
 */
export const createTestManufacturer = async () => {
  try {
    const manufacturerData = {
      email: 'manufacturer@test.kg',
      password: 'Test123!',
      name: 'Тестовый Цех',
      phone: '+996 700 000 002',
      role: 'tester_manufacturer' // Тестер имеет полный доступ без ограничений
    };

    console.log('🏭 Создание тестового производителя...');

    const userCredential = await createUserWithEmailAndPassword(
      auth, 
      manufacturerData.email, 
      manufacturerData.password
    );
    const user = userCredential.user;

    await updateProfile(user, {
      displayName: manufacturerData.name
    });

    await setDoc(doc(db, 'users', user.uid), {
      name: manufacturerData.name,
      email: manufacturerData.email,
      phone: manufacturerData.phone,
      role: manufacturerData.role,
      company: 'Швейный цех "Тест"',
      createdAt: new Date().toISOString(),
      isVerified: true,
      hasActiveSubscription: true,
      subscriptionEndDate: null,
      verificationStatus: 'approved'
    });

    console.log('✅ Тестовый производитель создан!');
    return { success: true, credentials: manufacturerData };

  } catch (error) {
    console.error('❌ Ошибка создания производителя:', error);
    return { success: false, message: error.message };
  }
};

/**
 * Создает всех тестовых пользователей одной командой
 * Удобно для быстрой инициализации проекта
 */
export const initializeTestUsers = async () => {
  console.log('🚀 Инициализация тестовых пользователей...');
  
  const results = {
    admin: await createTestAdmin(),
    customer: await createTestCustomer(), 
    manufacturer: await createTestManufacturer()
  };

  console.log('📊 Результаты инициализации:');
  console.log('Admin:', results.admin.success ? '✅' : '❌');
  console.log('Customer:', results.customer.success ? '✅' : '❌');
  console.log('Manufacturer:', results.manufacturer.success ? '✅' : '❌');

  return results;
};
