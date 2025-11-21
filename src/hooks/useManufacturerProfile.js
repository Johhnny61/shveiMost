import { useState, useEffect } from 'react';
import { doc, getDoc, query, collection, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Хук для загрузки и объединения полных данных профиля производителя
 * Объединяет данные из:
 * - users (базовая информация: компания, адрес, опыт, работники)
 * - verifications (legacy данные верификации)
 * - verification_requests (новые данные верификации)
 * 
 * @param {string} userId - ID пользователя
 * @returns {Object} { profile, verification, loading, error, refresh }
 */
export const useManufacturerProfile = (userId) => {
  const [profile, setProfile] = useState(null);
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProfile = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Загружаем данные пользователя
      const userRef = doc(db, 'users', userId);
      const userDoc = await getDoc(userRef);
      
      if (!userDoc.exists()) {
        setError('Пользователь не найден');
        setLoading(false);
        return;
      }

      const userData = {
        id: userDoc.id,
        ...userDoc.data(),
        createdAt: userDoc.data().createdAt?.toDate?.() || userDoc.data().createdAt,
        lastLoginAt: userDoc.data().lastLoginAt?.toDate?.() || userDoc.data().lastLoginAt
      };
      setProfile(userData);

      // Загружаем данные верификации из обеих коллекций
      let legacyData = null;
      let requestData = null;

      // Legacy коллекция verifications
      try {
        const verificationsQuery = query(
          collection(db, 'verifications'),
          where('userId', '==', userId)
        );
        const verificationsSnapshot = await getDocs(verificationsQuery);
        
        verificationsSnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.status === 'approved') {
            legacyData = {
              ...data,
              createdAt: data.createdAt?.toDate?.() || data.createdAt,
              updatedAt: data.updatedAt?.toDate?.() || data.updatedAt
            };
          }
        });
      } catch (err) {
        console.warn('Ошибка загрузки legacy верификации:', err);
      }

      // Новая коллекция verification_requests
      try {
        const requestsQuery = query(
          collection(db, 'verification_requests'),
          where('userId', '==', userId)
        );
        const requestsSnapshot = await getDocs(requestsQuery);
        
        // Фильтруем на клиенте, чтобы избежать composite index
        const approvedDocs = requestsSnapshot.docs.filter(doc => doc.data().status === 'approved');
        
        if (approvedDocs.length > 0) {
          const data = approvedDocs[0].data();
          requestData = {
            ...data,
            createdAt: data.createdAt?.toDate?.() || data.createdAt,
            updatedAt: data.updatedAt?.toDate?.() || data.updatedAt
          };
        }
      } catch (err) {
        console.warn('Ошибка загрузки request верификации:', err);
      }

      // Мержим данные верификации
      if (legacyData || requestData) {
        const legacyDocs = legacyData?.documents || {};
        const requestDocs = requestData?.documents || {};
        
        const mergedDocuments = {
          ...legacyDocs,
          ...requestDocs,
          photoUrls: [
            ...(legacyDocs.photoUrls || []),
            ...(requestDocs.photoUrls || [])
          ].filter((url, index, self) => url && self.indexOf(url) === index),
          portfolioUrls: [
            ...(legacyDocs.portfolioUrls || []),
            ...(requestDocs.portfolioUrls || [])
          ].filter((url, index, self) => url && self.indexOf(url) === index)
        };
        
        const mergedVerification = {
          ...(legacyData || {}),
          ...(requestData || {}),
          documents: mergedDocuments,
          productionPhotos: [
            ...(legacyData?.productionPhotos || []),
            ...(requestData?.productionPhotos || [])
          ].filter((url, index, self) => url && self.indexOf(url) === index),
          portfolioPhotos: [
            ...(legacyData?.portfolioPhotos || []),
            ...(requestData?.portfolioPhotos || [])
          ].filter((url, index, self) => url && self.indexOf(url) === index)
        };
        
        setVerification(mergedVerification);
      }
      
    } catch (err) {
      console.error('Ошибка загрузки профиля:', err);
      setError(err.message || 'Ошибка загрузки данных');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [userId]);

  return {
    profile,
    verification,
    loading,
    error,
    refresh: loadProfile
  };
};
