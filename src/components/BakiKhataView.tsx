import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  MessageCircle,
  Plus,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import {
  BakiTransaction,
  Customer,
  Language,
  SaleInvoice,
  ShopSettings,
} from '../types/store';
import { t } from '../i18n/translations';
import { formatBDT, formatDateTime, getLocalDateKey, getPaymentLabel } from '../utils/format';

function formatBdWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length >= 13) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  return digits.length >= 10 ? digits : '';
}

interface BakiKhataViewProps {
  customers: Customer[];
  transactions: BakiTransaction[];
  sales: SaleInvoice[];
  settings: ShopSettings;
  lang: Language;
  onAddCustomer: (data: { name: string; phone: string; address: string; initialDue?: number }) => void;
  onCollectPayment: (
    customerId: string,
    amount: number,
    method: 'cash' | 'bkash' | 'nagad' | 'rocket',
    note: string
  ) => void;
  onAddDirectBaki: (customerId: string, amount: number, note: string) => void;
  onShowReceipt: (invoice: SaleInvoice) => void;
}

interface CustomerLedgerRow {
  id: string;
  createdAt: string;
  kind: 'opening' | 'purchase' | 'manual_due' | 'payment';
  note: string;
  methodLabel: string;
  invoice?: SaleInvoice;
  bill: number;
  paid: number;
  balance: number;
}

