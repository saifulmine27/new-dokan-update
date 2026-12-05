import { useEffect, useState, useCallback } from 'react';
import {
  AppState,
  Customer,
  Expense,
  Language,
  PaymentMethod,
  Product,
  SaleInvoice,
  SaleItem,
  ShopSettings,
  Supplier,
  ThemeMode,
} from '../types/store';
import { createSeedState, DEFAULT_CATEGORIES } from '../data/seedData';
import { createId, generateInvoiceNo } from '../utils/format';

const STORAGE_KEY = 'amardokan_v1_state';

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.products) && parsed.settings) {
        return {
          ...parsed,
          settings: {
            ...parsed.settings,
            theme: parsed.settings.theme === 'light' ? 'light' : 'dark',
          },
          categories:
            Array.isArray(parsed.categories) && parsed.categories.length > 0
              ? parsed.categories
              : DEFAULT_CATEGORIES,
        };
      }
    }
  } catch {
    // Fallback to seed state if storage is corrupted
  }
  return createSeedState();
}

export interface CompleteSalePayload {
  items: SaleItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  customerId?: string;
  newCustomer?: { name: string; phone: string; address: string };
  note?: string;
}

export function useShopStore() {
  const [state, setState] = useState<AppState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [state]);

  const theme: ThemeMode = state.settings.theme === 'light' ? 'light' : 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const setLanguage = useCallback((language: Language) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, language },
    }));
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, theme: nextTheme },
    }));
  }, []);

  const updateSettings = useCallback((next: Partial<ShopSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...next },
    }));
  }, []);

  const completeSale = useCallback((payload: CompleteSalePayload): SaleInvoice => {
    const nowIso = new Date().toISOString();
    let createdInvoice!: SaleInvoice;

    setState((prev) => {
      const subtotal = payload.items.reduce((acc, item) => acc + item.lineTotal, 0);
      const safeDiscount = Math.max(0, Math.min(subtotal, payload.discount));
      const total = Math.max(0, subtotal - safeDiscount);

      let paidAmount = total;
      if (payload.paymentMethod === 'baki') {
        paidAmount = 0;
      } else if (payload.paymentMethod === 'partial') {
        paidAmount = Math.max(0, Math.min(total, payload.paidAmount));
      }
      const dueAmount = Math.max(0, total - paidAmount);

      let resolvedCustomerId = payload.customerId;
      let resolvedCustomerName: string | undefined;
      let updatedCustomers = [...prev.customers];
      const updatedBakiTx = [...prev.bakiTransactions];

      if (payload.newCustomer && payload.newCustomer.name.trim()) {
        const newCust: Customer = {
          id: createId('cust'),
          name: payload.newCustomer.name.trim(),
          phone: payload.newCustomer.phone.trim(),
          address: payload.newCustomer.address.trim(),
          totalDue: 0,
          totalSpent: 0,
          lastTransactionAt: nowIso,
          createdAt: nowIso,
        };
        updatedCustomers = [newCust, ...updatedCustomers];
        resolvedCustomerId = newCust.id;
        resolvedCustomerName = newCust.name;
      } else if (resolvedCustomerId) {
        const found = updatedCustomers.find((c) => c.id === resolvedCustomerId);
        resolvedCustomerName = found?.name;
      }

      const invoiceNo = generateInvoiceNo(prev.sales.length);
      createdInvoice = {
        id: createId('sale'),
        invoiceNo,
        createdAt: nowIso,
        items: payload.items,
        subtotal,
        discount: safeDiscount,
        total,
        paidAmount,
        dueAmount,
        paymentMethod: payload.paymentMethod,
        customerId: resolvedCustomerId,
        customerName: resolvedCustomerName,
        note: payload.note?.trim() || undefined,
        status: 'completed',
      };

      // Deduct stock from catalog products
      const updatedProducts = prev.products.map((p) => {
        const soldQty = payload.items
          .filter((it) => it.productId === p.id)
          .reduce((sum, it) => sum + it.qty, 0);
        if (soldQty <= 0) return p;
        return {
          ...p,
          stock: Math.max(0, Number((p.stock - soldQty).toFixed(3))),
          updatedAt: nowIso,
        };
      });

      // Update customer ledger if selected
      if (resolvedCustomerId) {
        updatedCustomers = updatedCustomers.map((c) =>
          c.id === resolvedCustomerId
            ? {
                ...c,
                totalDue: Math.max(0, c.totalDue + dueAmount),
                totalSpent: c.totalSpent + total,
                lastTransactionAt: nowIso,
              }
            : c
        );

        if (dueAmount > 0) {
          updatedBakiTx.unshift({
            id: createId('bt'),
            customerId: resolvedCustomerId,
            type: 'due_added',
            amount: dueAmount,
            invoiceNo,
            note: payload.note?.trim() || `${invoiceNo} বিল বাকি`,
            createdAt: nowIso,
          });
        }
      }

      return {
        ...prev,
        products: updatedProducts,
        customers: updatedCustomers,
        bakiTransactions: updatedBakiTx,
        sales: [createdInvoice, ...prev.sales],
      };
    });

    return createdInvoice;
  }, []);

  const voidSale = useCallback((invoiceId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.sales.find((s) => s.id === invoiceId);
      if (!target || target.status === 'voided') return prev;

      const updatedProducts = prev.products.map((p) => {
        const restoreQty = target.items
          .filter((it) => it.productId === p.id)
          .reduce((sum, it) => sum + it.qty, 0);
        if (restoreQty <= 0) return p;
        return {
          ...p,
          stock: Number((p.stock + restoreQty).toFixed(3)),
          updatedAt: nowIso,
        };
      });

      let updatedCustomers = prev.customers;
      const updatedBakiTx = [...prev.bakiTransactions];

      if (target.customerId && target.dueAmount > 0) {
        updatedCustomers = prev.customers.map((c) =>
          c.id === target.customerId
            ? {
                ...c,
                totalDue: Math.max(0, c.totalDue - target.dueAmount),
                totalSpent: Math.max(0, c.totalSpent - target.total),
                lastTransactionAt: nowIso,
              }
            : c
        );
        updatedBakiTx.unshift({
          id: createId('bt'),
          customerId: target.customerId,
          type: 'payment_received',
          amount: target.dueAmount,
          invoiceNo: target.invoiceNo,
          note: `${target.invoiceNo} মেমো বাতিল / ফেরত`,
          createdAt: nowIso,
        });
      }

      return {
        ...prev,
        products: updatedProducts,
        customers: updatedCustomers,
        bakiTransactions: updatedBakiTx,
        sales: prev.sales.map((s) => (s.id === invoiceId ? { ...s, status: 'voided' } : s)),
      };
    });
  }, []);

  const addProduct = useCallback(
    (data: Omit<Product, 'id' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        products: [
          {
            ...data,
            id: createId('prod'),
            updatedAt: nowIso,
          },
          ...prev.products,
        ],
      }));
    },
    []
  );

  const updateProduct = useCallback((id: string, data: Partial<Product>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id ? { ...p, ...data, updatedAt: nowIso } : p
      ),
    }));
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  }, []);

  const restockProduct = useCallback((id: string, addedQty: number, newBuyPrice?: number) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id
          ? {
              ...p,
              stock: Number((p.stock + addedQty).toFixed(3)),
              buyPrice: newBuyPrice !== undefined && newBuyPrice > 0 ? newBuyPrice : p.buyPrice,
              updatedAt: nowIso,
            }
          : p
      ),
    }));
  }, []);

  const addCustomer = useCallback(
    (data: { name: string; phone: string; address: string; initialDue?: number }) => {
      const nowIso = new Date().toISOString();
      const initialDue = Math.max(0, data.initialDue || 0);
      const newCust: Customer = {
        id: createId('cust'),
        name: data.name.trim(),
        phone: data.phone.trim(),
        address: data.address.trim(),
        totalDue: initialDue,
        totalSpent: initialDue,
        lastTransactionAt: nowIso,
        createdAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        customers: [newCust, ...prev.customers],
        bakiTransactions:
          initialDue > 0
            ? [
                {
                  id: createId('bt'),
                  customerId: newCust.id,
                  type: 'due_added',
                  amount: initialDue,
                  note: 'পূর্বের খাতার জের',
                  createdAt: nowIso,
                },
                ...prev.bakiTransactions,
              ]
            : prev.bakiTransactions,
      }));
    },
    []
  );

  const collectBakiPayment = useCallback(
    (
      customerId: string,
      amount: number,
      paymentMethod: 'cash' | 'bkash' | 'nagad' | 'rocket',
      note: string
    ) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const cust = prev.customers.find((c) => c.id === customerId);
        if (!cust || amount <= 0) return prev;
        const applied = Math.min(cust.totalDue, amount);
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === customerId
              ? {
                  ...c,
                  totalDue: Math.max(0, c.totalDue - applied),
                  lastTransactionAt: nowIso,
                }
              : c
          ),
          bakiTransactions: [
            {
              id: createId('bt'),
              customerId,
              type: 'payment_received',
              amount: applied,
              paymentMethod,
              note: note.trim() || 'বাকি টাকা জমা',
              createdAt: nowIso,
            },
            ...prev.bakiTransactions,
          ],
        };
      });
    },
    []
  );

  const addDirectBaki = useCallback((customerId: string, amount: number, note: string) => {
    const nowIso = new Date().toISOString();
    if (amount <= 0) return;
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? {
              ...c,
              totalDue: c.totalDue + amount,
              totalSpent: c.totalSpent + amount,
              lastTransactionAt: nowIso,
            }
          : c
      ),
      bakiTransactions: [
        {
          id: createId('bt'),
          customerId,
          type: 'due_added',
          amount,
          note: note.trim() || 'হাতে লেখা বাকি',
          createdAt: nowIso,
        },
        ...prev.bakiTransactions,
      ],
    }));
  }, []);

  const addSupplier = useCallback(
    (data: Omit<Supplier, 'id' | 'totalPurchased' | 'totalPaid' | 'totalDue' | 'createdAt'> & { initialDue?: number }) => {
      const nowIso = new Date().toISOString();
      const due = Math.max(0, data.initialDue || 0);
      const supplier: Supplier = {
        id: createId('sup'),
        name: data.name.trim(),
        company: data.company.trim(),
        phone: data.phone.trim(),
        address: data.address.trim(),
        totalPurchased: due,
        totalPaid: 0,
        totalDue: due,
        createdAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        suppliers: [supplier, ...prev.suppliers],
        supplierTransactions:
          due > 0
            ? [
                {
                  id: createId('st'),
                  supplierId: supplier.id,
                  type: 'purchase',
                  amount: due,
                  paidNow: 0,
                  paymentMethod: 'cash',
                  note: 'পূর্বের খাতার দেনা',
                  createdAt: nowIso,
                },
                ...prev.supplierTransactions,
              ]
            : prev.supplierTransactions,
      }));
    },
    []
  );

  const recordSupplierPurchase = useCallback(
    (
      supplierId: string,
      billAmount: number,
      paidNow: number,
      paymentMethod: 'cash' | 'bkash' | 'nagad' | 'bank',
      note: string
    ) => {
      const nowIso = new Date().toISOString();
      if (billAmount <= 0) return;
      const safePaid = Math.max(0, Math.min(billAmount, paidNow));
      const addedDue = billAmount - safePaid;

      setState((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) =>
          s.id === supplierId
            ? {
                ...s,
                totalPurchased: s.totalPurchased + billAmount,
                totalPaid: s.totalPaid + safePaid,
                totalDue: s.totalDue + addedDue,
              }
            : s
        ),
        supplierTransactions: [
          {
            id: createId('st'),
            supplierId,
            type: 'purchase',
            amount: billAmount,
            paidNow: safePaid,
            paymentMethod,
            note: note.trim() || 'পাইকারি মালামাল ক্রয়',
            createdAt: nowIso,
          },
          ...prev.supplierTransactions,
        ],
      }));
    },
    []
  );

  const paySupplierDue = useCallback(
    (
      supplierId: string,
      amount: number,
      paymentMethod: 'cash' | 'bkash' | 'nagad' | 'bank',
      note: string
    ) => {
      const nowIso = new Date().toISOString();
      if (amount <= 0) return;
      setState((prev) => {
        const sup = prev.suppliers.find((s) => s.id === supplierId);
        if (!sup) return prev;
        const applied = Math.min(sup.totalDue, amount);
        return {
          ...prev,
          suppliers: prev.suppliers.map((s) =>
            s.id === supplierId
              ? {
                  ...s,
                  totalPaid: s.totalPaid + applied,
                  totalDue: Math.max(0, s.totalDue - applied),
                }
              : s
          ),
          supplierTransactions: [
            {
              id: createId('st'),
              supplierId,
              type: 'payment',
              amount: applied,
              paymentMethod,
              note: note.trim() || 'মহাজনকে দেনা পরিশোধ',
              createdAt: nowIso,
            },
            ...prev.supplierTransactions,
          ],
        };
      });
    },
    []
  );

  const addExpense = useCallback((data: Omit<Expense, 'id' | 'createdAt'>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      expenses: [
        {
          ...data,
          id: createId('exp'),
          createdAt: nowIso,
        },
        ...prev.expenses,
      ],
    }));
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
  }, []);

  const addCategory = useCallback((nameBn: string, nameEn: string): string => {
    const id = createId('cat');
    const bn = nameBn.trim() || nameEn.trim();
    const en = nameEn.trim() || nameBn.trim();
    setState((prev) => ({
      ...prev,
      categories: [
        ...prev.categories,
        {
          id,
          nameBn: bn,
          nameEn: en,
          isSystem: false,
        },
      ],
    }));
    return id;
  }, []);

  const deleteCategory = useCallback((categoryId: string) => {
    setState((prev) => {
      const target = prev.categories.find((c) => c.id === categoryId);
      if (!target || target.isSystem) return prev;
      return {
        ...prev,
        categories: prev.categories.filter((c) => c.id !== categoryId),
        products: prev.products.map((p) =>
          p.category === categoryId ? { ...p, category: 'others' } : p
        ),
      };
    });
  }, []);

  const importBackupState = useCallback((rawJson: string): boolean => {
    try {
      const parsed = JSON.parse(rawJson) as AppState;
      if (
        parsed &&
        Array.isArray(parsed.products) &&
        Array.isArray(parsed.sales) &&
        Array.isArray(parsed.customers) &&
        parsed.settings
      ) {
        setState({
          ...parsed,
          settings: {
            ...parsed.settings,
            theme: parsed.settings.theme === 'light' ? 'light' : 'dark',
          },
          categories:
            Array.isArray(parsed.categories) && parsed.categories.length > 0
              ? parsed.categories
              : DEFAULT_CATEGORIES,
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const resetToDemo = useCallback(() => {
    setState(createSeedState());
  }, []);

  const clearAllData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      categories: DEFAULT_CATEGORIES,
      products: [],
      customers: [],
      bakiTransactions: [],
      sales: [],
      suppliers: [],
      supplierTransactions: [],
      expenses: [],
    }));
  }, []);

  return {
    state,
    theme,
    setLanguage,
    setTheme,
    updateSettings,
    completeSale,
    voidSale,
    addProduct,
    updateProduct,
    deleteProduct,
    restockProduct,
    addCategory,
    deleteCategory,
    addCustomer,
    collectBakiPayment,
    addDirectBaki,
    addSupplier,
    recordSupplierPurchase,
    paySupplierDue,
    addExpense,
    deleteExpense,
    importBackupState,
    resetToDemo,
    clearAllData,
  };
}
