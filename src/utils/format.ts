import {
  CategoryDefinition,
  Language,
  PaymentMethod,
  ProductCategory,
  ProductUnit,
  ExpenseCategory,
} from '../types/store';

export function formatBDT(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.round(showDecimals ? safe * 100 : safe) / (showDecimals ? 100 : 1));
  return `৳${formatted}`;
}

export function formatQty(qty: number): string {
  if (Number.isInteger(qty)) return String(qty);
  return Number(qty.toFixed(3)).toString();
}

export function formatDateTime(iso: string, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(iso: string, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

export function getLocalDateKey(isoOrDate: string | Date = new Date()): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateInvoiceNo(existingCount: number): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(existingCount + 1).padStart(4, '0');
  return `MEMO-${y}${m}${d}-${seq}`;
}

export function getUnitLabel(unit: ProductUnit, lang: Language): string {
  const map: Record<ProductUnit, { bn: string; en: string }> = {
    kg: { bn: 'কেজি', en: 'kg' },
    ltr: { bn: 'লিটার', en: 'L' },
    pcs: { bn: 'পিস', en: 'pcs' },
    pkt: { bn: 'প্যাকেট', en: 'pkt' },
    doz: { bn: 'ডজন', en: 'doz' },
    btl: { bn: 'বোতল', en: 'btl' },
  };
  return map[unit][lang];
}

export function getCategoryLabel(
  category: ProductCategory,
  lang: Language,
  categories?: CategoryDefinition[]
): string {
  if (categories) {
    const found = categories.find((c) => c.id === category);
    if (found) return lang === 'bn' ? found.nameBn : found.nameEn;
  }
  const map: Record<string, { bn: string; en: string }> = {
    grains: { bn: 'চাল, ডাল ও আটা', en: 'Grains & Staples' },
    oil_spices: { bn: 'তেল, চিনি ও মসলা', en: 'Oil, Sugar & Spices' },
    snacks_drinks: { bn: 'চা, নাস্তা ও পানীয়', en: 'Tea, Snacks & Drinks' },
    toiletries: { bn: 'সাবান ও পরিচ্ছন্নতা', en: 'Toiletries & Cleaning' },
    dairy_eggs: { bn: 'দুধ, ডিম ও ফ্রিজ', en: 'Dairy & Eggs' },
    others: { bn: 'অন্যান্য পণ্য', en: 'Others' },
  };
  return map[category]?.[lang] || category;
}

export function getPaymentLabel(method: PaymentMethod | 'bank', lang: Language): string {
  const map: Record<PaymentMethod | 'bank', { bn: string; en: string }> = {
    cash: { bn: 'নগদ ক্যাশ', en: 'Cash' },
    bkash: { bn: 'বিকাশ', en: 'bKash' },
    nagad: { bn: 'নগদ মোবাইল', en: 'Nagad' },
    rocket: { bn: 'রকেট', en: 'Rocket' },
    baki: { bn: 'সম্পূর্ণ বাকি', en: 'Full Baki' },
    partial: { bn: 'আংশিক বাকি', en: 'Partial Paid' },
    bank: { bn: 'ব্যাংক', en: 'Bank' },
  };
  return map[method][lang];
}

export function getExpenseCategoryLabel(category: ExpenseCategory, lang: Language): string {
  const map: Record<ExpenseCategory, { bn: string; en: string }> = {
    rent: { bn: 'দোকান ভাড়া', en: 'Shop Rent' },
    electricity: { bn: 'বিদ্যুৎ ও গ্যাস', en: 'Electricity & Gas' },
    salary: { bn: 'কর্মচারী বেতন', en: 'Staff Salary' },
    transport: { bn: 'ভ্যান ও পরিবহন', en: 'Transport / Van' },
    snacks: { bn: 'চা-নাস্তা আপ্যায়ন', en: 'Tea & Snacks' },
    maintenance: { bn: 'মেরামত ও পলিথিন', en: 'Repairs & Bags' },
    others: { bn: 'অন্যান্য খরচ', en: 'Other Expenses' },
  };
  return map[category][lang];
}

export function isExpiringSoon(expiryDate?: string, days = 20): boolean {
  if (!expiryDate) return false;
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return false;
  const now = new Date();
  const diffDays = (exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= days;
}

export function downloadCsv(filename: string, rows: string[][]): void {
  const csvContent = rows
    .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
