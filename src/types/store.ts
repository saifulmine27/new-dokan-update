export type Language = 'bn' | 'en';
export type ThemeMode = 'dark' | 'light';

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'baki'
  | 'inventory'
  | 'suppliers'
  | 'expenses'
  | 'reports'
  | 'settings';

export type ProductUnit = 'kg' | 'ltr' | 'pcs' | 'pkt' | 'doz' | 'btl';

export type ProductCategory = string;

export interface CategoryDefinition {
  id: string;
  nameBn: string;
  nameEn: string;
  isSystem?: boolean;
}

export interface Product {
  id: string;
  nameBn: string;
  nameEn: string;
  sku: string;
  category: ProductCategory;
  unit: ProductUnit;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  expiryDate?: string;
  imageUrl?: string;
  updatedAt: string;
}

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'rocket' | 'baki' | 'partial';

export interface SaleItem {
  productId: string;
  nameBn: string;
  nameEn: string;
  unit: ProductUnit;
  qty: number;
  buyPrice: number;
  sellPrice: number;
  lineTotal: number;
}

export interface SaleInvoice {
  id: string;
  invoiceNo: string;
  createdAt: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  customerId?: string;
  customerName?: string;
  note?: string;
  status: 'completed' | 'voided';
}

export interface BakiTransaction {
  id: string;
  customerId: string;
  type: 'due_added' | 'payment_received';
  amount: number;
  paymentMethod?: 'cash' | 'bkash' | 'nagad' | 'rocket';
  invoiceNo?: string;
  note: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  totalDue: number;
  totalSpent: number;
  lastTransactionAt: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  company: string;
  phone: string;
  address: string;
  totalPurchased: number;
  totalPaid: number;
  totalDue: number;
  createdAt: string;
}

export interface SupplierTransaction {
  id: string;
  supplierId: string;
  type: 'purchase' | 'payment';
  amount: number;
  paidNow?: number;
  paymentMethod: 'cash' | 'bkash' | 'nagad' | 'bank';
  note: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'salary'
  | 'transport'
  | 'snacks'
  | 'maintenance'
  | 'others';

export interface Expense {
  id: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  paymentMethod: 'cash' | 'bkash' | 'nagad';
  date: string;
  note?: string;
  createdAt: string;
}

export interface ShopSettings {
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
  receiptFooter: string;
  openingCash: number;
  language: Language;
  theme?: ThemeMode;
}

export interface AppState {
  categories: CategoryDefinition[];
  products: Product[];
  customers: Customer[];
  bakiTransactions: BakiTransaction[];
  sales: SaleInvoice[];
  suppliers: Supplier[];
  supplierTransactions: SupplierTransaction[];
  expenses: Expense[];
  settings: ShopSettings;
}
