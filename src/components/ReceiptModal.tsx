import { Printer, X } from 'lucide-react';
import { Language, SaleInvoice, ShopSettings } from '../types/store';
import { formatBDT, formatDateTime, formatQty, getPaymentLabel, getUnitLabel } from '../utils/format';

interface ReceiptModalProps {
  invoice: SaleInvoice | null;
  settings: ShopSettings;
  lang: Language;
  onClose: () => void;
}

export function ReceiptModal({ invoice, settings, lang, onClose }: ReceiptModalProps) {
  if (!invoice) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="no-print flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'ক্যাশ মেমো / রসিদ' : 'Cash Memo / Receipt'}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              {lang === 'bn' ? 'প্রিন্ট করুন' : 'Print'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="p-6 bg-white text-slate-900 text-xs leading-relaxed">
          <div className="text-center border-b border-dashed border-slate-300 pb-3.5">
            <p className="text-base font-bold text-slate-900">{settings.shopName}</p>
            <p className="text-slate-600 mt-0.5">{settings.address}</p>
            <p className="font-mono-num text-slate-600">
              {lang === 'bn' ? 'মোবাইল:' : 'Mob:'} {settings.phone}
            </p>
          </div>

          <div className="py-3 border-b border-dashed border-slate-300 flex items-start justify-between gap-4">
            <div>
              <p className="font-mono-num font-semibold text-slate-900">{invoice.invoiceNo}</p>
              <p className="text-slate-500">{formatDateTime(invoice.createdAt, lang)}</p>
            </div>
            <div className="text-right">
              <p className="font-medium text-slate-800">{getPaymentLabel(invoice.paymentMethod, lang)}</p>
              {invoice.customerName && (
                <p className="text-slate-600">{invoice.customerName}</p>
              )}
            </div>
          </div>

          <table className="w-full my-3 border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 text-left font-medium">{lang === 'bn' ? 'বিবরণ' : 'Item'}</th>
                <th className="py-1.5 text-right font-medium">{lang === 'bn' ? 'পরিমাণ' : 'Qty'}</th>
                <th className="py-1.5 text-right font-medium">{lang === 'bn' ? 'দর' : 'Rate'}</th>
                <th className="py-1.5 text-right font-medium">{lang === 'bn' ? 'মোট' : 'Total'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.map((item, idx) => (
                <tr key={`${item.productId}-${idx}`}>
                  <td className="py-1.5 pr-2 text-slate-900 font-medium">
                    {lang === 'bn' ? item.nameBn : item.nameEn}
                  </td>
                  <td className="py-1.5 text-right font-mono-num whitespace-nowrap">
                    {formatQty(item.qty)} {getUnitLabel(item.unit, lang)}
                  </td>
                  <td className="py-1.5 text-right font-mono-num whitespace-nowrap">
                    {formatBDT(item.sellPrice)}
                  </td>
                  <td className="py-1.5 text-right font-mono-num font-semibold whitespace-nowrap">
                    {formatBDT(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-dashed border-slate-300 pt-3 space-y-1">
            <div className="flex justify-between text-slate-600">
              <span>{lang === 'bn' ? 'উপ-মোট' : 'Subtotal'}</span>
              <span className="font-mono-num">{formatBDT(invoice.subtotal)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>{lang === 'bn' ? 'ছাড়' : 'Discount'}</span>
                <span className="font-mono-num">-{formatBDT(invoice.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-200">
              <span>{lang === 'bn' ? 'সর্বমোট' : 'Net Total'}</span>
              <span className="font-mono-num">{formatBDT(invoice.total)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>{lang === 'bn' ? 'নগদ / জমা' : 'Paid'}</span>
              <span className="font-mono-num">{formatBDT(invoice.paidAmount)}</span>
            </div>
            {invoice.dueAmount > 0 && (
              <div className="flex justify-between text-red-600 font-semibold">
                <span>{lang === 'bn' ? 'বাকি থাকলো' : 'Baki Due'}</span>
                <span className="font-mono-num">{formatBDT(invoice.dueAmount)}</span>
              </div>
            )}
          </div>

          <p className="mt-5 pt-3 border-t border-dashed border-slate-300 text-center text-slate-500">
            {settings.receiptFooter}
          </p>
        </div>
      </div>
    </div>
  );
}
