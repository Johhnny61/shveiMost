/**
 * Компонент модального окна редактирования заказа
 */

import React, { useState, FormEvent, ChangeEvent, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { updateOrder } from '../services/orderService';
import { uploadOrderImages } from '../services/uploadService';
import { Order } from '../types';

/**
 * Интерфейс для пропсов EditOrderModal
 */
interface EditOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onSuccess?: () => void;
}

/**
 * Интерфейс для данных формы
 */
interface EditFormData {
  title: string;
  category: string;
  customCategory: string;
  quantity: string;
  fabric: string;
  description: string;
  budget: string;
  deadline: string;
  customerId?: string;
  existingImages: string[];
}

/**
 * Компонент модального окна редактирования заказа
 */
const EditOrderModal: React.FC<EditOrderModalProps> = ({ isOpen, onClose, order, onSuccess }) => {
  const { currentUser } = useAuth();
  
  /**
   * Определяет начальное состояние категории
   */
  const getInitialCategoryState = (): { category: string; customCategory: string } => {
    const standardCategories = ['dresses', 'pants', 'shirts', 'outerwear', 'underwear', 'children', 'sportswear', 'accessories'];
    const orderCategory = order?.category || '';
    
    if (!orderCategory) {
      return { category: '', customCategory: '' };
    }
    
    // Если категория из стандартного списка, используем её
    if (standardCategories.includes(orderCategory)) {
      return { category: orderCategory, customCategory: '' };
    }
    
    // Если категория не из стандартного списка, это "Другое"
    return { category: 'other', customCategory: orderCategory };
  };

  const initialCategoryState = getInitialCategoryState();

  const [formData, setFormData] = useState<EditFormData>({
    title: order?.title || '',
    category: initialCategoryState.category,
    customCategory: initialCategoryState.customCategory,
    quantity: String(order?.quantity || ''),
    fabric: '',
    description: order?.description || '',
    budget: order?.budget ? String(order.budget) : '',
    deadline: order?.deadline || '',
    customerId: order?.customerId || currentUser?.id,
    existingImages: order?.images || []
  });
  
  const [newImages, setNewImages] = useState<File[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  // Обновляем форму при изменении заказа
  useEffect(() => {
    if (order) {
      const categoryState = getInitialCategoryState();
      setFormData({
        title: order.title || '',
        category: categoryState.category,
        customCategory: categoryState.customCategory,
        quantity: String(order.quantity || ''),
        fabric: '',
        description: order.description || '',
        budget: order.budget ? String(order.budget) : '',
        deadline: order.deadline || '',
        customerId: order.customerId || currentUser?.id,
        existingImages: order.images || []
      });
    }
  }, [order, currentUser]);

  /**
   * Обработчик изменения полей формы
   */
  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>): void => {
    const { name, value } = e.target;
    setFormData(prev => {
      // Если изменяется категория и выбрано "other", очищаем customCategory
      if (name === 'category' && value !== 'other') {
        return {
          ...prev,
          [name]: value,
          customCategory: ''
        };
      }
      // Если изменяется категория на "other", проверяем нужно ли установить customCategory
      if (name === 'category' && value === 'other' && !prev.customCategory) {
        // Если текущая категория не из стандартного списка, используем её как customCategory
        const standardCategories = ['dresses', 'pants', 'shirts', 'outerwear', 'underwear', 'children', 'sportswear', 'accessories'];
        const currentCategory = prev.category;
        if (currentCategory && !standardCategories.includes(currentCategory)) {
          return {
            ...prev,
            [name]: value,
            customCategory: currentCategory
          };
        }
      }
      return {
        ...prev,
        [name]: value
      };
    });
  };

  /**
   * Обработчик выбора новых изображений
   */
  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>): void => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    
    const totalImages = formData.existingImages.length + files.length;
    if (totalImages > 5) {
      setError('Всего можно иметь максимум 5 изображений');
      return;
    }

    const validFiles: File[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        setError('Можно загружать только изображения');
        return;
      }
      
      if (file.size > 5 * 1024 * 1024) {
        setError('Размер изображения не должен превышать 5MB');
        return;
      }
      
      validFiles.push(file);
    }

    setNewImages(prev => [...prev, ...validFiles]);
    setError('');
  };

  /**
   * Удаление нового изображения
   */
  const removeNewImage = (index: number): void => {
    setNewImages(prev => prev.filter((_, i) => i !== index));
  };

  /**
   * Удаление существующего изображения
   */
  const removeExistingImage = (index: number): void => {
    setFormData(prev => ({
      ...prev,
      existingImages: prev.existingImages.filter((_, i) => i !== index)
    }));
  };

  /**
   * Валидация формы
   */
  const validateForm = (): string | null => {
    if (!formData.title.trim()) return 'Введите название заказа';
    if (!formData.category) return 'Выберите категорию';
    
    // Если выбрано "Другое", проверяем что указана своя категория
    if (formData.category === 'other' && !formData.customCategory.trim()) {
      return 'Укажите название категории';
    }
    
    if (!formData.quantity || parseInt(formData.quantity) < 1) return 'Укажите корректное количество';
    if (!formData.description.trim()) return 'Введите описание заказа';
    if (!formData.deadline) return 'Укажите срок выполнения';
    if (new Date(formData.deadline) <= new Date()) return 'Срок выполнения должен быть в будущем';
    
    return null;
  };

  /**
   * Отправка формы
   */
  const handleSubmit = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    
    if (!order) return;
    
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Сначала загружаем новые изображения, если они есть
      let newImageUrls: string[] = [];
      if (newImages.length > 0) {
        try {
          const uploadResult = await uploadOrderImages(newImages);
          
          // Извлекаем URL из результата загрузки
          if (uploadResult?.data?.images && Array.isArray(uploadResult.data.images)) {
            newImageUrls = uploadResult.data.images
              .map((img: any) => {
                // Извлекаем URL из объекта изображения
                if (img && typeof img === 'object' && img !== null && img.url && typeof img.url === 'string') {
                  return img.url;
                }
                // Если img это уже строка URL
                if (typeof img === 'string' && img.trim().length > 0) {
                  return img;
                }
                return null;
              })
              .filter((url: string | null): url is string => url !== null && url.trim() !== '{}' && url.trim() !== '[]');
          } else if (uploadResult?.images && Array.isArray(uploadResult.images)) {
            newImageUrls = uploadResult.images
              .map((img: any) => {
                if (img && typeof img === 'object' && img !== null && img.url && typeof img.url === 'string') {
                  return img.url;
                }
                if (typeof img === 'string' && img.trim().length > 0) {
                  return img;
                }
                return null;
              })
              .filter((url: string | null): url is string => url !== null && url.trim() !== '{}' && url.trim() !== '[]');
          }
        } catch (uploadError: any) {
          setError('Ошибка загрузки изображений: ' + (uploadError.message || 'Неизвестная ошибка'));
          setLoading(false);
          return;
        }
      }

      // Используем customCategory, если выбрана категория "other"
      const finalCategory = formData.category === 'other' && formData.customCategory.trim()
        ? formData.customCategory.trim()
        : formData.category;

      // Создаем объект данных для обновления с правильной категорией
      const updateData = {
        ...formData,
        category: finalCategory,
        quantity: parseInt(formData.quantity) || 1,
        budget: formData.budget ? parseInt(formData.budget) : undefined
      };

      // Теперь обновляем заказ с загруженными URL
      await updateOrder(order.id, updateData, newImageUrls);
      if (onSuccess) {
        onSuccess();
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Не удалось обновить заказ');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !order) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black bg-opacity-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
          <h2 className="text-2xl font-bold text-gray-900">✏️ Редактировать заказ</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl"
            disabled={loading}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {/* Основная информация */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Название заказа *
              </label>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                className="input-field"
                placeholder="Например: Пошив 100 футболок с логотипом"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Категория *
              </label>
              <select
                name="category"
                value={formData.category}
                onChange={handleChange}
                className="input-field"
                required
              >
                <option value="">Выберите категорию</option>
                <option value="dresses">Платья</option>
                <option value="pants">Брюки/Джинсы</option>
                <option value="shirts">Рубашки/Блузки</option>
                <option value="outerwear">Верхняя одежда</option>
                <option value="underwear">Нижнее белье</option>
                <option value="children">Детская одежда</option>
                <option value="sportswear">Спортивная одежда</option>
                <option value="accessories">Аксессуары</option>
                <option value="other">Другое</option>
              </select>
              {formData.category === 'other' && (
                <input
                  type="text"
                  name="customCategory"
                  value={formData.customCategory}
                  onChange={handleChange}
                  className="input-field mt-2"
                  placeholder="Введите название категории"
                  required
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Количество (шт.) *
              </label>
              <input
                type="number"
                name="quantity"
                value={formData.quantity}
                onChange={handleChange}
                className="input-field"
                min="1"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Ткань/Материал
              </label>
              <input
                type="text"
                name="fabric"
                value={formData.fabric}
                onChange={handleChange}
                className="input-field"
                placeholder="Например: Хлопок, Полиэстер..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Бюджет (сом)
              </label>
              <input
                type="number"
                name="budget"
                value={formData.budget}
                onChange={handleChange}
                className="input-field"
                min="0"
                placeholder="Необязательно"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Срок выполнения *
              </label>
              <input
                type="date"
                name="deadline"
                value={formData.deadline}
                onChange={handleChange}
                className="input-field"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Описание *
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                className="input-field"
                rows={4}
                placeholder="Подробно опишите ваш заказ: требования к качеству, особенности пошива, дополнительные пожелания..."
                required
              />
            </div>
          </div>

          {/* Существующие изображения */}
          {formData.existingImages.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Текущие изображения
              </label>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {formData.existingImages.map((url, index) => (
                  <div key={index} className="relative">
                    <img
                      src={url}
                      alt={`Фото ${index + 1}`}
                      className="w-full h-32 object-cover rounded-lg border border-gray-300"
                    />
                    <button
                      type="button"
                      onClick={() => removeExistingImage(index)}
                      className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center hover:bg-red-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Новые изображения */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Добавить изображения (макс. 5 всего)
            </label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageSelect}
              className="hidden"
              id="new-images"
            />
            <label
              htmlFor="new-images"
              className="cursor-pointer inline-flex items-center px-4 py-2 border border-gray-300 rounded-lg shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              📷 Выбрать изображения
            </label>

            {newImages.length > 0 && (
              <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4">
                {newImages.map((file, index) => (
                  <div key={index} className="relative">
                    <img
                      src={URL.createObjectURL(file)}
                      alt={`Новое фото ${index + 1}`}
                      className="w-full h-32 object-cover rounded-lg border border-gray-300"
                    />
                    <button
                      type="button"
                      onClick={() => removeNewImage(index)}
                      className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center hover:bg-red-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Кнопки */}
          <div className="flex justify-end space-x-3 pt-4 border-t">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              disabled={loading}
            >
              Отмена
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={loading}
            >
              {loading ? 'Сохранение...' : '✅ Сохранить изменения'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditOrderModal;

