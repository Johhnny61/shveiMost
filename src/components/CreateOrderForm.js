import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { createOrder } from '../services/orderService';

/**
 * Компонент формы создания нового заказа
 * Полнофункциональная форма с валидацией и загрузкой изображений
 */
const CreateOrderForm = ({ onSuccess, onCancel }) => {
  const { currentUser } = useAuth();
  
  const [formData, setFormData] = useState({
    title: '',
    category: '',
    quantity: '',
    fabric: '',
    description: '',
    budget: '',
    deadline: '',
    region: 'Бишкек',
    priority: 'normal'
  });
  
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /**
   * Обработчик изменения полей формы
   */
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  /**
   * Обработчик выбора изображений
   */
  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files);
    
    // Проверяем количество файлов
    if (files.length > 5) {
      setError('Можно загрузить максимум 5 изображений');
      return;
    }

    // Проверяем каждый файл
    const validFiles = [];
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
  const removeImage = (index) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  /**
   * Валидация формы
   */
  const validateForm = () => {
    if (!formData.title.trim()) {
      return 'Введите название заказа';
    }
    
    if (!formData.category) {
      return 'Выберите категорию';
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
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const orderData = {
        title: formData.title,
        category: formData.category,
        quantity: parseInt(formData.quantity) || 1,
        description: formData.description,
        budget: formData.budget ? parseInt(formData.budget) : null,
        deadline: formData.deadline,
        customer_name: currentUser.name,
        // Дополнительные поля
        size: formData.size,
        color: formData.color,
        material: formData.material,
        additionalNotes: formData.additionalNotes
      };

      const orderId = await createOrder(orderData, images);
      
      if (onSuccess) {
        onSuccess('Заказ успешно создан! Производители смогут увидеть его в ленте заказов.', orderId);
      }

    } catch (error) {
      setError(error.message);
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

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Регион
            </label>
            <select
              name="region"
              className="input-field"
              value={formData.region}
              onChange={handleChange}
              disabled={loading}
            >
              <option value="Бишкек">Бишкек</option>
              <option value="Ош">Ош</option>
              <option value="Чуйская область">Чуйская область</option>
              <option value="Ошская область">Ошская область</option>
              <option value="Иссык-Кульская область">Иссык-Кульская область</option>
              <option value="Нарынская область">Нарынская область</option>
              <option value="Таласская область">Таласская область</option>
              <option value="Джалал-Абадская область">Джалал-Абадская область</option>
              <option value="Баткенская область">Баткенская область</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Приоритет
            </label>
            <select
              name="priority"
              className="input-field"
              value={formData.priority}
              onChange={handleChange}
              disabled={loading}
            >
              <option value="low">Низкий</option>
              <option value="normal">Обычный</option>
              <option value="high">Высокий</option>
            </select>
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
            rows="5"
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
