import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  History,
  PackageCheck,
  Plus,
  Search,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { Language, Supplier, SupplierTransaction } from '../types/store';
import { t } from '../i18n/translations';
import { formatBDT, formatDateTime, getPaymentLabel } from '../utils/format';

interface SuppliersViewProps {
  suppliers: Supplier[];
  transactions: SupplierTransaction[];
  lang: Language;
  onAddSupplier: (data: {
    name: string;
    company: string;
    phone: string;
    address: string;
    initialDue?: number;
  }) => void;
  onRecordPurchase: (
    supplierId: string,
    billAmount: number,
    paidNow: number,
    method: 'cash' | 'bkash' | 'nagad' | 'bank',
    note: string
  ) => void;
  onPayDue: (
    supplierId: string,
    amount: number,
    method: 'cash' | 'bkash' | 'nagad' | 'bank',
    note: string
  ) => void;
}

interface LedgerRow {
  id: string;
  createdAt: string;
  kind: 'opening' | 'purchase' | 'payment';
  note: string;
  methodLabel: string;
  bill: number;
  paid: number;
  balance: number;
}

export function SuppliersView({
  suppliers,
  transactions,
  lang,
  onAddSupplier,
  onRecordPurchase,
  onPayDue,
}: SuppliersViewProps) {
  const dict = t(lang);

  const [search, setSearch] = useState('');
  const [onlyDue, setOnlyDue] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [supName, setSupName] = useState('');
  const [supCompany, setSupCompany] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supInitialDue, setSupInitialDue] = useState('');

  const [ledgerSupplierId, setLedgerSupplierId] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'purchase' | 'payment'>('all');
  const [ledgerSort, setLedgerSort] = useState<'newest' | 'oldest'>('newest');

  const [purchaseTarget, setPurchaseTarget] = useState<Supplier | null>(null);
  const [billAmount, setBillAmount] = useState('');
  const [paidNow, setPaidNow] = useState('');
  const [purchaseMethod, setPurchaseMethod] = useState<'cash' | 'bkash' | 'nagad' | 'bank'>('cash');
  const [purchaseNote, setPurchaseNote] = useState('');

  const [payTarget, setPayTarget] = useState<Supplier | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'bkash' | 'nagad' | 'bank'>('cash');
  const [payNote, setPayNote] = useState('');

  const summary = useMemo(() => {
    return {
      totalPayable: suppliers.reduce((s, x) => s + x.totalDue, 0),
      totalPurchased: suppliers.reduce((s, x) => s + x.totalPurchased, 0),
      totalPaid: suppliers.reduce((s, x) => s + x.totalPaid, 0),
      dueCount: suppliers.filter((x) => x.totalDue > 0).length,
    };
  }, [suppliers]);

  const supplierStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; lastDate?: string }>();
    for (const tx of transactions) {
      const existing = map.get(tx.supplierId);
      if (!existing) {
        map.set(tx.supplierId, { count: 1, lastDate: tx.createdAt });
      } else {
        existing.count += 1;
        if (
          !existing.lastDate ||
          new Date(tx.createdAt).getTime() > new Date(existing.lastDate).getTime()
        ) {
          existing.lastDate = tx.createdAt;
        }
      }
    }
    return map;
  }, [transactions]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers
      .filter((s) => {
        if (onlyDue && s.totalDue <= 0) return false;
        if (!q) return true;
        return (
          s.company.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [suppliers, search, onlyDue]);

  const ledgerSupplier = useMemo(
    () => suppliers.find((s) => s.id === ledgerSupplierId) || null,
    [suppliers, ledgerSupplierId]
  );

  const ledgerData = useMemo(() => {
    if (!ledgerSupplier) {
      return { rows: [] as LedgerRow[], totalTxCount: 0 };
    }

    const supTxs = transactions
      .filter((tx) => tx.supplierId === ledgerSupplier.id)
      .slice()
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const loggedPurchased = supTxs.reduce(
      (sum, tx) => sum + (tx.type === 'purchase' ? tx.amount : 0),
      0
    );
    const loggedPaid = supTxs.reduce(
      (sum, tx) => sum + (tx.type === 'purchase' ? tx.paidNow ?? 0 : tx.amount),
      0
    );

    const priorPurchased = Math.max(0, ledgerSupplier.totalPurchased - loggedPurchased);
    const priorPaid = Math.max(0, ledgerSupplier.totalPaid - loggedPaid);
    const rows: LedgerRow[] = [];
    let runningBalance = 0;

    if (priorPurchased > 0 || priorPaid > 0) {
      runningBalance = Math.max(0, runningBalance + priorPurchased - priorPaid);
      rows.push({
        id: `opening_${ledgerSupplier.id}`,
        createdAt: ledgerSupplier.createdAt,
        kind: 'opening',
        note: dict.suppliers.openingBalance,
        methodLabel: '',
        bill: priorPurchased,
        paid: priorPaid,
        balance: runningBalance,
      });
    }

    for (const tx of supTxs) {
      if (tx.type === 'purchase') {
        const paid = tx.paidNow ?? 0;
        runningBalance = Math.max(0, runningBalance + tx.amount - paid);
        rows.push({
          id: tx.id,
          createdAt: tx.createdAt,
          kind: 'purchase',
          note: tx.note,
          methodLabel: getPaymentLabel(tx.paymentMethod, lang),
          bill: tx.amount,
          paid,
          balance: runningBalance,
        });
      } else {
        runningBalance = Math.max(0, runningBalance - tx.amount);
        rows.push({
          id: tx.id,
          createdAt: tx.createdAt,
          kind: 'payment',
          note: tx.note,
          methodLabel: getPaymentLabel(tx.paymentMethod, lang),
          bill: 0,
          paid: tx.amount,
          balance: runningBalance,
        });
      }
    }

    const filteredRows = rows.filter((row) => {
      if (ledgerFilter === 'all') return true;
      return row.kind === ledgerFilter;
    });

    const sortedRows = ledgerSort === 'newest' ? [...filteredRows].reverse() : filteredRows;

    return {
      rows: sortedRows,
      totalTxCount: supTxs.length,
    };
  }, [ledgerSupplier, transactions, ledgerFilter, ledgerSort, lang, dict.suppliers.openingBalance]);

  const handleOpenLedger = (supplierId: string) => {
    setLedgerSupplierId(supplierId);
    setLedgerFilter('all');
  };

  const handleExportLedgerCsv = () => {
    if (!ledgerSupplier) return;
    const headers = ['Date', 'Type', 'Note', 'Payment Method', 'Purchase Bill (BDT)', 'Paid (BDT)', 'Balance Due (BDT)'];
    const csvRows = ledgerData.rows.map((r) => [
      formatDateTime(r.createdAt, 'en'),
      r.kind === 'opening' ? 'Opening' : r.kind === 'purchase' ? 'Purchase' : 'Payment',
      `"${r.note.replace(/"/g, '""')}"`,
      r.methodLabel || '-',
      String(r.bill),
      String(r.paid),
      String(r.balance),
    ]);
    const csv = [headers.join(','), ...csvRows.map((row) => row.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ledger-${ledgerSupplier.company.replace(/\s+/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.suppliers.totalPayable}</p>
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200/80 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 shrink-0">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-red-600 dark:text-red-400">
            {formatBDT(summary.totalPayable)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {summary.dueCount}{' '}
            {lang === 'bn' ? 'জন মহাজনের দেনা বাকি' : 'suppliers with due'}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.suppliers.totalPurchased}</p>
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatBDT(summary.totalPurchased)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {lang === 'bn' ? `মোট ${suppliers.length} জন মহাজন / পাইকার` : `${suppliers.length} total suppliers`}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.suppliers.totalPaid}</p>
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatBDT(summary.totalPaid)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {lang === 'bn' ? `মোট ${transactions.length} টি লেনদেন` : `${transactions.length} recorded entries`}
          </p>
        </div>
      </div>

      {/* Search, Filter & Add Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.suppliers.searchSupplier}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setOnlyDue(false)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                !onlyDue
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {dict.common.all}
            </button>
            <button
              type="button"
              onClick={() => setOnlyDue(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                onlyDue
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'bn' ? 'দেনা আছে' : 'With Due'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          {dict.suppliers.addSupplier}
        </button>
      </div>

      {/* Suppliers Ledger Directory Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0">
              <BookOpen className="h-3.5 w-3.5" />
            </div>
            <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {dict.suppliers.ledgerTitle}
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{dict.suppliers.clickHint}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3 font-medium">{dict.suppliers.company}</th>
                <th className="px-4 py-3 font-medium">{dict.common.phone}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.suppliers.totalPurchased}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.suppliers.totalPaid}</th>
                <th className="px-4 py-3 text-right font-medium">{lang === 'bn' ? 'দেনা বাকি' : 'Due'}</th>
                <th className="px-5 py-3 text-right font-medium">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400 dark:text-slate-500">
                    {dict.common.noData}
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((s) => {
                  const stats = supplierStatsMap.get(s.id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleOpenLedger(s.id)}
                          className="group flex items-start gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
                        >
                          <div className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:border-emerald-300 dark:group-hover:border-emerald-700 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 shrink-0 transition-colors">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 group-hover:underline transition-colors">
                              {s.company}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className="font-medium text-slate-700 dark:text-slate-300 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                                {s.name || (lang === 'bn' ? 'প্রতিনিধি' : 'Contact')}
                              </span>
                              {s.address && (
                                <>
                                  {' '}
                                  <span aria-hidden="true">·</span> {s.address}
                                </>
                              )}
                              {stats && (
                                <>
                                  {' '}
                                  <span aria-hidden="true">·</span>{' '}
                                  <span className="font-mono-num">
                                    {stats.count} {lang === 'bn' ? 'টি লেনদেন' : 'entries'}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {s.phone || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {formatBDT(s.totalPurchased)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                        {formatBDT(s.totalPaid)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono-num font-bold ${
                          s.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatBDT(s.totalDue)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenLedger(s.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <BookOpen className="h-3 w-3" />
                            {dict.suppliers.viewLedger}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPurchaseTarget(s);
                              setBillAmount('');
                              setPaidNow('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <PackageCheck className="h-3 w-3" />
                            {dict.suppliers.newPurchase}
                          </button>
                          {s.totalDue > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(s);
                                setPayAmount(String(s.totalDue));
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                            >
                              <Wallet className="h-3 w-3" />
                              {dict.suppliers.paySupplier}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Supplier Transactions */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
            <History className="h-3.5 w-3.5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'সর্বশেষ মহাজন লেনদেনের ইতিহাস' : 'Recent Supplier Transactions'}
          </h3>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500">{dict.common.noData}</div>
          ) : (
            transactions.slice(0, 12).map((tx) => {
              const sup = suppliers.find((x) => x.id === tx.supplierId);
              return (
                <div key={tx.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border shrink-0 ${
                        tx.type === 'purchase'
                          ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          : 'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {tx.type === 'purchase' ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sup ? (
                          <button
                            type="button"
                            onClick={() => handleOpenLedger(sup.id)}
                            className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline text-left"
                          >
                            {sup.company}
                          </button>
                        ) : (
                          'Supplier'
                        )}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">— {tx.note}</span>
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 font-mono-num">
                        {formatDateTime(tx.createdAt, lang)} · {getPaymentLabel(tx.paymentMethod, lang)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <p
                      className={
                        tx.type === 'purchase'
                          ? 'font-bold text-slate-900 dark:text-slate-100'
                          : 'font-bold text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {tx.type === 'purchase'
                        ? `${lang === 'bn' ? 'বিল:' : 'Bill:'} ${formatBDT(tx.amount)}`
                        : `${lang === 'bn' ? 'পরিশোধ:' : 'Paid:'} ${formatBDT(tx.amount)}`}
                    </p>
                    {tx.type === 'purchase' && tx.paidNow !== undefined && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? 'নগদ দেওয়া:' : 'Paid now:'} {formatBDT(tx.paidNow)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Individual Supplier Ledger Modal */}
      {ledgerSupplier && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-lg">
            {/* Ledger Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0">
                  <BookOpen className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                    {ledgerSupplier.company}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span>{ledgerSupplier.name || (lang === 'bn' ? 'প্রতিনিধি' : 'Contact')}</span>
                    {ledgerSupplier.phone && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-mono-num">{ledgerSupplier.phone}</span>
                      </>
                    )}
                    {ledgerSupplier.address && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span> {ledgerSupplier.address}
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportLedgerCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  {dict.common.exportCsv}
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerSupplierId(null)}
                  className="rounded-lg p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label={dict.common.close}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 4-Metric Ledger Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 shrink-0">
              <div className="px-5 py-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.suppliers.totalPurchased}</p>
                <p className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                  {formatBDT(ledgerSupplier.totalPurchased)}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.suppliers.totalPaid}</p>
                <p className="mt-1 font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
                  {formatBDT(ledgerSupplier.totalPaid)}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.suppliers.runningBalance}</p>
                <p
                  className={`mt-1 font-mono-num text-base font-bold ${
                    ledgerSupplier.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatBDT(ledgerSupplier.totalDue)}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.suppliers.txCount}</p>
                <p className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                  {ledgerData.totalTxCount}
                </p>
              </div>
            </div>

            {/* Filter & Quick Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                  {(
                    [
                      { id: 'all', label: dict.common.all },
                      { id: 'purchase', label: lang === 'bn' ? 'মাল ক্রয়' : 'Purchases' },
                      { id: 'payment', label: lang === 'bn' ? 'পরিশোধ' : 'Payments' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLedgerFilter(tab.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        ledgerFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setLedgerSort('newest')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      ledgerSort === 'newest'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? 'নতুন আগে' : 'Newest'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerSort('oldest')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      ledgerSort === 'oldest'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? 'পুরনো আগে' : 'Oldest'}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPurchaseTarget(ledgerSupplier);
                    setBillAmount('');
                    setPaidNow('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  {dict.suppliers.newPurchase}
                </button>
                {ledgerSupplier.totalDue > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayTarget(ledgerSupplier);
                      setPayAmount(String(ledgerSupplier.totalDue));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    {dict.suppliers.paySupplier}
                  </button>
                )}
              </div>
            </div>

            {/* Accounting Ledger Table */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3 font-medium">{dict.common.date}</th>
                    <th className="px-4 py-3 font-medium">{dict.common.note}</th>
                    <th className="px-4 py-3 text-right font-medium">{dict.suppliers.billAmount}</th>
                    <th className="px-4 py-3 text-right font-medium">{dict.suppliers.paidAmount}</th>
                    <th className="px-5 py-3 text-right font-medium">{dict.suppliers.runningBalance}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ledgerData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-slate-400 dark:text-slate-500">
                        {dict.common.noData}
                      </td>
                    </tr>
                  ) : (
                    ledgerData.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                        <td className="px-5 py-3 font-mono-num text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatDateTime(row.createdAt, lang)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{row.note}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span
                              className={
                                row.kind === 'purchase'
                                  ? 'font-medium text-slate-700 dark:text-slate-300'
                                  : row.kind === 'payment'
                                  ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                  : 'font-medium text-amber-700 dark:text-amber-400'
                              }
                            >
                              {row.kind === 'purchase'
                                ? lang === 'bn'
                                  ? 'পাইকারি মাল ক্রয়'
                                  : 'Purchase'
                                : row.kind === 'payment'
                                ? lang === 'bn'
                                  ? 'দেনা পরিশোধ'
                                  : 'Due Payment'
                                : dict.suppliers.openingBalance}
                            </span>
                            {row.methodLabel && (
                              <>
                                {' '}
                                <span aria-hidden="true">·</span> {row.methodLabel}
                              </>
                            )}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.bill > 0 ? formatBDT(row.bill) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {row.paid > 0 ? formatBDT(row.paid) : '—'}
                        </td>
                        <td
                          className={`px-5 py-3 text-right font-mono-num font-bold whitespace-nowrap ${
                            row.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {formatBDT(row.balance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {ledgerData.rows.length > 0 && (
                  <tfoot className="bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 font-semibold text-xs">
                    <tr>
                      <td colSpan={2} className="px-5 py-3 text-slate-700 dark:text-slate-300">
                        {lang === 'bn' ? 'সর্বমোট হিসাব' : 'Total Summary'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatBDT(ledgerSupplier.totalPurchased)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatBDT(ledgerSupplier.totalPaid)}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono-num font-bold whitespace-nowrap ${
                          ledgerSupplier.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatBDT(ledgerSupplier.totalDue)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Supplier Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!supCompany.trim()) return;
              onAddSupplier({
                name: supName,
                company: supCompany,
                phone: supPhone,
                address: supAddress,
                initialDue: parseFloat(supInitialDue) || 0,
              });
              setSupName('');
              setSupCompany('');
              setSupPhone('');
              setSupAddress('');
              setSupInitialDue('');
              setShowAdd(false);
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.suppliers.addSupplier}</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.suppliers.company} *</label>
                <input
                  type="text"
                  required
                  value={supCompany}
                  onChange={(e) => setSupCompany(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'প্রতিনিধির নাম' : 'Contact Name'}
                  </label>
                  <input
                    type="text"
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.phone}</label>
                  <input
                    type="text"
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.address}</label>
                  <input
                    type="text"
                    value={supAddress}
                    onChange={(e) => setSupAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'পূর্বের দেনা (৳)' : 'Opening Due (৳)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={supInitialDue}
                    onChange={(e) => setSupInitialDue(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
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

      {/* Record Purchase Bill Modal */}
      {purchaseTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const bill = parseFloat(billAmount) || 0;
              const paid = parseFloat(paidNow) || 0;
              if (bill <= 0) return;
              onRecordPurchase(purchaseTarget.id, bill, paid, purchaseMethod, purchaseNote);
              setPurchaseTarget(null);
              setPurchaseNote('');
            }}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.suppliers.newPurchase}</h3>
              <button type="button" onClick={() => setPurchaseTarget(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{purchaseTarget.company}</p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'মোট বিলের টাকা (৳)' : 'Total Bill Amount (৳)'}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'নগদ / এখন পরিশোধ (৳)' : 'Paid Now (৳)'}
                </label>
                <input
                  type="number"
                  min="0"
                  value={paidNow}
                  onChange={(e) => setPaidNow(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.pos.paymentMethod}</label>
                <select
                  value={purchaseMethod}
                  onChange={(e) =>
                    setPurchaseMethod(e.target.value as 'cash' | 'bkash' | 'nagad' | 'bank')
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                >
                  <option value="cash">{getPaymentLabel('cash', lang)}</option>
                  <option value="bkash">{getPaymentLabel('bkash', lang)}</option>
                  <option value="nagad">{getPaymentLabel('nagad', lang)}</option>
                  <option value="bank">{getPaymentLabel('bank', lang)}</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.note}</label>
                <input
                  type="text"
                  value={purchaseNote}
                  onChange={(e) => setPurchaseNote(e.target.value)}
                  placeholder={lang === 'bn' ? 'কি মাল কেনা হলো...' : 'Items purchased...'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPurchaseTarget(null)}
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

      {/* Pay Supplier Due Modal */}
      {payTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseFloat(payAmount) || 0;
              if (amt <= 0) return;
              onPayDue(payTarget.id, amt, payMethod, payNote);
              setPayTarget(null);
              setPayNote('');
            }}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.suppliers.paySupplier}</h3>
              <button type="button" onClick={() => setPayTarget(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">{payTarget.company}</p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                {lang === 'bn' ? 'মোট দেনা:' : 'Current Due:'}{' '}
                <span className="font-bold text-red-600 dark:text-red-400">{formatBDT(payTarget.totalDue)}</span>
              </p>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.amount}</label>
                <input
                  type="number"
                  required
                  min="1"
                  max={payTarget.totalDue}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.pos.paymentMethod}</label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as 'cash' | 'bkash' | 'nagad' | 'bank')
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                >
                  <option value="cash">{getPaymentLabel('cash', lang)}</option>
                  <option value="bkash">{getPaymentLabel('bkash', lang)}</option>
                  <option value="nagad">{getPaymentLabel('nagad', lang)}</option>
                  <option value="bank">{getPaymentLabel('bank', lang)}</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.note}</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {dict.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
