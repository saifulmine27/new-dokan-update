import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Minus, Plus, RotateCcw, Search, ShoppingBag, Trash2, UserPlus, CheckCircle2 } from 'lucide-react';
import {
  CategoryDefinition,
  Customer,
  Language,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductUnit,
  SaleInvoice,
  SaleItem,
} from '../types/store';
import { t } from '../i18n/translations';
import { formatBDT, formatQty, getCategoryLabel, getUnitLabel } from '../utils/format';
import { CompleteSalePayload } from '../hooks/useShopStore';
import { ProductIcon } from './ProductIcon';

interface PosViewProps {
  products: Product[];
  categories: CategoryDefinition[];
  customers: Customer[];
  lang: Language;
  onCompleteSale: (payload: CompleteSalePayload) => SaleInvoice;
  onShowReceipt: (invoice: SaleInvoice) => void;
}

export function PosView({
  products,
  categories,
  customers,
  lang,
  onCompleteSale,
  onShowReceipt,
}: PosViewProps) {
  const dict = t(lang);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ProductCategory | 'all'>('all');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidInput, setPaidInput] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerAddress, setNewCustomerAddress] = useState('');
  const [saleNote, setSaleNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [justAddedIds, setJustAddedIds] = useState<Record<string, boolean>>({});
  const addedTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const timers = addedTimersRef.current;
    return () => {
      Object.values(timers).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  // Custom uncatalogued khuchra item modal
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [customUnit, setCustomUnit] = useState<ProductUnit>('pcs');
  const [customPrice, setCustomPrice] = useState('');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.nameBn.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [products, category, search]);

  const triggerAddedFeedback = (productId: string) => {
    if (addedTimersRef.current[productId]) {
      clearTimeout(addedTimersRef.current[productId]);
    }
    setJustAddedIds((prev) => ({ ...prev, [productId]: true }));
    addedTimersRef.current[productId] = setTimeout(() => {
      setJustAddedIds((prev) => {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      });
      delete addedTimersRef.current[productId];
    }, 220);
  };

  const addProductToCart = (product: Product, qtyToAdd = 1) => {
    setErrorMsg('');
    if (product.stock <= 0) return;

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id);
      if (idx >= 0) {
        const current = prev[idx];
        const nextQty = Math.min(product.stock, Number((current.qty + qtyToAdd).toFixed(3)));
        const next = [...prev];
        next[idx] = {
          ...current,
          qty: nextQty,
          lineTotal: Math.round(nextQty * current.sellPrice),
        };
        return next;
      }
      const initialQty = Math.min(product.stock, qtyToAdd);
      return [
        ...prev,
        {
          productId: product.id,
          nameBn: product.nameBn,
          nameEn: product.nameEn,
          unit: product.unit,
          qty: initialQty,
          buyPrice: product.buyPrice,
          sellPrice: product.sellPrice,
          lineTotal: Math.round(initialQty * product.sellPrice),
        },
      ];
    });

    triggerAddedFeedback(product.id);
  };

  const updateCartItem = (index: number, nextQty: number, nextSellPrice?: number) => {
    setCart((prev) => {
      const target = prev[index];
      if (!target) return prev;
      if (nextQty <= 0) {
        return prev.filter((_, i) => i !== index);
      }
      const catalogProduct = products.find((p) => p.id === target.productId);
      const cappedQty = catalogProduct
        ? Math.min(catalogProduct.stock, Number(nextQty.toFixed(3)))
        : Number(nextQty.toFixed(3));
      const price = nextSellPrice !== undefined ? Math.max(0, nextSellPrice) : target.sellPrice;
      const next = [...prev];
      next[index] = {
        ...target,
        qty: cappedQty,
        sellPrice: price,
        lineTotal: Math.round(cappedQty * price),
      };
      return next;
    });
  };

  const addCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(customQty) || 1;
    const price = parseFloat(customPrice) || 0;
    if (!customName.trim() || price <= 0) return;

    setCart((prev) => [
      ...prev,
      {
        productId: `custom_${Date.now()}`,
        nameBn: customName.trim(),
        nameEn: customName.trim(),
        unit: customUnit,
        qty,
        buyPrice: Math.round(price * 0.85),
        sellPrice: price,
        lineTotal: Math.round(qty * price),
      },
    ]);
    setCustomName('');
    setCustomQty('1');
    setCustomPrice('');
    setShowCustomModal(false);
  };

  const subtotal = useMemo(() => cart.reduce((sum, i) => sum + i.lineTotal, 0), [cart]);
  const discount = Math.max(0, Math.min(subtotal, parseFloat(discountInput) || 0));
  const netTotal = Math.max(0, subtotal - discount);

  const paidNow =
    paymentMethod === 'baki'
      ? 0
      : paymentMethod === 'partial'
        ? Math.max(0, Math.min(netTotal, parseFloat(paidInput) || 0))
        : netTotal;
  const dueRemaining = Math.max(0, netTotal - paidNow);

  const handleCheckout = () => {
    setErrorMsg('');
    if (cart.length === 0) {
      setErrorMsg(lang === 'bn' ? 'আগে কমপক্ষে একটি পণ্য যোগ করুন।' : 'Please add at least one item.');
      return;
    }

    const invalidPriceItem = cart.find((i) => !Number.isFinite(i.sellPrice) || i.sellPrice <= 0);
    if (invalidPriceItem) {
      setErrorMsg(
        lang === 'bn'
          ? `${invalidPriceItem.nameBn}-এর সঠিক MRP (০-এর বেশি) লিখুন।`
          : `Enter a valid MRP (> 0) for ${invalidPriceItem.nameEn}.`
      );
      return;
    }

    if (dueRemaining > 0) {
      if (creatingCustomer) {
        if (!newCustomerName.trim()) {
          setErrorMsg(
            lang === 'bn' ? 'বাকি ক্রেতার নাম লিখুন।' : 'Please enter the customer name for Baki.'
          );
          return;
        }
      } else if (!selectedCustomerId) {
        setErrorMsg(
          lang === 'bn'
            ? 'বাকি বিক্রির জন্য ক্রেতা সিলেক্ট করুন বা নতুন ক্রেতা যোগ করুন।'
            : 'Select a customer or add a new one for Baki sale.'
        );
        return;
      }
    }

    const invoice = onCompleteSale({
      items: cart,
      discount,
      paymentMethod,
      paidAmount: paidNow,
      customerId: creatingCustomer ? undefined : selectedCustomerId || undefined,
      newCustomer: creatingCustomer
        ? {
            name: newCustomerName,
            phone: newCustomerPhone,
            address: newCustomerAddress,
          }
        : undefined,
      note: saleNote,
    });

    setCart([]);
    setPriceDrafts({});
    setDiscountInput('');
    setPaidInput('');
    setSaleNote('');
    setPaymentMethod('cash');
    setCreatingCustomer(false);
    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewCustomerAddress('');
    onShowReceipt(invoice);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Catalog Picker */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.pos.searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowCustomModal(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {dict.pos.customItem}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === 'all'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {dict.common.all}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {lang === 'bn' ? cat.nameBn : cat.nameEn}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredProducts.map((product) => {
            const outOfStock = product.stock <= 0;
            const lowStock = !outOfStock && product.stock <= product.minStock;
            const isWeight = product.unit === 'kg' || product.unit === 'ltr';
            const justAdded = Boolean(justAddedIds[product.id]);
            const inCartQty = cart.find((c) => c.productId === product.id)?.qty || 0;

            return (
              <div
                key={product.id}
                role={outOfStock ? undefined : 'button'}
                tabIndex={outOfStock ? -1 : 0}
                onClick={() => {
                  if (!outOfStock) addProductToCart(product, 1);
                }}
                onKeyDown={(e) => {
                  if (!outOfStock && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                    e.preventDefault();
                    addProductToCart(product, 1);
                  }
                }}
                className={`rounded-xl border p-3.5 flex flex-col justify-between transition-all duration-100 select-none ${
                  outOfStock
                    ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-60 cursor-not-allowed'
                    : justAdded
                      ? 'border-emerald-500 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/30 scale-[0.98] cursor-pointer'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-400 dark:hover:border-emerald-600 active:scale-[0.98] cursor-pointer group'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 text-left min-w-0">
                      <ProductIcon
                        nameBn={product.nameBn}
                        nameEn={product.nameEn}
                        category={product.category}
                        imageUrl={product.imageUrl}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 leading-snug">
                          {lang === 'bn' ? product.nameBn : product.nameEn}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {product.sku} · {getCategoryLabel(product.category, lang, categories)}
                        </p>
                      </div>
                    </div>
                    <p className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                      {formatBDT(product.sellPrice)}/{getUnitLabel(product.unit, lang)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <span
                        className={`font-medium ${
                          outOfStock
                            ? 'text-red-600 dark:text-red-400'
                            : lowStock
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {outOfStock
                          ? dict.pos.outOfStock
                          : `${dict.pos.inStock} ${formatQty(product.stock)} ${getUnitLabel(product.unit, lang)}`}
                      </span>
                      {inCartQty > 0 && (
                        <span className="font-mono-num text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          · {lang === 'bn' ? 'বিলে:' : 'In bill:'} {formatQty(inCartQty)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={(e) => {
                        e.stopPropagation();
                        addProductToCart(product, 1);
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-40 transition-colors duration-100 whitespace-nowrap shrink-0 ${
                        justAdded
                          ? 'bg-emerald-600 text-white'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/80'
                      }`}
                    >
                      {justAdded ? (
                        <>
                          <Check className="h-3 w-3" />
                          {lang === 'bn' ? 'যোগ হয়েছে' : 'Added'}
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3" />
                          {lang === 'bn' ? 'যোগ' : 'Add'}
                        </>
                      )}
                    </button>
                  </div>

                  {isWeight && !outOfStock && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {[
                        { label: product.unit === 'kg' ? '২৫০g' : '২৫০ml', val: 0.25 },
                        { label: product.unit === 'kg' ? '৫০০g' : '৫০০ml', val: 0.5 },
                        { label: `১ ${getUnitLabel(product.unit, lang)}`, val: 1 },
                        { label: `২ ${getUnitLabel(product.unit, lang)}`, val: 2 },
                      ].map((q) => (
                        <button
                          key={q.val}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addProductToCart(product, q.val);
                          }}
                          className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-400 dark:hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                        >
                          +{q.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {filteredProducts.length === 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {dict.common.noData}
          </div>
        )}
      </div>

      {/* Right: Checkout / Bill Cart */}
      <div className="lg:col-span-5 xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.pos.cartTitle}</h2>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setPriceDrafts({});
              }}
              className="text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 whitespace-nowrap"
            >
              {dict.pos.clearCart}
            </button>
          )}
        </div>

        <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 px-4">
          {cart.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">{dict.pos.emptyCart}</div>
          ) : (
            cart.map((item, idx) => {
              const catalogProduct = products.find((p) => p.id === item.productId);
              const draftKey = item.productId;
              const priceValue =
                priceDrafts[draftKey] !== undefined ? priceDrafts[draftKey] : String(item.sellPrice);
              const mrpChanged =
                catalogProduct !== undefined && item.sellPrice !== catalogProduct.sellPrice;
              const rowJustAdded = Boolean(justAddedIds[item.productId]);

              return (
                <div
                  key={`${item.productId}-${idx}`}
                  className={`py-3 space-y-2.5 transition-colors duration-150 ${
                    rowJustAdded ? 'bg-emerald-50/70 dark:bg-emerald-950/35 -mx-4 px-4' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ProductIcon
                        nameBn={item.nameBn}
                        nameEn={item.nameEn}
                        category={catalogProduct?.category || 'others'}
                        imageUrl={catalogProduct?.imageUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {lang === 'bn' ? item.nameBn : item.nameEn}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                          <span>
                            {formatBDT(item.sellPrice)} / {getUnitLabel(item.unit, lang)}
                          </span>
                          {mrpChanged && catalogProduct && (
                            <span className="line-through text-slate-400 dark:text-slate-500">
                              {formatBDT(catalogProduct.sellPrice)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPriceDrafts((prev) => {
                          const copy = { ...prev };
                          delete copy[draftKey];
                          return copy;
                        });
                        updateCartItem(idx, 0);
                      }}
                      aria-label="Remove item"
                      className="text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Qty + Editable MRP + Line Total */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartItem(
                            idx,
                            Number((item.qty - (item.unit === 'kg' || item.unit === 'ltr' ? 0.25 : 1)).toFixed(3))
                          )
                        }
                        className="rounded border border-slate-200 dark:border-slate-700 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={item.qty}
                        onChange={(e) => updateCartItem(idx, parseFloat(e.target.value) || 0)}
                        className="w-14 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 text-center text-xs text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateCartItem(
                            idx,
                            Number((item.qty + (item.unit === 'kg' || item.unit === 'ltr' ? 0.25 : 1)).toFixed(3))
                          )
                        }
                        className="rounded border border-slate-200 dark:border-slate-700 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-0.5">
                        {getUnitLabel(item.unit, lang)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <label
                        htmlFor={`cart-mrp-${idx}`}
                        className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
                      >
                        {lang === 'bn' ? 'দর/MRP ৳' : 'MRP ৳'}
                      </label>
                      <input
                        id={`cart-mrp-${idx}`}
                        type="number"
                        step="any"
                        min="0"
                        value={priceValue}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setPriceDrafts((prev) => ({ ...prev, [draftKey]: raw }));
                          const parsed = raw.trim() === '' ? 0 : parseFloat(raw);
                          updateCartItem(
                            idx,
                            item.qty,
                            Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
                          );
                        }}
                        onBlur={() => {
                          setPriceDrafts((prev) => {
                            const copy = { ...prev };
                            delete copy[draftKey];
                            return copy;
                          });
                        }}
                        className={`w-20 rounded border px-1.5 py-1 text-right text-xs font-mono-num focus:outline-none ${
                          mrpChanged
                            ? 'border-amber-400 dark:border-amber-600 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 focus:border-amber-500'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500'
                        }`}
                      />
                      {mrpChanged && catalogProduct && (
                        <button
                          type="button"
                          onClick={() => {
                            setPriceDrafts((prev) => {
                              const copy = { ...prev };
                              delete copy[draftKey];
                              return copy;
                            });
                            updateCartItem(idx, item.qty, catalogProduct.sellPrice);
                          }}
                          title={
                            lang === 'bn'
                              ? `আগের MRP (${formatBDT(catalogProduct.sellPrice)}) ফিরিয়ে আনুন`
                              : `Reset to ${formatBDT(catalogProduct.sellPrice)}`
                          }
                          aria-label={lang === 'bn' ? 'আগের MRP ফিরিয়ে আনুন' : 'Reset MRP'}
                          className="rounded border border-slate-200 dark:border-slate-700 p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <p className="font-mono-num text-xs font-bold text-slate-900 dark:text-slate-100 ml-auto">
                      {formatBDT(item.lineTotal)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Totals & Payment */}
        <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/60 dark:bg-slate-800/40 rounded-b-xl">
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>{dict.pos.subtotal}</span>
              <span className="font-mono-num font-medium text-slate-800 dark:text-slate-200">{formatBDT(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
              <span>{dict.pos.discount}</span>
              <input
                type="number"
                min="0"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder="0"
                className="w-24 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-right text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100">
              <span>{dict.pos.netTotal}</span>
              <span className="font-mono-num text-emerald-700 dark:text-emerald-400">{formatBDT(netTotal)}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {dict.pos.paymentMethod}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'cash', label: lang === 'bn' ? 'নগদ' : 'Cash' },
                  { id: 'bkash', label: lang === 'bn' ? 'বিকাশ' : 'bKash' },
                  { id: 'nagad', label: lang === 'bn' ? 'নগদ App' : 'Nagad' },
                  { id: 'rocket', label: lang === 'bn' ? 'রকেট' : 'Rocket' },
                  { id: 'partial', label: lang === 'bn' ? 'আংশিক' : 'Partial' },
                  { id: 'baki', label: lang === 'bn' ? 'বাকি' : 'Baki' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    paymentMethod === m.id
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === 'partial' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.pos.paidNow}</label>
                <input
                  type="number"
                  min="0"
                  max={netTotal}
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.pos.dueRemaining}</label>
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 font-mono-num font-semibold text-red-700 dark:text-red-300">
                  {formatBDT(dueRemaining)}
                </div>
              </div>
            </div>
          )}

          {(paymentMethod === 'baki' || paymentMethod === 'partial') && (
            <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {dict.pos.selectCustomer}
                </span>
                <button
                  type="button"
                  onClick={() => setCreatingCustomer((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <UserPlus className="h-3 w-3" />
                  {creatingCustomer
                    ? lang === 'bn'
                      ? 'তালিকা থেকে নিন'
                      : 'Pick Existing'
                    : dict.pos.newCustomerInline}
                </button>
              </div>

              {creatingCustomer ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder={dict.pos.customerName}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                      placeholder={dict.common.phone}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newCustomerAddress}
                      onChange={(e) => setNewCustomerAddress(e.target.value)}
                      placeholder={dict.common.address}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">
                    {lang === 'bn' ? '-- ক্রেতা নির্বাচন করুন --' : '-- Choose customer --'}
                  </option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone || 'N/A'}) — {lang === 'bn' ? 'বাকি:' : 'Due:'}{' '}
                      {formatBDT(c.totalDue)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <input
            type="text"
            value={saleNote}
            onChange={(e) => setSaleNote(e.target.value)}
            placeholder={lang === 'bn' ? 'নোট (ঐচ্ছিক)...' : 'Optional note...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
          />

          {errorMsg && (
            <p className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300">
              {errorMsg}
            </p>
          )}

          <button
            type="button"
            onClick={handleCheckout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
          >
            <CheckCircle2 className="h-4 w-4" />
            {dict.pos.completeSale}
          </button>
        </div>
      </div>

      {/* Quick Custom Khuchra Item Modal */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={addCustomItem}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.pos.customItem}</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'পণ্যের নাম' : 'Item Name'}
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: ধনেপাতা ও কাঁচামরিচ' : 'e.g. Coriander & Chili'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'পরিমাণ' : 'Qty'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.inventory.unit}</label>
                  <select
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value as ProductUnit)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  >
                    {(['pcs', 'kg', 'ltr', 'pkt', 'doz', 'btl'] as ProductUnit[]).map((u) => (
                      <option key={u} value={u}>
                        {getUnitLabel(u, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'দর (৳)' : 'Price (৳)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {lang === 'bn' ? 'বিলে যোগ করুন' : 'Add to Bill'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