export function BakiKhataView({
  customers,
  transactions,
  sales,
  settings,
  lang,
  onAddCustomer,
  onCollectPayment,
  onAddDirectBaki,
  onShowReceipt,
}: BakiKhataViewProps) {
  const dict = t(lang);
  const [search, setSearch] = useState('');
  const [onlyDue, setOnlyDue] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add Customer Modal
  const [showAddCust, setShowAddCust] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custInitialDue, setCustInitialDue] = useState('');

  // Collect Payment Modal
  const [collectTarget, setCollectTarget] = useState<Customer | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'bkash' | 'nagad' | 'rocket'>('cash');
  const [payNote, setPayNote] = useState('');

  // Manual Baki Modal
  const [bakiTarget, setBakiTarget] = useState<Customer | null>(null);
  const [bakiAmount, setBakiAmount] = useState('');
  const [bakiNote, setBakiNote] = useState('');

  // Full Customer Ledger Modal
  const [ledgerCustomerId, setLedgerCustomerId] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'debit' | 'credit'>('all');
  const [ledgerSort, setLedgerSort] = useState<'newest' | 'oldest'>('newest');

  const summary = useMemo(() => {
    const todayKey = getLocalDateKey();
    const totalDue = customers.reduce((sum, c) => sum + c.totalDue, 0);
    const dueCount = customers.filter((c) => c.totalDue > 0).length;
    const collectedToday = transactions
      .filter((tx) => tx.type === 'payment_received' && getLocalDateKey(tx.createdAt) === todayKey)
      .reduce((sum, tx) => sum + tx.amount, 0);
    return { totalDue, dueCount, collectedToday };
  }, [customers, transactions]);

  const customerTxCounts = useMemo(() => {
    const map = new Map<string, number>();
    const countedInvoices = new Set<string>();

    for (const s of sales) {
      if (s.customerId && s.status !== 'voided') {
        map.set(s.customerId, (map.get(s.customerId) || 0) + 1);
        countedInvoices.add(s.invoiceNo);
      }
    }
    for (const tx of transactions) {
      if (tx.type === 'due_added' && tx.invoiceNo && countedInvoices.has(tx.invoiceNo)) {
        continue;
      }
      map.set(tx.customerId, (map.get(tx.customerId) || 0) + 1);
    }
    return map;
  }, [sales, transactions]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (onlyDue && c.totalDue <= 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [customers, search, onlyDue]);

  const ledgerCustomer = useMemo(
    () => customers.find((c) => c.id === ledgerCustomerId) || null,
    [customers, ledgerCustomerId]
  );

  const ledgerData = useMemo(() => {
    if (!ledgerCustomer) {
      return { rows: [] as CustomerLedgerRow[], totalTxCount: 0 };
    }

    const completedSales = sales.filter(
      (s) => s.customerId === ledgerCustomer.id && s.status !== 'voided'
    );
    const completedInvoiceNos = new Set(completedSales.map((s) => s.invoiceNo));
    const voidedInvoiceNos = new Set(
      sales
        .filter((s) => s.customerId === ledgerCustomer.id && s.status === 'voided')
        .map((s) => s.invoiceNo)
    );

    const rawEntries: Array<Omit<CustomerLedgerRow, 'balance'>> = [];

    for (const s of completedSales) {
      const itemSummary = s.items
        .slice(0, 3)
        .map((it) => (lang === 'bn' ? it.nameBn : it.nameEn))
        .join(', ');
      const extraCount = s.items.length > 3 ? ` +${s.items.length - 3}` : '';
      rawEntries.push({
        id: s.id,
        createdAt: s.createdAt,
        kind: 'purchase',
        note: `${s.invoiceNo} — ${itemSummary}${extraCount}`,
        methodLabel: getPaymentLabel(s.paymentMethod, lang),
        invoice: s,
        bill: s.total,
        paid: s.paidAmount,
      });
    }

    for (const tx of transactions) {
      if (tx.customerId !== ledgerCustomer.id) continue;
      if (tx.invoiceNo && voidedInvoiceNos.has(tx.invoiceNo)) continue;
      if (tx.type === 'due_added' && tx.invoiceNo && completedInvoiceNos.has(tx.invoiceNo)) {
        continue;
      }

      if (tx.type === 'due_added') {
        rawEntries.push({
          id: tx.id,
          createdAt: tx.createdAt,
          kind: 'manual_due',
          note: tx.note,
          methodLabel: lang === 'bn' ? 'হাতে লেখা বাকি' : 'Manual Baki',
          bill: tx.amount,
          paid: 0,
        });
      } else {
        rawEntries.push({
          id: tx.id,
          createdAt: tx.createdAt,
          kind: 'payment',
          note: tx.note,
          methodLabel: tx.paymentMethod ? getPaymentLabel(tx.paymentMethod, lang) : '',
          bill: 0,
          paid: tx.amount,
        });
      }
    }

    rawEntries.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    const loggedBill = rawEntries.reduce((sum, e) => sum + e.bill, 0);
    const loggedPaid = rawEntries.reduce((sum, e) => sum + e.paid, 0);
    const expectedTotalPaid = Math.max(0, ledgerCustomer.totalSpent - ledgerCustomer.totalDue);

    const priorBill = Math.max(0, ledgerCustomer.totalSpent - loggedBill);
    const priorPaid = Math.max(0, expectedTotalPaid - loggedPaid);
    const priorNetDue = ledgerCustomer.totalDue - (loggedBill - loggedPaid);

    const rows: CustomerLedgerRow[] = [];
    let runningBalance = 0;

    if (priorBill > 0 || priorPaid > 0 || priorNetDue > 0) {
      const openingBill = priorBill > 0 ? priorBill : Math.max(0, priorNetDue);
      const openingPaid = priorPaid;
      runningBalance = Math.max(0, openingBill - openingPaid);
      rows.push({
        id: `opening_${ledgerCustomer.id}`,
        createdAt: ledgerCustomer.createdAt,
        kind: 'opening',
        note: dict.baki.openingHistory,
        methodLabel: '',
        bill: openingBill,
        paid: openingPaid,
        balance: runningBalance,
      });
    }

    for (const entry of rawEntries) {
      runningBalance = Math.max(0, runningBalance + entry.bill - entry.paid);
      rows.push({
        ...entry,
        balance: runningBalance,
      });
    }

    const filteredRows = rows.filter((row) => {
      if (ledgerFilter === 'all') return true;
      if (ledgerFilter === 'debit') return row.kind === 'purchase' || row.kind === 'manual_due';
      return row.kind === 'payment';
    });

    const sortedRows = ledgerSort === 'newest' ? [...filteredRows].reverse() : filteredRows;

    return {
      rows: sortedRows,
      totalTxCount: rawEntries.length,
    };
  }, [
    ledgerCustomer,
    sales,
    transactions,
    ledgerFilter,
    ledgerSort,
    lang,
    dict.baki.openingHistory,
  ]);

  const buildReminderMessage = (customer: Customer) => {
    if (customer.totalDue > 0) {
      return lang === 'bn'
        ? `আসসালামু আলাইকুম ${customer.name}, ${settings.shopName} থেকে বলছি। আপনার বর্তমান বকেয়া ${formatBDT(customer.totalDue)}। সুবিধামতো পরিশোধ করলে কৃতজ্ঞ থাকবো। ধন্যবাদ।`
        : `Assalamu Alaikum ${customer.name}, reminder from ${settings.shopName}. Your current Baki balance is ${formatBDT(customer.totalDue)}. Please settle at your convenience. Thank you!`;
    }
    return lang === 'bn'
      ? `আসসালামু আলাইকুম ${customer.name}, ${settings.shopName} থেকে বলছি।`
      : `Assalamu Alaikum ${customer.name}, greetings from ${settings.shopName}.`;
  };

  const buildWhatsAppHref = (customer: Customer) => {
    const waPhone = formatBdWhatsAppPhone(customer.phone);
    const encoded = encodeURIComponent(buildReminderMessage(customer));
    return waPhone ? `https://wa.me/${waPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  };

  const handleCopyReminder = async (customer: Customer) => {
    const msg = buildReminderMessage(customer);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(customer.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked in restricted frames
    }
  };

  const handleOpenLedger = (customerId: string) => {
    setLedgerCustomerId(customerId);
    setLedgerFilter('all');
  };

  const handleExportLedgerCsv = () => {
    if (!ledgerCustomer) return;
    const headers = ['Date', 'Type', 'Details', 'Method', 'Bill (BDT)', 'Paid (BDT)', 'Balance Due (BDT)'];
    const csvRows = ledgerData.rows.map((r) => [
      formatDateTime(r.createdAt, 'en'),
      r.kind,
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
    link.download = `customer-ledger-${ledgerCustomer.name.replace(/\s+/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.baki.totalDue}</p>
          <p className="mt-1.5 font-mono-num text-2xl font-bold text-red-600 dark:text-red-400">
            {formatBDT(summary.totalDue)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.baki.dueCustomers}</p>
          <p className="mt-1.5 font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100">
            {summary.dueCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.baki.collectedToday}</p>
          <p className="mt-1.5 font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatBDT(summary.collectedToday)}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.baki.searchCustomer}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setOnlyDue(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                onlyDue
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'bn' ? 'শুধু বাকি' : 'Due Only'}
            </button>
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
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddCust(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          {dict.baki.addCustomer}
        </button>
      </div>

      {/* Customer Ledger Directory Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3 bg-slate-50/50 dark:bg-slate-800/40">
          <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">{dict.baki.ledgerTitle}</h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{dict.baki.clickHint}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3 font-medium">{lang === 'bn' ? 'ক্রেতার নাম' : 'Customer'}</th>
                <th className="px-4 py-3 font-medium">{dict.common.phone}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.baki.totalBought}</th>
                <th className="px-4 py-3 text-right font-medium">{dict.baki.totalPaidLabel}</th>
                <th className="px-4 py-3 text-right font-medium">{lang === 'bn' ? 'বর্তমান বাকি' : 'Current Due'}</th>
                <th className="px-5 py-3 text-right font-medium">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400 dark:text-slate-500">
                    {dict.common.noData}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => {
                  const totalPaid = Math.max(0, c.totalSpent - c.totalDue);
                  const txCount = customerTxCounts.get(c.id) || 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleOpenLedger(c.id)}
                          className="group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 group-hover:underline transition-colors">
                            {c.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span>{c.address || (lang === 'bn' ? 'ঠিকানা নেই' : 'No address')}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono-num">
                              {txCount} {lang === 'bn' ? 'টি লেনদেন' : 'entries'}
                            </span>
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {c.phone || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {formatBDT(c.totalSpent)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                        {formatBDT(totalPaid)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono-num font-bold ${
                          c.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatBDT(c.totalDue)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenLedger(c.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <BookOpen className="h-3 w-3" />
                            {lang === 'bn' ? 'খাতা' : 'Ledger'}
                          </button>
                          {c.totalDue > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setCollectTarget(c);
                                setPayAmount(String(c.totalDue));
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                            >
                              <Wallet className="h-3 w-3" />
                              {dict.baki.collectPayment}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setBakiTarget(c)}
                            className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            +{lang === 'bn' ? 'বাকি' : 'Baki'}
                          </button>
                          {c.totalDue > 0 && (
                            <>
                              <a
                                href={buildWhatsAppHref(c)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={dict.baki.sendWhatsApp}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 whitespace-nowrap shrink-0"
                              >
                                <MessageCircle className="h-3 w-3" />
                                WhatsApp
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyReminder(c)}
                                title={dict.baki.copyReminder}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                              >
                                {copiedId === c.id ? (
                                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </>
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

      {/* Recent Baki Khata Activity */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'সর্বশেষ ক্রেতা লেনদেনের ইতিহাস' : 'Recent Customer Ledger Activity'}
          </h3>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500">{dict.common.noData}</div>
          ) : (
            transactions.slice(0, 12).map((tx) => {
              const cust = customers.find((x) => x.id === tx.customerId);
              return (
                <div key={tx.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {cust ? (
                        <button
                          type="button"
                          onClick={() => handleOpenLedger(cust.id)}
                          className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline text-left"
                        >
                          {cust.name}
                        </button>
                      ) : (
                        'Customer'
                      )}{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">— {tx.note}</span>
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 font-mono-num">
                      {formatDateTime(tx.createdAt, lang)}
                      {tx.paymentMethod && ` · ${getPaymentLabel(tx.paymentMethod, lang)}`}
                    </p>
                  </div>
                  <p
                    className={`font-mono-num font-bold whitespace-nowrap shrink-0 ${
                      tx.type === 'due_added' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {tx.type === 'due_added' ? '+' : '-'}
                    {formatBDT(tx.amount)}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Full Customer Accounting Ledger Modal */}
      {ledgerCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-lg">
            {/* Ledger Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {ledgerCustomer.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="font-mono-num">{ledgerCustomer.phone || '—'}</span>
                  {ledgerCustomer.address && (
                    <>
                      {' '}
                      <span aria-hidden="true">·</span> {ledgerCustomer.address}
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(ledgerCustomer.totalDue > 0 || ledgerCustomer.phone) && (
                  <a
                    href={buildWhatsAppHref(ledgerCustomer)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={dict.baki.sendWhatsApp}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                )}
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
                  onClick={() => setLedgerCustomerId(null)}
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
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.baki.totalBought}</p>
                <p className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                  {formatBDT(ledgerCustomer.totalSpent)}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.baki.totalPaidLabel}</p>
                <p className="mt-1 font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
                  {formatBDT(Math.max(0, ledgerCustomer.totalSpent - ledgerCustomer.totalDue))}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.baki.runningDue}</p>
                <p
                  className={`mt-1 font-mono-num text-base font-bold ${
                    ledgerCustomer.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatBDT(ledgerCustomer.totalDue)}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{dict.baki.txCount}</p>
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
                      { id: 'debit', label: lang === 'bn' ? 'কেনা ও বাকি' : 'Bills & Baki' },
                      { id: 'credit', label: lang === 'bn' ? 'টাকা জমা' : 'Payments' },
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
                  onClick={() => setBakiTarget(ledgerCustomer)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  +{lang === 'bn' ? 'বাকি যোগ' : 'Add Baki'}
                </button>
                {ledgerCustomer.totalDue > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCollectTarget(ledgerCustomer);
                      setPayAmount(String(ledgerCustomer.totalDue));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    {dict.baki.collectPayment}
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
                    <th className="px-4 py-3 text-right font-medium">{dict.baki.billCol}</th>
                    <th className="px-4 py-3 text-right font-medium">{dict.baki.paidCol}</th>
                    <th className="px-5 py-3 text-right font-medium">{dict.baki.runningDue}</th>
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.invoice ? (
                              <button
                                type="button"
                                onClick={() => onShowReceipt(row.invoice!)}
                                className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline text-left"
                              >
                                {row.note}
                              </button>
                            ) : (
                              <p className="font-medium text-slate-900 dark:text-slate-100">{row.note}</p>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span
                              className={
                                row.kind === 'purchase'
                                  ? 'font-medium text-slate-700 dark:text-slate-300'
                                  : row.kind === 'manual_due'
                                  ? 'font-medium text-red-600 dark:text-red-400'
                                  : row.kind === 'payment'
                                  ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                  : 'font-medium text-amber-700 dark:text-amber-400'
                              }
                            >
                              {row.kind === 'purchase'
                                ? lang === 'bn'
                                  ? 'মেমো ক্রয়'
                                  : 'Sale Invoice'
                                : row.kind === 'manual_due'
                                ? lang === 'bn'
                                  ? 'সরাসরি বাকি'
                                  : 'Manual Baki'
                                : row.kind === 'payment'
                                ? lang === 'bn'
                                  ? 'বাকি জমা'
                                  : 'Payment Received'
                                : dict.baki.openingHistory}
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
                        {formatBDT(ledgerCustomer.totalSpent)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatBDT(Math.max(0, ledgerCustomer.totalSpent - ledgerCustomer.totalDue))}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono-num font-bold whitespace-nowrap ${
                          ledgerCustomer.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatBDT(ledgerCustomer.totalDue)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddCust && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!custName.trim()) return;
              onAddCustomer({
                name: custName,
                phone: custPhone,
                address: custAddress,
                initialDue: parseFloat(custInitialDue) || 0,
              });
              setCustName('');
              setCustPhone('');
              setCustAddress('');
              setCustInitialDue('');
              setShowAddCust(false);
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.baki.addCustomer}</h3>
              <button type="button" onClick={() => setShowAddCust(false)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.pos.customerName} *</label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.phone}</label>
                  <input
                    type="text"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    placeholder="017XX-XXXXXX"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'bn' ? 'পূর্বের বাকি (৳)' : 'Opening Due (৳)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={custInitialDue}
                    onChange={(e) => setCustInitialDue(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.address}</label>
                <input
                  type="text"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddCust(false)}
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

      {/* Collect Payment Modal */}
      {collectTarget && (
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
              onCollectPayment(collectTarget.id, amt, payMethod, payNote);
              setCollectTarget(null);
              setPayNote('');
            }}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.baki.collectPayment}</h3>
              <button type="button" onClick={() => setCollectTarget(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">{collectTarget.name}</p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                {lang === 'bn' ? 'মোট বাকি:' : 'Current Due:'}{' '}
                <span className="font-bold text-red-600 dark:text-red-400">{formatBDT(collectTarget.totalDue)}</span>
              </p>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'জমা টাকার পরিমাণ (৳)' : 'Amount Received (৳)'}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={collectTarget.totalDue}
                  step="any"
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
                    setPayMethod(e.target.value as 'cash' | 'bkash' | 'nagad' | 'rocket')
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                >
                  <option value="cash">{getPaymentLabel('cash', lang)}</option>
                  <option value="bkash">{getPaymentLabel('bkash', lang)}</option>
                  <option value="nagad">{getPaymentLabel('nagad', lang)}</option>
                  <option value="rocket">{getPaymentLabel('rocket', lang)}</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.note}</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: আংশিক জমা' : 'e.g. Partial payment'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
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

      {/* Direct Manual Baki Modal */}
      {bakiTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseFloat(bakiAmount) || 0;
              if (amt <= 0) return;
              onAddDirectBaki(bakiTarget.id, amt, bakiNote);
              setBakiTarget(null);
              setBakiAmount('');
              setBakiNote('');
            }}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dict.baki.addDirectBaki}</h3>
              <button type="button" onClick={() => setBakiTarget(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{bakiTarget.name}</p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'বাকির পরিমাণ (৳)' : 'Baki Amount (৳)'}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={bakiAmount}
                  onChange={(e) => setBakiAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-num focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{dict.common.note}</label>
                <input
                  type="text"
                  value={bakiNote}
                  onChange={(e) => setBakiNote(e.target.value)}
                  placeholder={lang === 'bn' ? 'কি পণ্য নিলেন...' : 'Items taken...'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBakiTarget(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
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
