import { useMemo, useState } from 'react';
import { Download, Edit3, FolderPlus, PackagePlus, Plus, Search, Trash2, X } from 'lucide-react';
import { CategoryDefinition, Language, Product, ProductCategory, ProductUnit } from '../types/store';
import { t } from '../i18n/translations';
import {
  downloadCsv,
  formatBDT,
  formatQty,
  getCategoryLabel,
  getUnitLabel,
  isExpiringSoon,
} from '../utils/format';
import { PRODUCT_PHOTO_PRESETS, ProductIcon } from './ProductIcon';
import { UserRole } from '../hooks/useAdminAuth';

interface InventoryViewProps {
  products: Product[];
  categories: CategoryDefinition[];
  lang: Language;
  role?: UserRole;
  onAddProduct: (data: Omit<Product, 'id' | 'updatedAt'>) => void;
  onUpdateProduct: (id: string, data: Partial<Product>) => void;
  onDeleteProduct: (id: string) => void;
  onRestockProduct: (id: string, addedQty: number, newBuyPrice?: number) => void;
  onAddCategory: (nameBn: string, nameEn: string) => string;
  onDeleteCategory: (id: string) => void;
}

type StockFilter = 'all' | 'low' | 'out' | 'expiring';

export function InventoryView({
  products,
  categories,
  lang,
  role = 'admin',
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onRestockProduct,
  onAddCategory,
  onDeleteCategory,
}: InventoryViewProps) {
  const isStaff = role === 'staff';
  const dict = t(lang);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);

  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<ProductCategory>('grains');
  const [unit, setUnit] = useState<ProductUnit>('kg');
  const [buyPrice, setBuyPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [stock, setStock] = useState('');
  const [minStock, setMinStock] = useState('10');
  const [expiryDate, setExpiryDate] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  // Restock modal
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('');
  const [restockBuyPrice, setRestockBuyPrice] = useState('');

  // Category manager modal
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCatBn, setNewCatBn] = useState('');
  const [newCatEn, setNewCatEn] = useState('');

  const summary = useMemo(() => {
    const totalCost = products.reduce((sum, p) => sum + p.stock * p.buyPrice, 0);
    const lowCount = products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;
    const outCount = products.filter((p) => p.stock <= 0).length;
    return { totalCost, lowCount, outCount };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'low' && !(p.stock > 0 && p.stock <= p.minStock)) return false;
      if (filter === 'out' && p.stock > 0) return false;
      if (filter === 'expiring' && !isExpiringSoon(p.expiryDate)) return false;
      if (!q) return true;
      return (
        p.nameBn.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [products, search, filter]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setNameBn('');
    setNameEn('');
    setSku(`PR-${Math.floor(100 + Math.random() * 900)}`);
    setCategory('grains');
    setUnit('kg');
    setBuyPrice('');
    setSellPrice('');
    setStock('');
    setMinStock('10');
    setExpiryDate('');
    setImageUrl('');
    setShowProductForm(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setNameBn(p.nameBn);
    setNameEn(p.nameEn);
    setSku(p.sku);
    setCategory(p.category);
    setUnit(p.unit);
    setBuyPrice(String(p.buyPrice));
    setSellPrice(String(p.sellPrice));
    setStock(String(p.stock));
    setMinStock(String(p.minStock));
    setExpiryDate(p.expiryDate || '');
    setImageUrl(p.imageUrl || '');
    setShowProductForm(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, 128, 128);
          setImageUrl(canvas.toDataURL('image/jpeg', 0.8));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      nameBn: nameBn.trim() || nameEn.trim(),
      nameEn: nameEn.trim() || nameBn.trim(),
      sku: sku.trim(),
      category,
      unit,
      buyPrice: parseFloat(buyPrice) || 0,
      sellPrice: parseFloat(sellPrice) || 0,
      stock: parseFloat(stock) || 0,
      minStock: parseFloat(minStock) || 0,
      expiryDate: expiryDate || undefined,
      imageUrl: imageUrl.trim() || undefined,
    };

    if (editingProduct) {
      onUpdateProduct(editingProduct.id, payload);
    } else {
      onAddProduct(payload);
    }
    setShowProductForm(false);
  };

  const handleExportCsv = () => {
    const rows = [
      ['SKU', 'Name (BN)', 'Name (EN)', 'Category', 'Unit', 'Buy Price', 'Sell Price', 'Stock', 'Min Stock', 'Expiry'],
      ...products.map((p) => [
        p.sku,
        p.nameBn,
        p.nameEn,
        getCategoryLabel(p.category, 'en', categories),
        p.unit,
        String(p.buyPrice),
        String(p.sellPrice),
        String(p.stock),
        String(p.minStock),
        p.expiryDate || '',
      ]),
    ];
    downloadCsv('amardokan-inventory.csv', rows);
  };

  return (
    <div className="space-y-5">
      {/* Strip */}
      <div
        className={`grid grid-cols-1 ${
          isStaff ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
        } divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900`}
      >
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.inventory.totalProducts}</p>
          <p className="mt-1.5 font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100">{products.length}</p>
        </div>
        {!isStaff && (
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.inventory.inventoryCostValue}</p>
            <p className="mt-1.5 font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {formatBDT(summary.totalCost)}
            </p>
          </div>
        )}
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {dict.inventory.lowStockFilter} / {dict.inventory.outFilter}
          </p>
          <p className="mt-1.5 font-mono-num text-2xl font-bold text-amber-700 dark:text-amber-400">
            {summary.lowCount} / <span className="text-red-600 dark:text-red-400">{summary.outCount}</span>
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.common.search}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 overflow-x-auto">
            {(
              [
                { id: 'all', label: dict.common.all },
                { id: 'low', label: dict.inventory.lowStockFilter },
                { id: 'out', label: dict.inventory.outFilter },
                { id: 'expiring', label: dict.inventory.expiringFilter },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === f.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {!isStaff && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCategoryModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {lang === 'bn' ? 'নতুন ক্যাটাগরি' : 'Categories'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {dict.common.exportCsv}
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {dict.inventory.addProduct}
            </button>
          </div>
        )}
      </div>

      {/* Products Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3 font-medium">{lang === 'bn' ? 'পণ্য ও কোড' : 'Product & SKU'}</th>
                <th className="px-4 py-3 font-medium">{dict.inventory.category}</th>
                {!isStaff && (
                  <th className="px-4 py-3 text-right font-medium">{dict.inventory.buyPrice}</th>
                )}
                <th className="px-4 py-3 text-right font-medium">{dict.inventory.sellPrice}</th>
                {!isStaff && (
                  <th className="px-4 py-3 text-right font-medium">{dict.inventory.margin}</th>
                )}
                <th className="px-4 py-3 text-right font-medium">{dict.inventory.stock}</th>
                {!isStaff && (
                  <th className="px-5 py-3 text-right font-medium">{dict.common.actions}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isStaff ? 4 : 7} className="px-5 py-10 text-center text-slate-400 dark:text-slate-500">
                    {dict.common.noData}
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const margin =
                    p.buyPrice > 0 ? Math.round(((p.sellPrice - p.buyPrice) / p.buyPrice) * 100) : 0;
                  const out = p.stock <= 0;
                  const low = !out && p.stock <= p.minStock;
                  const expiring = isExpiringSoon(p.expiryDate);

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <ProductIcon
                            nameBn={p.nameBn}
                            nameEn={p.nameEn}
                            category={p.category}
                            imageUrl={p.imageUrl}
                          />
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {lang === 'bn' ? p.nameBn : p.nameEn}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num">
                              {p.sku}
                              {p.expiryDate && (
                                <span className={expiring ? 'text-red-600 dark:text-red-400 font-medium ml-2' : 'ml-2'}>
                                  · Exp: {p.expiryDate}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {getCategoryLabel(p.category, lang, categories)}
                      </td>
                      {!isStaff && (
                        <td className="px-4 py-3 text-right font-mono-num text-slate-600 dark:text-slate-400">
                          {formatBDT(p.buyPrice)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        {formatBDT(p.sellPrice)}/{getUnitLabel(p.unit, lang)}
                      </td>
                      {!isStaff && (
                        <td className="px-4 py-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                          {margin}%
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-mono-num font-semibold">
                        <span
                          className={
                            out ? 'text-red-600 dark:text-red-400' : low ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'
                          }
                        >
                          {formatQty(p.stock)} {getUnitLabel(p.unit, lang)}
                        </span>
                      </td>
                      {!isStaff && (
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRestockTarget(p);
                                setRestockQty('');
                                setRestockBuyPrice(String(p.buyPrice));
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 whitespace-nowrap"
                            >
                              <PackagePlus className="h-3 w-3" />
                              {dict.inventory.restock}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              aria-label="Edit product"
                              className="rounded-md border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(p.id)}
                              aria-label="Delete product"
                              className="rounded-md border border-slate-200 dark:border-slate-700 p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Product Modal */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {editingProduct ? dict.common.edit : dict.inventory.addProduct}
              </h3>
              <button type="button" onClick={() => setShowProductForm(false)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.productNameBn} *</label>
                <input
                  type="text"
                  required
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.productNameEn}</label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.sku}</label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400">{dict.inventory.category}</label>
                  <button
                    type="button"
                    onClick={() => setShowCategoryModal(true)}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    +{lang === 'bn' ? 'নতুন ক্যাটাগরি' : 'Add New'}
                  </button>
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.unit}</label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as ProductUnit)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                >
                  {(['kg', 'ltr', 'pcs', 'pkt', 'doz', 'btl'] as ProductUnit[]).map((u) => (
                    <option key={u} value={u}>
                      {getUnitLabel(u, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.expiryDate}</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 dark:[color-scheme:dark] font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.buyPrice} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={buyPrice}
                  onChange={(e) => setBuyPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.sellPrice} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={sellPrice}
                  onChange={(e) => setSellPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.stock} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.minStock}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-slate-600 dark:text-slate-400 mb-2">
                  {lang === 'bn' ? 'পণ্যের ছবি (অটো অথবা কাস্টম)' : 'Product Image (Auto or Custom)'}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <ProductIcon
                    nameBn={nameBn}
                    nameEn={nameEn}
                    category={category}
                    imageUrl={imageUrl}
                    size="lg"
                  />
                  {Object.values(PRODUCT_PHOTO_PRESETS).map((presetSrc, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setImageUrl(presetSrc)}
                      className={`h-9 w-9 overflow-hidden rounded-lg border transition-all ${
                        imageUrl === presetSrc
                          ? 'border-emerald-600 ring-2 ring-emerald-200 dark:ring-emerald-900'
                          : 'border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={presetSrc}
                        alt="Preset"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                  <label className="cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700">
                    {lang === 'bn' ? 'ছবি আপলোড' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {lang === 'bn' ? 'অটো' : 'Auto'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {dict.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Restock Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const qty = parseFloat(restockQty) || 0;
              if (qty <= 0) return;
              onRestockProduct(restockTarget.id, qty, parseFloat(restockBuyPrice) || undefined);
              setRestockTarget(null);
            }}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.inventory.restock}</h3>
              <button type="button" onClick={() => setRestockTarget(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'bn' ? restockTarget.nameBn : restockTarget.nameEn}
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'নতুন স্টক পরিমাণ' : 'Added Quantity'} (
                  {getUnitLabel(restockTarget.unit, lang)})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.buyPrice}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={restockBuyPrice}
                  onChange={(e) => setRestockBuyPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {dict.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Manager Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'নতুন ক্যাটাগরি যোগ ও তালিকা' : 'Manage Categories'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCatBn.trim() && !newCatEn.trim()) return;
                const createdId = onAddCategory(newCatBn, newCatEn);
                setCategory(createdId);
                setNewCatBn('');
                setNewCatEn('');
              }}
              className="space-y-3 text-xs border-b border-slate-100 dark:border-slate-800 pb-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'ক্যাটাগরির নাম (বাংলা) *' : 'Name (Bangla) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newCatBn}
                    onChange={(e) => setNewCatBn(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: বেকারি ও কেক' : 'e.g. বেকারি ও কেক'}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'নাম (English)' : 'Name (English)'}
                  </label>
                  <input
                    type="text"
                    value={newCatEn}
                    onChange={(e) => setNewCatEn(e.target.value)}
                    placeholder="e.g. Bakery & Cakes"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {lang === 'bn' ? 'ক্যাটাগরি যোগ করুন' : 'Add Category'}
                </button>
              </div>
            </form>

            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {categories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{cat.nameBn}</p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">{cat.nameEn}</p>
                  </div>
                  {cat.isSystem ? (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      {lang === 'bn' ? 'ডিফল্ট' : 'Default'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat.id)}
                      aria-label="Delete category"
                      className="rounded-md border border-slate-200 dark:border-slate-700 p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
