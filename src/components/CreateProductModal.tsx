import React, { useState, useRef, useEffect, useMemo } from 'react';
import { X, Upload, Check, DollarSign, PackagePlus, AlertCircle, Loader2, Image as ImageIcon, Search } from 'lucide-react';
import { Product, StoreConfig, DokanVendor, StoreCategory } from '../types';

interface CreateProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: DokanVendor;
  categories: string[];
  storeCategories?: StoreCategory[];
  isLoadingCategories?: boolean;
  config: StoreConfig;
  onCreateProduct: (newProductData: Partial<Product>) => Promise<boolean>;
}

const generateUniqueSku = () => {
  const timePart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart = Math.floor(Math.random() * 9000 + 1000);
  return `SKU-${timePart}${randPart}`;
};

export const CreateProductModal: React.FC<CreateProductModalProps> = ({
  isOpen,
  onClose,
  vendor,
  categories,
  storeCategories = [],
  isLoadingCategories = false,
  config,
  onCreateProduct,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('10');
  const [stockStatus, setStockStatus] = useState<'instock' | 'outofstock'>('instock');
  const [sku, setSku] = useState(() => generateUniqueSku());
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [categorySearch, setCategorySearch] = useState('');
  const [category, setCategory] = useState(categories[0] || 'General');
  const [customCategory, setCustomCategory] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageId, setImageId] = useState<number | undefined>(undefined);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasLiveStoreCategories = storeCategories.length > 0;

  const filteredStoreCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return storeCategories;
    return storeCategories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        (c.parentName || '').toLowerCase().includes(q)
    );
  }, [storeCategories, categorySearch]);

  const groupedStoreCategories = useMemo(() => {
    const groups = new Map<string, StoreCategory[]>();
    for (const c of filteredStoreCategories) {
      const groupTitle = c.parentName || c.name;
      const list = groups.get(groupTitle) || [];
      list.push(c);
      groups.set(groupTitle, list);
    }
    return Array.from(groups.entries()).map(([groupLabel, items]) => ({
      groupLabel,
      items: items.sort((a, b) => {
        if (a.parent === 0 && b.parent !== 0) return -1;
        if (a.parent !== 0 && b.parent === 0) return 1;
        return a.name.localeCompare(b.name, 'es');
      }),
    }));
  }, [filteredStoreCategories]);

  const defaultStoreCategory = useMemo(() => {
    if (storeCategories.length === 0) return null;
    const preferred = storeCategories.find(
      (c) => !/sin categorizar|uncategorized/i.test(c.name)
    );
    return preferred || storeCategories[0];
  }, [storeCategories]);

  const resetFormState = () => {
    setName('');
    setRegularPrice('');
    setSalePrice('');
    setStockQuantity('10');
    setStockStatus('instock');
    setSku(generateUniqueSku());
    setCategorySearch('');
    setSelectedCategoryId(defaultStoreCategory ? String(defaultStoreCategory.id) : '');
    setCategory(categories[0] || 'General');
    setCustomCategory('');
    setImageUrl('');
    setImageId(undefined);
    setDescription('');
    setUploadSuccessMsg(null);
    setErrorMsg(null);
    setIsSubmitting(false);
    setIsUploadingImage(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (isOpen) {
      resetFormState();
    }
  }, [isOpen]);

  // If store categories finish loading after modal opened, initialize selectedCategoryId once
  useEffect(() => {
    if (isOpen && !selectedCategoryId && defaultStoreCategory) {
      setSelectedCategoryId(String(defaultStoreCategory.id));
    }
  }, [isOpen, selectedCategoryId, defaultStoreCategory]);

  // When category search narrows options, ensure selected value matches a visible option
  useEffect(() => {
    if (!hasLiveStoreCategories || filteredStoreCategories.length === 0) return;
    const stillVisible = filteredStoreCategories.some((c) => String(c.id) === selectedCategoryId);
    if (!stillVisible) {
      setSelectedCategoryId(String(filteredStoreCategories[0].id));
    }
  }, [hasLiveStoreCategories, filteredStoreCategories, selectedCategoryId]);

  // File upload handler - Uploads directly to WordPress Media Database
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        if (event.target?.result) {
          const base64 = event.target.result as string;
          setImageUrl(base64); // temporary preview
          setIsUploadingImage(true);
          setUploadSuccessMsg(null);
          try {
            const token =
              sessionStorage.getItem('merqba_session_token') ||
              localStorage.getItem('merqba_session_token');
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (token) headers['x-session-token'] = token;

            const res = await fetch('/api/woocommerce/upload-image', {
              method: 'POST',
              headers,
              credentials: 'include',
              body: JSON.stringify({
                filename: file.name,
                base64,
                mimeType: file.type || 'image/jpeg',
              }),
            });
            const data = await res.json();
            if (res.ok && data.success && data.url) {
              setImageUrl(data.url);
              if (data.id) setImageId(Number(data.id));
              setUploadSuccessMsg('Imagen guardada correctamente');
            }
          } catch (err) {
            console.warn('Image upload fallback notice:', err);
          } finally {
            setIsUploadingImage(false);
          }
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStockToggle = () => {
    if (stockStatus === 'instock') {
      setStockStatus('outofstock');
      setStockQuantity('0');
    } else {
      setStockStatus('instock');
      if (parseInt(stockQuantity, 10) <= 0) {
        setStockQuantity('10');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isUploadingImage) {
      setErrorMsg('Espera un momento a que termine de subirse la imagen.');
      return;
    }

    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Por favor ingresa el nombre del producto.');
      return;
    }

    const parsedRegular = parseFloat(regularPrice);
    if (isNaN(parsedRegular) || parsedRegular < 0) {
      setErrorMsg('Por favor ingresa un precio regular válido.');
      return;
    }

    const parsedSale = salePrice ? parseFloat(salePrice) : undefined;
    if (parsedSale !== undefined && (isNaN(parsedSale) || parsedSale < 0)) {
      setErrorMsg('El precio de oferta no es válido.');
      return;
    }

    const parsedQty = parseInt(stockQuantity, 10);
    const chosenStoreCat = hasLiveStoreCategories
      ? storeCategories.find((c) => String(c.id) === selectedCategoryId) || defaultStoreCategory
      : null;

    const finalCategory = chosenStoreCat
      ? chosenStoreCat.name
      : category === 'Otra'
        ? customCategory.trim() || categories[0] || 'General'
        : category;

    const newProductPayload: Partial<Product> = {
      vendorId: vendor.id,
      name: cleanName,
      regularPrice: parsedRegular,
      salePrice: parsedSale,
      price: parsedSale !== undefined && parsedSale > 0 ? parsedSale : parsedRegular,
      stockQuantity: isNaN(parsedQty) ? 0 : parsedQty,
      stockStatus: isNaN(parsedQty) || parsedQty <= 0 ? 'outofstock' : stockStatus,
      manageStock: true,
      sku: sku.trim() || generateUniqueSku(),
      category: finalCategory,
      categoryId: chosenStoreCat ? chosenStoreCat.id : undefined,
      imageUrl: imageUrl.trim().startsWith('http')
        ? imageUrl.trim()
        : 'https://merqba.com/wp-content/uploads/2026/05/cropped-merqba-logo-icon.png',
      imageId: imageUrl.trim().startsWith('http') ? imageId : undefined,
      description: description.trim(),
    };

    setIsSubmitting(true);
    try {
      const success = await onCreateProduct(newProductPayload);
      if (success) {
        resetFormState();
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error inesperado al crear el producto.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B0E14] text-white flex items-center justify-between border-b border-[#1E2530]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#FF5A00] to-[#FFA000] flex items-center justify-center shadow-xs">
              <PackagePlus className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Añadir Nuevo Producto</h2>
              <p className="text-[11px] text-slate-400">
                Para vendedor: <span className="text-[#FFA000] font-bold">{vendor.storeName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 text-[#94A3B8] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
            title="Cerrar sin guardar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert if any */}
        {errorMsg && (
          <div className="mx-5 mt-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMsg}</div>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Product Name */}
          <div>
            <label className="block text-xs font-bold text-[#0F172A] mb-1">
              Nombre del Producto <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Tinte en Crema Profesional Kolor Shot..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:border-[#FF5A00] focus:ring-2 focus:ring-[#FF5A00]/15"
              disabled={isSubmitting}
            />
          </div>

          {/* Pricing Row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0F172A] mb-1">
                Precio Regular <span className="text-red-500">*</span> ({config.currencySymbol})
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B]">
                  {config.currencySymbol}
                </span>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={regularPrice}
                  onChange={(e) => setRegularPrice(e.target.value)}
                  className="w-full pl-7 pr-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-sm font-bold text-[#0F172A] focus:outline-none focus:border-[#FF5A00] tabular-nums"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A] mb-1">
                Precio Oferta ({config.currencySymbol}) <span className="text-[10px] text-[#64748B] font-normal">(Opcional)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B]">
                  {config.currencySymbol}
                </span>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Opcional"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  className="w-full pl-7 pr-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:border-[#FF5A00] tabular-nums"
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>

          {/* Stock Section */}
          <div className="bg-[#FFF7ED] border border-[#FED7AA] rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-[#0F172A]">Estado de Inventario</span>
                <p className="text-[11px] text-[#64748B]">
                  {stockStatus === 'instock' ? 'Producto disponible para compra' : 'Producto marcado como Agotado'}
                </p>
              </div>

              {/* Toggle switch */}
              <button
                type="button"
                onClick={handleStockToggle}
                disabled={isSubmitting}
                className={`relative inline-flex h-[26px] w-[46px] shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  stockStatus === 'instock' ? 'bg-[#10B981]' : 'bg-[#CBD5E1]'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-[22px] w-[22px] transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    stockStatus === 'instock' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#FED7AA]">
              <label className="text-xs font-bold text-[#0F172A]">
                Cantidad en Stock
              </label>
              <input
                type="number"
                min="0"
                required
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                disabled={stockStatus === 'outofstock' || isSubmitting}
                className="w-24 px-2 py-1.5 text-center bg-white border border-[#CBD5E1] rounded-lg text-sm font-bold text-[#0F172A] focus:outline-none focus:border-[#FF5A00] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
              />
            </div>
          </div>

          {/* SKU & Category */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  Código SKU
                </label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="SKU-XXXXX"
                  className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#FF5A00]"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-[#0F172A]">
                    Categoría
                  </label>
                  {isLoadingCategories && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#64748B]">
                      <Loader2 className="w-3 h-3 animate-spin text-[#FF5A00]" />
                      <span>Cargando...</span>
                    </span>
                  )}
                </div>

                {hasLiveStoreCategories ? (
                  <div className="space-y-1.5">
                    {storeCategories.length > 12 && (
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          placeholder="Filtrar categoría..."
                          disabled={isSubmitting}
                          className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded-lg text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A00]"
                        />
                      </div>
                    )}
                    <select
                      value={selectedCategoryId}
                      onChange={(e) => setSelectedCategoryId(e.target.value)}
                      className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-xs text-[#0F172A] focus:outline-none focus:border-[#FF5A00]"
                      disabled={isSubmitting || filteredStoreCategories.length === 0}
                    >
                      {groupedStoreCategories.length > 0 ? (
                        groupedStoreCategories.map((group) => (
                          <optgroup key={group.groupLabel} label={group.groupLabel}>
                            {group.items.map((cat) => (
                              <option key={cat.id} value={String(cat.id)}>
                                {cat.parent > 0 ? `— ${cat.name}` : `${cat.name} (General)`}
                              </option>
                            ))}
                          </optgroup>
                        ))
                      ) : (
                        <option value="">Sin coincidencias</option>
                      )}
                    </select>
                  </div>
                ) : (
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-xs text-[#0F172A] focus:outline-none focus:border-[#FF5A00]"
                    disabled={isSubmitting}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="Otra">Otra...</option>
                  </select>
                )}
              </div>
            </div>

            {!hasLiveStoreCategories && category === 'Otra' && (
              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  Escribe el nombre de la categoría
                </label>
                <input
                  type="text"
                  placeholder="Ej: Herramientas, Belleza..."
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-xs text-[#0F172A] focus:outline-none focus:border-[#FF5A00]"
                  disabled={isSubmitting}
                />
              </div>
            )}
          </div>

          {/* Image Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-[#0F172A]">
                Imagen del Producto
              </label>
              <span className="text-[10px] text-[#64748B]">Sube una foto desde tu galería</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative w-16 h-16 rounded-xl overflow-hidden border-2 border-[#CBD5E1] bg-[#F1F5F9] shrink-0 flex items-center justify-center">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Vista previa"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'https://merqba.com/wp-content/uploads/2026/05/cropped-merqba-logo-icon.png';
                    }}
                  />
                ) : (
                  <ImageIcon className="w-6 h-6 text-[#94A3B8]" />
                )}
                {isUploadingImage && (
                  <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center text-white p-1 text-center">
                    <Loader2 className="w-4 h-4 text-[#FF5A00] animate-spin mb-0.5" />
                    <span className="text-[8px] font-bold text-[#FFB380] leading-none">Subiendo...</span>
                  </div>
                )}
              </div>

              <div className="flex-1 flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSubmitting || isUploadingImage}
                  className="py-2 px-3 border border-[#CBD5E1] hover:border-[#FF5A00] bg-[#F8FAFC] hover:bg-white text-xs font-medium text-[#475569] rounded-lg transition-all flex items-center gap-2 cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  {isUploadingImage ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 text-[#FF5A00] animate-spin" />
                      <span>Subiendo imagen...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 text-[#FF5A00]" />
                      <span>Cargar desde galería</span>
                    </>
                  )}
                </button>

                {uploadSuccessMsg && (
                  <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>{uploadSuccessMsg}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-[#0F172A] mb-1">
              Descripción del Producto <span className="text-[10px] text-[#64748B] font-normal">(Opcional)</span>
            </label>
            <textarea
              rows={2}
              placeholder="Detalles sobre el producto, características, presentación..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-xs text-[#0F172A] focus:outline-none focus:border-[#FF5A00] resize-none"
              disabled={isSubmitting}
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="px-5 py-2.5 bg-gradient-to-r from-[#FF5A00] to-[#FFA000] hover:from-[#E64C00] hover:to-[#E68A00] active:scale-[0.98] text-white text-xs font-bold rounded-lg shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Creando producto...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Crear Producto</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
