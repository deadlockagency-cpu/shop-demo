import { useState } from 'react';
import { Printer, X, Receipt, FileText } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../lib/format';

export default function InvoiceModal({ order, items = [], onClose, defaultMode = 'a4' }) {
  const [printMode, setPrintMode] = useState(defaultMode);

  if (!order) return null;

  const lineItems = items.length > 0 ? items : order.order_items || [];
  const customerName =
    order.walkin_customer_name ||
    order.customer?.full_name ||
    order.customer?.email ||
    'Walk-in Customer';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        {/* Modal Toolbar (hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Invoice {order.order_number}
            </span>
            <div className="ml-2 inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setPrintMode('a4')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  printMode === 'a4'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                A4 Invoice
              </button>
              <button
                type="button"
                onClick={() => setPrintMode('thermal')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  printMode === 'thermal'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                80mm Thermal
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Bill
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Area */}
        <div className="p-6 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <div
            className={`invoice-print-container mx-auto ${
              printMode === 'thermal'
                ? 'invoice-thermal max-w-[300px] font-mono text-xs'
                : 'invoice-a4 max-w-xl text-sm'
            }`}
          >
            {/* Store Header */}
            <div
              className={`border-b border-dashed border-slate-300 pb-4 ${
                printMode === 'thermal' ? 'text-center' : 'flex justify-between items-start'
              }`}
            >
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  OmniShop Retail
                </h2>
                <p className="text-xs text-slate-500">
                  Unified Storefront & POS Billing
                </p>
              </div>
              <div className={printMode === 'thermal' ? 'mt-2' : 'text-right'}>
                <p className="font-mono font-semibold text-slate-900">
                  {order.order_number}
                </p>
                <p className="text-xs text-slate-500">
                  {formatDateTime(order.created_at)}
                </p>
              </div>
            </div>

            {/* Meta Info */}
            <div className="grid grid-cols-2 gap-3 border-b border-dashed border-slate-300 py-3 text-xs">
              <div>
                <span className="text-slate-500 block">Customer</span>
                <span className="font-medium text-slate-900">{customerName}</span>
                {order.walkin_customer_phone && (
                  <span className="block text-slate-500">{order.walkin_customer_phone}</span>
                )}
                {order.shipping_address && (
                  <span className="block text-slate-500 mt-0.5">{order.shipping_address}</span>
                )}
              </div>
              <div className="text-right">
                <span className="text-slate-500 block">Channel & Payment</span>
                <span className="font-medium text-slate-900 uppercase">
                  {order.channel === 'offline_pos' ? 'POS' : 'Online'} • {order.payment_method}
                </span>
                <span className="block text-slate-500 capitalize">
                  Status: {order.order_status} ({order.payment_status})
                </span>
              </div>
            </div>

            {/* Line Items */}
            <table className="w-full py-3 border-b border-dashed border-slate-300">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 font-medium text-right">Qty</th>
                  <th className="py-2 font-medium text-right">Price</th>
                  <th className="py-2 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lineItems.map((item, idx) => (
                  <tr key={item.id || `${item.product_id}-${idx}`}>
                    <td className="py-2 pr-2 text-slate-900 font-medium">
                      {item.product_name}
                    </td>
                    <td className="py-2 text-right text-slate-700">{item.quantity}</td>
                    <td className="py-2 text-right text-slate-700">
                      {formatCurrency(item.unit_price)}
                    </td>
                    <td className="py-2 text-right font-medium text-slate-900">
                      {formatCurrency(item.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span>{formatCurrency(order.tax_amount)}</span>
              </div>
              {Number(order.discount_amount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatCurrency(order.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span>{formatCurrency(order.total_amount)}</span>
              </div>
            </div>

            <p className="mt-6 text-center text-[11px] text-slate-500">
              Thank you for shopping with OmniShop!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
