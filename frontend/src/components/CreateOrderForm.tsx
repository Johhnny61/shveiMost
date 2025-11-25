/**
 * Компонент формы создания нового заказа
 * Полнофункциональная форма с валидацией и загрузкой изображений
 */

import React, { useState, FormEvent, ChangeEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { createOrder } from '../services/orderService';
import { Order } from '../types';

/**
 * Интерфейс для пропсов CreateOrderForm
 */
interface CreateOrderFormProps {
  onSuccess?: (message: string, orderId?: string) => void;
  onCancel?: () => void;
}

/**
 * Интерфейс для данных формы
 */
interface OrderFormData {
  title: string;
  category: string;
  customCategory: string;
  quantity: string;
  fabric: string;
  description: string;
  budget: string;
  deadline: string;
  size?: string;
  color?: string;
  material?: string;
  additionalNotes?: string;
}

/**
 * Компонент формы создания заказа
 */
const CreateOrderForm: React.FC<CreateOrderFormProps> = ({ onSuccess, onCancel }) => {
  const { currentUser } = useAuth();
  
  const [formData, setFormData] = useState<OrderFormData>({
    title: '',
    category: '',
    customCategory: '',
    quantity: '',
    fabric: '',
    description: '',
    budget: '',
    deadline: ''
  });
  
  const [images, setImages] = useState<File[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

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
      return {
        ...prev,
        [name]: value
      };
    });
  };

  /**
   * Обработчик выбора изображений
   */
  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>): void => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    
    // Проверяем количество файлов
    if (files.length > 5) {
      setError('Можно загрузить максимум 5 изображений');
      return;
    }

    // Проверяем каждый файл
    const validFiles: File[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        setError('Можно загружать только изображения');
        return;
      }
      
      if (file.size > 5 * 1024 * 1024) { // 5MB
        setError('Размер изображения не должен превышать 5MB');
        return;
      }
      
      validFiles.push(file);
    }

    setImages(validFiles);
    setError('');
  };

  /**
   * Удаление выбранного изображения
   */
  const removeImage = (index: number): void => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  /**
   * Валидация формы
   */
  const validateForm = (): string | null => {
    if (!formData.title.trim()) {
      return 'Введите название заказа';
    }
    
    if (!formData.category) {
      return 'Выберите категорию';
    }
    
    // Если выбрано "Другое", проверяем что указана своя категория
    if (formData.category === 'other' && !formData.customCategory.trim()) {
      return 'Укажите название категории';
    }
    
    if (!formData.quantity || parseInt(formData.quantity) < 1) {
      return 'Укажите корректное количество';
    }
    
    if (!formData.description.trim()) {
      return 'Введите описание заказа';
    }
    
    if (!formData.deadline) {
      return 'Укажите срок выполнения';
    }

    // Проверяем что дедлайн не в прошлом
    if (new Date(formData.deadline) <= new Date()) {
      return 'Срок выполнения должен быть в будущем';
    }
    
    return null;
  };

  /**
   * Отправка формы
   */
  const handleSubmit = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Используем customCategory, если выбрана категория "other"
      const finalCategory = formData.category === 'other' && formData.customCategory.trim()
        ? formData.customCategory.trim()
        : formData.category;
      
      const orderData = {
        title: formData.title,
        category: finalCategory,
        quantity: parseInt(formData.quantity) || 1,
        description: formData.description,
        budget: formData.budget ? parseInt(formData.budget) : undefined,
        deadline: formData.deadline,
        customer_name: currentUser?.name,
        // Дополнительные поля
        size: formData.size,
        color: formData.color,
        material: formData.material,
        additionalNotes: formData.additionalNotes
      };

      const order = await createOrder(orderData, images.map(img => URL.createObjectURL(img)));
      
      if (onSuccess) {
        onSuccess('Заказ успешно создан! Производители смогут увидеть его в ленте заказов.', order.id);
      }

    } catch (error: any) {
      setError(error.message || 'Ошибка создания заказа');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card max-w-4xl">
      <h3 className="text-xl font-semibold text-gray-900 mb-6">
        ➕ Создать новый заказ
      </h3>
      
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Основная информация */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Название заказа *
            </label>
            <input
              type="text"
              name="title"
              required
              className="input-field"
              placeholder="Например: Летние платья для девочек"
              value={formData.title}
              onChange={handleChange}
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Категория *
            </label>
            <select
              name="category"
              required
              className="input-field"
              value={formData.category}
              onChange={handleChange}
              disabled={loading}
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
                disabled={loading}
              />
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Количество *
            </label>
            <input
              type="number"
              name="quantity"
              required
              min="1"
              className="input-field"
              placeholder="50"
              value={formData.quantity}
              onChange={handleChange}
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Ткань/Материал
            </label>
            <input
              type="text"
              name="fabric"
              className="input-field"
              placeholder="Хлопок 100%, Полиэстер, Джинс..."
              value={formData.fabric}
              onChange={handleChange}
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Бюджет (сом)
            </label>
            <input
              type="number"
              name="budget"
              min="0"
              className="input-field"
              placeholder="15000"
              value={formData.budget}
              onChange={handleChange}
              disabled={loading}
            />
            <p className="text-xs text-gray-500 mt-1">
              Опционально. Поможет производителям понять ваши ожидания
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Срок выполнения *
            </label>
            <input
              type="date"
              name="deadline"
              required
              className="input-field"
              value={formData.deadline}
              onChange={handleChange}
              disabled={loading}
              min={new Date().toISOString().split('T')[0]}
            />
          </div>

        </div>

        {/* Описание */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Подробное описание *
          </label>
          <textarea
            name="description"
            required
            rows={5}
            className="input-field"
            placeholder="Опишите подробно что именно нужно сшить:
- Модель и фасон
- Размерная сетка  
- Требования к качеству
- Особые пожелания
- Примеры или референсы"
            value={formData.description}
            onChange={handleChange}
            disabled={loading}
          />
        </div>

        {/* Загрузка изображений */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Изображения образцов
          </label>
          <input
            type="file"
            multiple
            accept="image/*"
            onChange={handleImageSelect}
            className="input-field"
            disabled={loading}
          />
          <p className="text-xs text-gray-500 mt-1">
            Загрузите до 5 изображений. Форматы: JPG, PNG. Максимум 5MB на файл
          </p>

          {/* Превью изображений */}
          {images.length > 0 && (
            <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4">
              {images.map((image, index) => (
                <div key={index} className="relative">
                  <img
                    src={URL.createObjectURL(image)}
                    alt={`Превью ${index + 1}`}
                    className="w-full h-20 object-cover rounded-lg border"
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center hover:bg-red-700"
                    disabled={loading}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Кнопки */}
        <div className="flex justify-end space-x-4 pt-6 border-t">
          {onCancel && (
            <button 
              type="button" 
              onClick={onCancel}
              className="btn-secondary"
              disabled={loading}
            >
              Отменить
            </button>
          )}
          <button 
            type="submit" 
            className={`${loading ? 'bg-gray-400 cursor-not-allowed' : 'btn-primary'}`}
            disabled={loading}
          >
            {loading ? (
              <span className="flex items-center">
                <div className="w-4 h-4 animate-spin border-2 border-white border-t-transparent rounded-full mr-2"></div>
                Создание заказа...
              </span>
            ) : (
              '✅ Создать заказ'
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateOrderForm;

