import { useState, useEffect } from 'react';
import api from '../config/api';
import { getUserById, getMyVerificationRequest } from '../services/userService';

/**
 * Хук для загрузки и объединения полных данных профиля производителя
 * 
 * @param {string} userId - ID производителя
 * @param {string} currentUserId - ID текущего пользователя (для проверки владельца)
 * @returns {Object} { profile, verification, loading, error, refresh }
 */
export const useManufacturerProfile = (userId, currentUserId = null) => {
  const [profile, setProfile] = useState(null);
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Функция для парсинга документов верификации
  const parseVerificationDocuments = (documents) => {
    if (!documents) return null;
    
    try {
      // Если documents - строка, парсим JSON
      const parsed = typeof documents === 'string' ? JSON.parse(documents) : documents;
      
      return {
        innUrl: parsed.inn || parsed.innUrl || null,
        certificateUrl: parsed.certificate || parsed.certificateUrl || null,
        photoUrls: parsed.photos || parsed.photoUrls || [],
        portfolioUrls: parsed.portfolio || parsed.portfolioUrls || [],
        bank_details: parsed.bank_details || parsed.bankDetails || null
      };
    } catch (err) {
      console.error('Ошибка парсинга документов верификации:', err);
      return null;
    }
  };

  const loadProfile = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      console.log('🔄 Загружаем профиль производителя:', userId);
      
      // Загружаем профиль пользователя
      let userData;
      const isCurrentUser = currentUserId === userId;
      
      if (isCurrentUser) {
        // Для текущего пользователя используем /api/auth/profile
        try {
          const response = await api.get('/auth/profile');
          // API возвращает данные в формате { success: true, data: {...}, message: "..." }
          userData = response.data.data || response.data;
        } catch (err) {
          console.error('Ошибка загрузки профиля через /auth/profile:', err);
          // Fallback на /users/:id
          try {
            const userResponse = await getUserById(userId);
            // getUserById возвращает response.data, который содержит { data: {...}, message: "..." }
            userData = userResponse.data || userResponse;
          } catch (fallbackErr) {
            console.error('Ошибка загрузки профиля через /users/:id:', fallbackErr);
            throw err; // Бросаем исходную ошибку
          }
        }
      } else {
        // Для других пользователей используем /api/users/:id
        const userResponse = await getUserById(userId);
        // getUserById возвращает response.data, который содержит { data: {...}, message: "..." }
        userData = userResponse.data || userResponse;
      }

      // Формируем профиль
      const profileData = {
        id: userData.id,
        email: userData.email || '',
        name: userData.name || 'Производитель',
        phone: userData.phone || '',
        role: userData.role || 'manufacturer',
        verified: userData.verified || false,
        hasActiveSubscription: userData.hasActiveSubscription || userData.has_active_subscription || false,
        subscriptionEndDate: userData.subscriptionEndDate || userData.subscription_end_date || null,
        company: userData.company || '',
        address: '', // Будет заполнено из верификации
        experience: '', // Пока нет в API
        employees: '', // Пока нет в API
        specializations: [], // Пока нет в API
        equipment: [], // Пока нет в API
        workingHours: '', // Пока нет в API
        description: '' // Будет заполнено из верификации
      };

      setProfile(profileData);

      // Загружаем данные верификации
      let verificationData = null;
      
      if (isCurrentUser) {
        // Для текущего пользователя используем /api/verifications/my-request
        try {
          const verificationResponse = await getMyVerificationRequest();
          // getMyVerificationRequest возвращает response.data, который содержит { data: {...}, message: "..." }
          if (verificationResponse) {
            verificationData = verificationResponse.data || verificationResponse;
          }
        } catch (verificationErr) {
          // Если верификация не найдена (404), это нормально
          if (verificationErr.response?.status !== 404 && verificationErr.status !== 404) {
            console.error('❌ Ошибка загрузки верификации:', verificationErr);
          }
          verificationData = null;
        }
      } else {
        // Для других пользователей ищем в списке верификаций
        // Пока пропускаем, так как нет эндпоинта для получения верификации по userId
        console.log('⚠️ Просмотр верификации других пользователей пока не поддерживается');
      }

      if (verificationData) {
        // Парсим документы
        const parsedDocuments = parseVerificationDocuments(verificationData.documents);
        
        // Обновляем адрес и описание из верификации
        if (verificationData.address) {
          profileData.address = verificationData.address;
        }
        if (verificationData.description) {
          profileData.description = verificationData.description;
        }

        setVerification({
          id: verificationData.id,
          manufacturerName: verificationData.manufacturerName || verificationData.manufacturer_name,
          email: verificationData.email,
          phone: verificationData.phone,
          company: verificationData.company,
          address: verificationData.address,
          description: verificationData.description,
          documents: parsedDocuments,
          status: verificationData.status,
          submittedAt: verificationData.submittedAt || verificationData.submitted_at,
          processedAt: verificationData.processedAt || verificationData.processed_at,
          processedByName: verificationData.processedByName || verificationData.processed_by_name,
          rejectionReason: verificationData.rejectionReason || verificationData.rejection_reason,
          notes: verificationData.notes,
          // Для обратной совместимости
          innUrl: parsedDocuments?.innUrl,
          certificateUrl: parsedDocuments?.certificateUrl,
          productionPhotos: parsedDocuments?.photoUrls || [],
          portfolioPhotos: parsedDocuments?.portfolioUrls || [],
          bank_details: parsedDocuments?.bank_details
        });

        // Обновляем профиль с данными из верификации
        setProfile({
          ...profileData,
          address: verificationData.address || profileData.address,
          description: verificationData.description || profileData.description
        });
      } else {
        setVerification(null);
      }
      
    } catch (err) {
      console.error('❌ Ошибка загрузки профиля:', err);
      setError(err.message || 'Ошибка загрузки профиля');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [userId, currentUserId]);

  const refresh = () => {
    loadProfile();
  };

  return {
    profile,
    verification,
    loading,
    error,
    refresh,
    isOwner: currentUserId === userId
  };
};