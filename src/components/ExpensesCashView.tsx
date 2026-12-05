import { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { AppState, Expense, ExpenseCategory } from '../types/store';
import { t } from '../i18n/translations';
import {
  formatBDT,
  getExpenseCategoryLabel,
  getLocalDateKey,
  getPaymentLabel,
} from '../utils/format';

interface ExpensesCashViewProps {
  state: AppState;
  onAddExpense: (data: Omit<Expense, 'id' | 'createdAt'>) => void;
  onDeleteExpense: (id: string) => void;
  onUpdateOpeningCash: (amount: number) => void;
}

export function ExpensesCashView({
  state,
  onAddExpense,
  onDeleteExpense,
  onUpdateOpeningCash,
}: ExpensesCashViewProps) {
  const lang = state.settings.language;
  const dict = t(lang);
  const todayKey = getLocalDateKey();

  const [showAdd, setShowAdd] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('transport');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'bkash' | 'nagad'>('cash');
  const [date, setDate] = useState(todayKey);
  const [note, setNote] = useState('');

  const [openingInput, setOpeningInput] = useState(String(state.settings.openingCash));

  const cashCalc = useMemo(() => {
    const todayCompletedSales = state.sales.filter(
      (s) => s.status === 'completed' && getLocalDateKey(s.createdAt) === todayKey
    );

    const cashSalesIn = todayCompletedSales
      .filter((s) => s.paymentMethod === 'cash' || s.paymentMethod === 'partial')
      .reduce((sum, s) => sum + s.paidAmount, 0);

    const digitalWalletIn =
      todayCompletedSales
        .filter((s) => s.paymentMethod === 'bkash' || s.paymentMethod === 'nagad' || s.paymentMethod === 'rocket')
        .reduce((sum, s) => sum + s.paidAmount, 0) +
      state.bakiTransactions
        .filter(
          (tx) =>
            tx.type === 'payment_received' &&
            getLocalDateKey(tx.createdAt) === todayKey &&
            tx.paymentMethod !== 'cash'
        )
        .reduce((sum, tx) => sum + tx.amount, 0);

    const bakiCashIn = state.bakiTransactions
      .filter(
        (tx) =>
          tx.type === 'payment_received' &&
          getLocalDateKey(tx.createdAt) === todayKey &&
          tx.paymentMethod === 'cash'
      )
      .reduce((sum, tx) => sum + tx.amount, 0);

    const todayTotalExpenses = state.expenses
      .filter((e) => e.date === todayKey)
      .reduce((sum, e) => sum + e.amount, 0);

    const cashExpensesOut = state.expenses
      .filter((e) => e.date === todayKey && e.paymentMethod === 'cash')
      .reduce((sum, e) => sum + e.amount, 0);

    const supplierCashOut = state.supplierTransactions
      .filter(
        (tx) => getLocalDateKey(tx.createdAt) === todayKey && tx.paymentMethod === 'cash'
      )
      .reduce((sum, tx) => sum + (tx.type === 'payment' ? tx.amount : tx.paidNow || 0), 0);

    const expectedDrawer =
      state.settings.openingCash + cashSalesIn + bakiCashIn - cashExpensesOut - supplierCashOut;

    return {
      cashSalesIn,
      bakiCashIn,
      cashExpensesOut,
      supplierCashOut,
      expectedDrawer,
      digitalWalletIn,
      todayTotalExpenses,
    };
  }, [state, todayKey]);

  return (
    <div className="space-y-6">
      {/* Cash Drawer Reconciliation */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {dict.expenses.cashDrawerTitle}
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <label className="text-slate-500 dark:text-slate-400 whitespace-nowrap">{dict.expenses.openingCash}:</label>
            <input
              type="number"
              min="0"
              value={openingInput}
              onChange={(e) => setOpeningInput(e.target.value)}
              onBlur={() => onUpdateOpeningCash(Math.max(0, parseFloat(openingInput) || 0))}
              className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-1 text-right font-mono-num text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onUpdateOpeningCash(Math.max(0, parseFloat(openingInput) || 0))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {dict.common.save}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{dict.expenses.openingCash}</p>
            <p className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
              {formatBDT(state.settings.openingCash)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{dict.expenses.cashSalesIn}</p>
            <p className="mt-1 font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
              +{formatBDT(cashCalc.cashSalesIn)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{dict.expenses.bakiCollectedIn}</p>
            <p className="mt-1 font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
              +{formatBDT(cashCalc.bakiCashIn)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{dict.expenses.cashExpensesOut}</p>
            <p className="mt-1 font-mono-num text-base font-bold text-red-600 dark:text-red-400">
              -{formatBDT(cashCalc.cashExpensesOut)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{dict.expenses.supplierPaidOut}</p>
            <p className="mt-1 font-mono-num text-base font-bold text-red-600 dark:text-red-400">
              -{formatBDT(cashCalc.supplierCashOut)}
            </p>
          </div>
          <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/40">
            <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">{dict.expenses.expectedDrawer}</p>
            <p className="mt-1 font-mono-num text-lg font-bold text-emerald-800 dark:text-emerald-300">
              {formatBDT(cashCalc.expectedDrawer)}
            </p>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <span className="text-slate-600 dark:text-slate-400">
            {dict.expenses.digitalWalletTotal}:{' '}
            <strong className="font-mono-num text-slate-900 dark:text-slate-100">
              {formatBDT(cashCalc.digitalWalletIn)}
            </strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            {dict.expenses.todayExpenses}:{' '}
            <strong className="font-mono-num text-red-600 dark:text-red-400">
              {formatBDT(cashCalc.todayTotalExpenses)}
            </strong>
          </span>
        </div>
      </div>

      {/* Expense List Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'bn' ? 'দৈনিক দোকান খরচের তালিকা' : 'Shop Expense Ledger'}
        </h3>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          {dict.expenses.addExpense}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3 font-medium">{dict.common.date}</th>
                <th className="px-4 py-3 font-medium">{lang === 'bn' ? 'খরচের খাত' : 'Category'}</th>
                <th className="px-4 py-3 font-medium">{lang === 'bn' ? 'বিবরণ' : 'Title'}</th>
                <th className="px-4 py-3 font-medium">{dict.pos.paymentMethod}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.common.amount}</th>
                <th className="px-5 py-3 text-right font-medium">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400 dark:text-slate-500">
                    {dict.common.noData}
                  </td>
                </tr>
              ) : (
                state.expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {exp.date}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {getExpenseCategoryLabel(exp.category, lang)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{exp.title}</p>
                      {exp.note && <p className="text-[11px] text-slate-400 dark:text-slate-500">{exp.note}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      {getPaymentLabel(exp.paymentMethod, lang)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold text-red-600 dark:text-red-400">
                      {formatBDT(exp.amount)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        aria-label="Delete expense"
                        className="rounded-md border border-slate-200 dark:border-slate-700 p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseFloat(amount) || 0;
              if (!title.trim() || amt <= 0) return;
              onAddExpense({
                category,
                title: title.trim(),
                amount: amt,
                paymentMethod: method,
                date,
                note: note.trim() || undefined,
              });
              setTitle('');
              setAmount('');
              setNote('');
              setShowAdd(false);
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.expenses.addExpense}</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'খাত' : 'Category'}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  >
                    {(
                      ['rent', 'electricity', 'salary', 'transport', 'snacks', 'maintenance', 'others'] as ExpenseCategory[]
                    ).map((c) => (
                      <option key={c} value={c}>
                        {getExpenseCategoryLabel(c, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.date}</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100 dark:[color-scheme:dark] focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'খরচের বিবরণ' : 'Expense Title'} *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: ভ্যান ভাড়া' : 'e.g. Van transport'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.amount} (৳) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.pos.paymentMethod}</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as 'cash' | 'bkash' | 'nagad')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="cash">{getPaymentLabel('cash', lang)}</option>
                    <option value="bkash">{getPaymentLabel('bkash', lang)}</option>
                    <option value="nagad">{getPaymentLabel('nagad', lang)}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.note}</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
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
    </div>
  );
}
