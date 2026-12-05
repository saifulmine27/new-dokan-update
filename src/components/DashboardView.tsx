import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BookOpen,
  Printer,
  RotateCcw,
  ShoppingCart,
  Smartphone,
  TrendingUp,
} from 'lucide-react';
import { AppState, NavTab, PaymentMethod, SaleInvoice } from '../types/store';
import { t } from '../i18n/translations';
import {
  formatBDT,
  formatDateShort,
  formatDateTime,
  formatQty,
  getLocalDateKey,
  getPaymentLabel,
  getUnitLabel,
  isExpiringSoon,
} from '../utils/format';
import { ProductIcon } from './ProductIcon';
import { UserRole } from '../hooks/useAdminAuth';

interface DashboardViewProps {
  state: AppState;
  role?: UserRole;
  onNavigate: (tab: NavTab) => void;
  onShowReceipt: (invoice: SaleInvoice) => void;
}

export function DashboardView({ state, role = 'admin', onNavigate, onShowReceipt }: DashboardViewProps) {
  const isStaff = role === 'staff';
  const lang = state.settings.language;
  const dict = t(lang);
  const todayKey = getLocalDateKey();

  const metrics = useMemo(() => {
    const completedSales = state.sales.filter((s) => s.status === 'completed');
    const todaySalesList = completedSales.filter(
      (s) => getLocalDateKey(s.createdAt) === todayKey
    );

    const todaySalesTotal = todaySalesList.reduce((sum, s) => sum + s.total, 0);
    const todayPaidTotal = todaySalesList.reduce((sum, s) => sum + s.paidAmount, 0);
    const todayBakiTotal = todaySalesList.reduce((sum, s) => sum + s.dueAmount, 0);

    const todayGrossProfit = todaySalesList.reduce((sum, s) => {
      const itemProfit = s.items.reduce(
        (acc, it) => acc + (it.sellPrice - it.buyPrice) * it.qty,
        0
      );
      return sum + (itemProfit - s.discount);
    }, 0);

    const todayExpenses = state.expenses
      .filter((e) => e.date === todayKey)
      .reduce((sum, e) => sum + e.amount, 0);

    const totalReceivable = state.customers.reduce((sum, c) => sum + c.totalDue, 0);
    const dueCustomerCount = state.customers.filter((c) => c.totalDue > 0).length;

    const alertProducts = state.products.filter(
      (p) => p.stock <= p.minStock || isExpiringSoon(p.expiryDate)
    );
    const totalStockValue = state.products.reduce((sum, p) => sum + p.stock * p.buyPrice, 0);

    return {
      todaySalesTotal,
      todayPaidTotal,
      todayBakiTotal,
      todayNetProfit: todayGrossProfit - todayExpenses,
      todayExpenses,
      totalReceivable,
      dueCustomerCount,
      alertProducts,
      totalStockValue,
      recentSales: state.sales.slice(0, 6),
    };
  }, [state, todayKey]);

  const sevenDayBars = useMemo(() => {
    const days: Array<{ key: string; label: string; sales: number; expenses: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = getLocalDateKey(d);
      const daySales = state.sales
        .filter((s) => s.status === 'completed' && getLocalDateKey(s.createdAt) === key)
        .reduce((sum, s) => sum + s.total, 0);
      const dayExp = state.expenses
        .filter((e) => e.date === key)
        .reduce((sum, e) => sum + e.amount, 0);
      days.push({
        key,
        label: formatDateShort(d.toISOString(), lang),
        sales: daySales,
        expenses: dayExp,
      });
    }
    const maxVal = Math.max(500, ...days.map((d) => Math.max(d.sales, d.expenses)));
    return { days, maxVal };
  }, [state.sales, state.expenses, lang]);

  return (
    <div className="space-y-6">
      {/* Metric strip: 4 columns for Admin, 3 columns (no profit/cost) for Staff */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isStaff ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
        } divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900`}
      >
        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.dashboard.todaySales}</p>
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0">
              <ShoppingCart className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatBDT(metrics.todaySalesTotal)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {dict.dashboard.cashSales}: {formatBDT(metrics.todayPaidTotal)} ·{' '}
            {dict.dashboard.bakiSales}: {formatBDT(metrics.todayBakiTotal)}
          </p>
        </div>

        {!isStaff && (
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.dashboard.todayProfit}</p>
              <div
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 ${
                  metrics.todayNetProfit >= 0
                    ? 'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                    : 'border-red-200/80 dark:border-red-800/60 bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                }`}
              >
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <p
              className={`mt-2 font-mono-num text-2xl font-bold ${
                metrics.todayNetProfit >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatBDT(metrics.todayNetProfit)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              {dict.dashboard.netMargin} · {lang === 'bn' ? 'খরচ:' : 'Exp:'}{' '}
              {formatBDT(metrics.todayExpenses)}
            </p>
          </div>
        )}

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.dashboard.totalReceivable}</p>
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 shrink-0">
              <BookOpen className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-amber-700 dark:text-amber-400">
            {formatBDT(metrics.totalReceivable)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {metrics.dueCustomerCount}{' '}
            {lang === 'bn' ? 'জন ক্রেতার কাছে পাওনা' : 'customers with due'}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.dashboard.lowStockCount}</p>
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100">
            {metrics.alertProducts.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {isStaff
              ? `${lang === 'bn' ? 'মোট পণ্য:' : 'Total items:'} ${state.products.length}`
              : `${dict.dashboard.stockValue}: ${formatBDT(metrics.totalStockValue)}`}
          </p>
        </div>
      </div>

      {/* Main Split: 7-day chart + Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {dict.dashboard.salesChartTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isStaff
                  ? lang === 'bn'
                    ? 'গত ৭ দিনের দৈনিক বিক্রি'
                    : 'Daily sales for the last 7 days'
                  : lang === 'bn'
                    ? 'সবুজ: দৈনিক বিক্রি · লাল: দৈনিক খরচ'
                    : 'Emerald: Daily Sales · Red: Daily Expenses'}
              </p>
            </div>
            {!isStaff && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 whitespace-nowrap shrink-0"
              >
                {dict.dashboard.viewAll}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-52 pt-4 border-t border-slate-100 dark:border-slate-800">
            {sevenDayBars.days.map((d) => {
              const salesHeight = Math.round((d.sales / sevenDayBars.maxVal) * 140);
              const expHeight = Math.round((d.expenses / sevenDayBars.maxVal) * 140);
              return (
                <div key={d.key} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 truncate max-w-full">
                    {d.sales > 0 ? formatBDT(d.sales) : '৳0'}
                  </div>
                  <div className="flex items-end gap-1 h-[142px]">
                    <div
                      title={`${lang === 'bn' ? 'বিক্রি' : 'Sales'}: ${formatBDT(d.sales)}`}
                      style={{ height: `${Math.max(4, salesHeight)}px` }}
                      className="w-4 sm:w-5 rounded-t bg-emerald-600 dark:bg-emerald-500 transition-all"
                    />
                    {!isStaff && (
                      <div
                        title={`${lang === 'bn' ? 'খরচ' : 'Expense'}: ${formatBDT(d.expenses)}`}
                        style={{ height: `${Math.max(2, expHeight)}px` }}
                        className="w-2.5 sm:w-3 rounded-t bg-red-400 dark:bg-red-500 transition-all"
                      />
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {dict.dashboard.lowStockList}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 whitespace-nowrap"
            >
              {dict.dashboard.viewAll}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {metrics.alertProducts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'সব পণ্যের স্টক ঠিক আছে।'
                  : 'All inventory levels look healthy.'}
              </div>
            ) : (
              metrics.alertProducts.slice(0, 6).map((p) => {
                const expiring = isExpiringSoon(p.expiryDate);
                const out = p.stock <= 0;
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductIcon
                        nameBn={p.nameBn}
                        nameEn={p.nameEn}
                        category={p.category}
                        imageUrl={p.imageUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {lang === 'bn' ? p.nameBn : p.nameEn}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {out ? (
                            <span className="text-red-600 dark:text-red-400 font-medium">
                              {lang === 'bn' ? 'স্টক শেষ' : 'Out of stock'}
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400 font-mono-num">
                              {lang === 'bn' ? 'আছে:' : 'Left:'} {formatQty(p.stock)}{' '}
                              {getUnitLabel(p.unit, lang)}
                            </span>
                          )}
                          {expiring && p.expiryDate && (
                            <span className="text-red-600 dark:text-red-400 ml-2">
                              · {lang === 'bn' ? 'মেয়াদ:' : 'Exp:'} {p.expiryDate}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('inventory')}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      {dict.dashboard.restockNow}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Sales Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {dict.dashboard.recentInvoices}
          </h2>
          {!isStaff && (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 whitespace-nowrap"
            >
              {dict.dashboard.viewAll}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3 font-medium">{lang === 'bn' ? 'মেমো নং' : 'Memo No'}</th>
                <th className="px-4 py-3 font-medium">{dict.common.date}</th>
                <th className="px-4 py-3 font-medium">{lang === 'bn' ? 'ক্রেতা / মাধ্যম' : 'Customer / Method'}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.common.total}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.common.paid}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.common.due}</th>
                <th className="px-5 py-3 text-right font-medium">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.recentSales.map((s) => {
                const renderSaleIcon = (method: PaymentMethod, status: SaleInvoice['status']) => {
                  if (status === 'voided') {
                    return (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 shrink-0">
                        <RotateCcw className="h-3.5 w-3.5" />
                      </span>
                    );
                  }
                  if (method === 'bkash' || method === 'nagad' || method === 'rocket') {
                    return (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 shrink-0">
                        <Smartphone className="h-3.5 w-3.5" />
                      </span>
                    );
                  }
                  if (method === 'baki' || method === 'partial') {
                    return (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 shrink-0">
                        <BookOpen className="h-3.5 w-3.5" />
                      </span>
                    );
                  }
                  return (
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 shrink-0">
                      <Banknote className="h-3.5 w-3.5" />
                    </span>
                  );
                };

                return (
                <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <td className="px-5 py-3 font-mono-num font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      {renderSaleIcon(s.paymentMethod, s.status)}
                      <span>
                        {s.invoiceNo}
                        {s.status === 'voided' && (
                          <span className="ml-2 text-red-600 dark:text-red-400 font-sans">
                            ({lang === 'bn' ? 'বাতিল' : 'Void'})
                          </span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatDateTime(s.createdAt, lang)}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {s.customerName || getPaymentLabel(s.paymentMethod, lang)}
                    {s.customerName && (
                      <span className="text-slate-400 dark:text-slate-500"> · {getPaymentLabel(s.paymentMethod, lang)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                    {formatBDT(s.total)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                    {formatBDT(s.paidAmount)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num text-red-600 dark:text-red-400">
                    {s.dueAmount > 0 ? formatBDT(s.dueAmount) : '—'}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onShowReceipt(s)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Printer className="h-3 w-3" />
                      {dict.common.print}
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
