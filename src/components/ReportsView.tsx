import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Download, Printer, RotateCcw, Search } from 'lucide-react';
import { AppState, ProductCategory, SaleInvoice } from '../types/store';
import { t } from '../i18n/translations';
import {
  downloadCsv,
  formatBDT,
  formatDateShort,
  formatDateTime,
  formatQty,
  getCategoryLabel,
  getExpenseCategoryLabel,
  getLocalDateKey,
  getPaymentLabel,
} from '../utils/format';
import { PieChartCard, PieSlice } from './PieChartCard';
import { SalesProfitChartCard, SalesProfitPoint } from './SalesProfitChartCard';

interface ReportsViewProps {
  state: AppState;
  onShowReceipt: (invoice: SaleInvoice) => void;
  onVoidSale: (invoiceId: string) => void;
}

type RangeFilter = 'today' | 'weekly' | 'monthly' | 'all';

export function ReportsView({ state, onShowReceipt, onVoidSale }: ReportsViewProps) {
  const lang = state.settings.language;
  const dict = t(lang);
  const [range, setRange] = useState<RangeFilter>('weekly');
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(() => getLocalDateKey().slice(0, 7));
  const [search, setSearch] = useState('');
  const [voidCandidate, setVoidCandidate] = useState<SaleInvoice | null>(null);

  const { rangeStartKey, rangeEndKey, rangeLabel } = useMemo(() => {
    const today = new Date();
    const todayKey = getLocalDateKey(today);

    if (range === 'today') {
      return {
        rangeStartKey: todayKey,
        rangeEndKey: todayKey,
        rangeLabel:
          lang === 'bn'
            ? `দৈনিক রিপোর্ট · ${formatDateShort(todayKey, lang)}`
            : `Daily Report · ${formatDateShort(todayKey, lang)}`,
      };
    }

    if (range === 'weekly') {
      const end = new Date();
      end.setDate(end.getDate() - weekOffset * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      const sKey = getLocalDateKey(start);
      const eKey = getLocalDateKey(end);
      return {
        rangeStartKey: sKey,
        rangeEndKey: eKey,
        rangeLabel: `${lang === 'bn' ? 'সাপ্তাহিক রিপোর্ট' : 'Weekly Report'} · ${formatDateShort(sKey, lang)} - ${formatDateShort(eKey, lang)}`,
      };
    }

    if (range === 'monthly') {
      const [yStr, mStr] = selectedMonth.split('-');
      const year = Number(yStr) || today.getFullYear();
      const monthIdx = (Number(mStr) || today.getMonth() + 1) - 1;
      const firstDay = new Date(year, monthIdx, 1);
      const lastDay = new Date(year, monthIdx + 1, 0);
      const sKey = getLocalDateKey(firstDay);
      const eKey = getLocalDateKey(lastDay);
      const monthTitle = firstDay.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
        month: 'long',
        year: 'numeric',
      });
      return {
        rangeStartKey: sKey,
        rangeEndKey: eKey,
        rangeLabel: `${lang === 'bn' ? 'মাসিক রিপোর্ট' : 'Monthly Report'} · ${monthTitle}`,
      };
    }

    return {
      rangeStartKey: '1970-01-01',
      rangeEndKey: '2999-12-31',
      rangeLabel: lang === 'bn' ? 'সর্বমোট রিপোর্ট (সব সময়)' : 'All-Time Report',
    };
  }, [range, weekOffset, selectedMonth, lang]);

  const analytics = useMemo(() => {
    const inRangeSales = state.sales.filter((s) => {
      if (s.status !== 'completed') return false;
      const k = getLocalDateKey(s.createdAt);
      return k >= rangeStartKey && k <= rangeEndKey;
    });
    const inRangeExpenses = state.expenses.filter(
      (e) => e.date >= rangeStartKey && e.date <= rangeEndKey
    );

    const grossSales = inRangeSales.reduce((sum, s) => sum + s.total, 0);
    const cogs = inRangeSales.reduce(
      (sum, s) => sum + s.items.reduce((acc, it) => acc + it.buyPrice * it.qty, 0),
      0
    );
    const totalDiscounts = inRangeSales.reduce((sum, s) => sum + s.discount, 0);
    const grossProfit = grossSales - cogs;
    const totalExpenses = inRangeExpenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;

    const topMap = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    inRangeSales.forEach((s) => {
      s.items.forEach((it) => {
        const key = it.productId;
        const prev = topMap.get(key) || {
          name: lang === 'bn' ? it.nameBn : it.nameEn,
          qty: 0,
          revenue: 0,
          profit: 0,
        };
        prev.qty += it.qty;
        prev.revenue += it.lineTotal;
        prev.profit += (it.sellPrice - it.buyPrice) * it.qty;
        topMap.set(key, prev);
      });
    });

    const topProducts = Array.from(topMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // Category Pie Slices
    const productCategoryLookup = new Map<string, ProductCategory>();
    state.products.forEach((p) => productCategoryLookup.set(p.id, p.category));

    const extraColors = ['#EC4899', '#14B8A6', '#6366F1', '#F59E0B', '#10B981', '#8B5CF6'];
    const catPalette: Record<string, string> = {
      grains: '#059669',
      oil_spices: '#D97706',
      snacks_drinks: '#0284C7',
      dairy_eggs: '#7C3AED',
      toiletries: '#0D9488',
      others: '#64748B',
    };
    const catTotals = new Map<ProductCategory, number>();
    inRangeSales.forEach((s) => {
      s.items.forEach((it) => {
        const cat = productCategoryLookup.get(it.productId) || 'others';
        catTotals.set(cat, (catTotals.get(cat) || 0) + it.lineTotal);
      });
    });
    const categorySlices: PieSlice[] = Array.from(catTotals.entries())
      .map(([cat, value], idx) => ({
        id: cat,
        label: getCategoryLabel(cat, lang, state.categories),
        value,
        color: catPalette[cat] || extraColors[idx % extraColors.length],
      }))
      .sort((a, b) => b.value - a.value);

    // Payment Method Pie Slices
    const payColors: Record<string, string> = {
      cash: '#059669',
      bkash: '#E11D48',
      nagad: '#EA580C',
      rocket: '#7C3AED',
      partial: '#D97706',
      baki: '#DC2626',
    };
    const payTotals = new Map<string, number>();
    inRangeSales.forEach((s) => {
      payTotals.set(s.paymentMethod, (payTotals.get(s.paymentMethod) || 0) + s.total);
    });
    const paymentSlices: PieSlice[] = Array.from(payTotals.entries())
      .map(([method, value]) => ({
        id: method,
        label: getPaymentLabel(method as SaleInvoice['paymentMethod'], lang),
        value,
        color: payColors[method] || '#64748B',
      }))
      .sort((a, b) => b.value - a.value);

    // Expense Pie Slices
    const expColors = ['#DC2626', '#EA580C', '#D97706', '#0284C7', '#7C3AED', '#0D9488', '#64748B'];
    const expTotals = new Map<string, number>();
    inRangeExpenses.forEach((e) => {
      expTotals.set(e.category, (expTotals.get(e.category) || 0) + e.amount);
    });
    const expenseSlices: PieSlice[] = Array.from(expTotals.entries())
      .map(([cat, value], i) => ({
        id: cat,
        label: getExpenseCategoryLabel(cat as AppState['expenses'][number]['category'], lang),
        value,
        color: expColors[i % expColors.length],
      }))
      .sort((a, b) => b.value - a.value);

    // Daily Sales & Net Profit Trend Points
    const dayMap = new Map<string, { sales: number; grossProfit: number; expenses: number }>();

    if (range === 'weekly') {
      const start = new Date(`${rangeStartKey}T00:00:00`);
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        dayMap.set(getLocalDateKey(d), { sales: 0, grossProfit: 0, expenses: 0 });
      }
    }

    inRangeSales.forEach((s) => {
      const k = getLocalDateKey(s.createdAt);
      const prev = dayMap.get(k) || { sales: 0, grossProfit: 0, expenses: 0 };
      const saleCost = s.items.reduce((acc, it) => acc + it.buyPrice * it.qty, 0);
      prev.sales += s.total;
      prev.grossProfit += s.total - saleCost;
      dayMap.set(k, prev);
    });
    inRangeExpenses.forEach((e) => {
      const k = e.date;
      const prev = dayMap.get(k) || { sales: 0, grossProfit: 0, expenses: 0 };
      prev.expenses += e.amount;
      dayMap.set(k, prev);
    });

    const salesProfitPoints: SalesProfitPoint[] = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, vals]) => ({
        dateKey,
        label: formatDateShort(dateKey, lang),
        sales: vals.sales,
        netProfit: vals.grossProfit - vals.expenses,
      }));

    return {
      count: inRangeSales.length,
      grossSales,
      cogs,
      totalDiscounts,
      grossProfit,
      totalExpenses,
      netProfit,
      topProducts,
      categorySlices,
      paymentSlices,
      expenseSlices,
      salesProfitPoints,
    };
  }, [state.sales, state.expenses, state.products, state.categories, range, rangeStartKey, rangeEndKey, lang]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.sales.filter((s) => {
      const k = getLocalDateKey(s.createdAt);
      if (k < rangeStartKey || k > rangeEndKey) return false;
      if (!q) return true;
      return (
        s.invoiceNo.toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        s.items.some((i) => i.nameBn.toLowerCase().includes(q) || i.nameEn.toLowerCase().includes(q))
      );
    });
  }, [state.sales, rangeStartKey, rangeEndKey, search]);

  const handleExportSales = () => {
    const rows = [
      ['Memo No', 'Date', 'Customer', 'Payment', 'Total', 'Paid', 'Due', 'Status'],
      ...filteredInvoices.map((s) => [
        s.invoiceNo,
        s.createdAt,
        s.customerName || 'Walk-in',
        s.paymentMethod,
        String(s.total),
        String(s.paidAmount),
        String(s.dueAmount),
        s.status,
      ]),
    ];
    const suffix =
      range === 'monthly' ? selectedMonth : range === 'weekly' ? `${rangeStartKey}_to_${rangeEndKey}` : range;
    downloadCsv(`amardokan-report-${suffix}.csv`, rows);
  };

  return (
    <div className="space-y-6">
      {/* Range Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 w-fit">
            {(
              [
                { id: 'today', label: lang === 'bn' ? 'দৈনিক (আজ)' : 'Daily' },
                { id: 'weekly', label: lang === 'bn' ? 'সাপ্তাহিক' : 'Weekly' },
                { id: 'monthly', label: lang === 'bn' ? 'মাসিক' : 'Monthly' },
                { id: 'all', label: lang === 'bn' ? 'সব সময়' : 'All Time' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  range === r.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {range === 'weekly' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                aria-label="Previous week"
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 px-1 whitespace-nowrap">
                {weekOffset === 0
                  ? lang === 'bn'
                    ? 'এই সপ্তাহ'
                    : 'This Week'
                  : weekOffset === 1
                    ? lang === 'bn'
                      ? 'গত সপ্তাহ'
                      : 'Last Week'
                    : `${weekOffset} ${lang === 'bn' ? 'সপ্তাহ আগে' : 'wks ago'}`}
              </span>
              <button
                type="button"
                disabled={weekOffset === 0}
                onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
                aria-label="Next week"
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {range === 'monthly' && (
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono-num text-slate-800 dark:text-slate-100 dark:[color-scheme:dark] focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">{rangeLabel}</span>
          <button
            type="button"
            onClick={handleExportSales}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            {dict.common.exportCsv}
          </button>
        </div>
      </div>

      {/* Profit & Loss Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'মোট বিক্রি' : 'Gross Sales'}</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-slate-100">
            {formatBDT(analytics.grossSales)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num mt-0.5">
            {analytics.count} {lang === 'bn' ? 'টি মেমো' : 'memos'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'পণ্যের ক্রয়মূল্য' : 'Cost of Goods'}</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-slate-700 dark:text-slate-300">
            {formatBDT(analytics.cogs)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'মোট লাভ (Gross)' : 'Gross Profit'}</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatBDT(analytics.grossProfit)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'দোকান খরচ' : 'Op. Expenses'}</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-red-600 dark:text-red-400">
            {formatBDT(analytics.totalExpenses)}
          </p>
        </div>
        <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/40">
          <p className="text-xs font-medium text-emerald-900 dark:text-emerald-300">
            {lang === 'bn' ? 'নিট লাভ (Net Profit)' : 'Net Profit'}
          </p>
          <p
            className={`mt-1 font-mono-num text-xl font-bold ${
              analytics.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatBDT(analytics.netProfit)}
          </p>
        </div>
      </div>

      {/* Charts Row: Sales & Net Profit Chart + Breakdown Pie Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 flex flex-col">
          <SalesProfitChartCard points={analytics.salesProfitPoints} lang={lang} />
        </div>
        <div className="lg:col-span-6 flex flex-col">
          <PieChartCard
            categorySlices={analytics.categorySlices}
            paymentSlices={analytics.paymentSlices}
            expenseSlices={analytics.expenseSlices}
            lang={lang}
          />
        </div>
      </div>

      {/* Top Selling Products */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'সর্বাধিক বিক্রিত পণ্য' : 'Top Selling Products'}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-2.5 font-medium">{lang === 'bn' ? 'পণ্য' : 'Product'}</th>
                <th className="px-4 py-2.5 text-right font-medium">{lang === 'bn' ? 'পরিমাণ' : 'Qty Sold'}</th>
                <th className="px-4 py-2.5 text-right font-medium">{lang === 'bn' ? 'মোট বিক্রি' : 'Revenue'}</th>
                <th className="px-5 py-2.5 text-right font-medium">{lang === 'bn' ? 'আনুমানিক লাভ' : 'Est. Profit'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.topProducts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-slate-400 dark:text-slate-500">
                    {dict.common.noData}
                  </td>
                </tr>
              ) : (
                analytics.topProducts.map((tp, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{tp.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-600 dark:text-slate-400">
                      {formatQty(tp.qty)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      {formatBDT(tp.revenue)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                      {formatBDT(tp.profit)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* All Sales Memos */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'সকল ক্যাশ মেমো ও বিল' : 'All Sales Memos'}
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'bn' ? 'মেমো নং, ক্রেতা বা পণ্য...' : 'Search memo, customer, item...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3 font-medium">{lang === 'bn' ? 'মেমো নং' : 'Memo No'}</th>
                <th className="px-4 py-3 font-medium">{dict.common.date}</th>
                <th className="px-4 py-3 font-medium">{lang === 'bn' ? 'পণ্যসমূহ' : 'Items'}</th>
                <th className="px-4 py-3 font-medium">{dict.pos.paymentMethod}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.common.total}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.common.due}</th>
                <th className="px-5 py-3 text-right font-medium">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400 dark:text-slate-500">
                    {dict.common.noData}
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((s) => (
                  <tr
                    key={s.id}
                    className={
                      s.status === 'voided'
                        ? 'opacity-50 bg-slate-50 dark:bg-slate-800/40'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                    }
                  >
                    <td className="px-5 py-3 font-mono-num font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {s.invoiceNo}
                      {s.status === 'voided' && (
                        <span className="ml-1.5 text-red-600 dark:text-red-400 font-sans">
                          ({lang === 'bn' ? 'বাতিল' : 'Voided'})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(s.createdAt, lang)}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300 max-w-xs truncate">
                      {s.items.map((i) => `${lang === 'bn' ? i.nameBn : i.nameEn} (${formatQty(i.qty)})`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {getPaymentLabel(s.paymentMethod, lang)}
                      {s.customerName && ` · ${s.customerName}`}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900 dark:text-slate-100">
                      {formatBDT(s.total)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-red-600 dark:text-red-400">
                      {s.dueAmount > 0 ? formatBDT(s.dueAmount) : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onShowReceipt(s)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Printer className="h-3 w-3" />
                          {dict.common.print}
                        </button>
                        {s.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => setVoidCandidate(s)}
                            title={lang === 'bn' ? 'বিল বাতিল ও স্টক ফেরত' : 'Void & restore stock'}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
                          >
                            <RotateCcw className="h-3 w-3" />
                            {lang === 'bn' ? 'ফেরত' : 'Void'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void Confirmation Modal */}
      {voidCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'মেমো বাতিল করবেন?' : 'Void this memo?'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'bn'
                ? `${voidCandidate.invoiceNo} বাতিল করলে বিক্রিত পণ্যের স্টক অটোমেটিক ফেরত আসবে এবং বাকি থাকলে ক্রেতার হিসাব থেকে বাদ যাবে।`
                : `Voiding ${voidCandidate.invoiceNo} will restore sold stock and reverse any Baki balance.`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidCandidate(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onVoidSale(voidCandidate.id);
                  setVoidCandidate(null);
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                {dict.common.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
