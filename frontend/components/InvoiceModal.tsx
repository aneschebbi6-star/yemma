'use client';

import { useState } from 'react';
import { Plus, Printer, Trash2, X } from 'lucide-react';
import AdminDialog from '@/components/AdminDialog';
import YemmaLogo from '@/components/YemmaLogo';

type InvoiceItem = {
  product_name: string;
  variant_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
};

export type InvoiceOrder = {
  order_number: string;
  created_at: string;
  delivery_fee: number;
  delivery_address: string | null;
  zone_name: string | null;
  payment_status: 'unpaid' | 'paid' | 'refunded';
  customer: { name: string; phone: string; email: string | null } | null;
  items: InvoiceItem[];
};

type InvoiceLine = {
  description: string;
  unit: string;
  quantity: string;
  unit_price: string;
};

type Props = {
  order: InvoiceOrder;
  onClose: () => void;
};

const fieldClass =
  'w-full rounded-lg border border-[#EDE5D5] bg-white px-2.5 py-2 text-sm text-[#232524] outline-none focus:border-[#C2934B]';

function dateInputValue(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMoney(value: number) {
  return `${value.toFixed(3)} TND`;
}

function amountInMillimes(value: string) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 1000) : 0;
}

export default function InvoiceModal({ order, onClose }: Props) {
  const [invoiceNumber, setInvoiceNumber] = useState(order.order_number);
  const [invoiceDate, setInvoiceDate] = useState(dateInputValue(order.created_at));
  const [customerName, setCustomerName] = useState(order.customer?.name || '');
  const [customerPhone, setCustomerPhone] = useState(order.customer?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(order.customer?.email || '');
  const [deliveryDetails, setDeliveryDetails] = useState(
    [order.zone_name, order.delivery_address].filter(Boolean).join('\n'),
  );
  const [deliveryFee, setDeliveryFee] = useState(order.delivery_fee.toFixed(3));
  const [lines, setLines] = useState<InvoiceLine[]>(
    order.items.map((item) => ({
      description: [item.product_name, item.variant_name].filter(Boolean).join(' — '),
      unit: item.unit,
      quantity: String(item.quantity),
      unit_price: item.unit_price.toFixed(3),
    })),
  );

  const subtotalMillimes = lines.reduce((total, line) => {
    const quantity = Number(line.quantity);
    const count = Number.isFinite(quantity) ? quantity : 0;
    return total + Math.round(count * amountInMillimes(line.unit_price));
  }, 0);
  const deliveryMillimes = amountInMillimes(deliveryFee);
  const totalMillimes = subtotalMillimes + deliveryMillimes;

  const updateLine = (index: number, patch: Partial<InvoiceLine>) => {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      ),
    );
  };

  return (
    <AdminDialog labelledBy="invoice-title" onClose={onClose} className="invoice-print-root overflow-y-auto p-0 sm:p-6">
      <article className="invoice-print-sheet mx-auto min-h-full w-full max-w-3xl bg-white p-5 text-[#232524] shadow-2xl sm:min-h-0 sm:rounded-2xl sm:p-10">
        <div className="invoice-no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FAF7F2] p-4">
          <div>
            <p className="text-sm font-semibold text-[#123328]">Facture modifiable</p>
            <p className="mt-1 text-xs text-[#667468]">
              Les modifications ne seront pas enregistrées dans la commande.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#EDE5D5] bg-white px-3 text-xs font-semibold text-[#536057]"
            >
              <X className="h-4 w-4" /> Fermer
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#123328] px-4 text-xs font-semibold text-white hover:bg-[#1b4837]"
            >
              <Printer className="h-4 w-4" /> Imprimer
            </button>
          </div>
        </div>

        <header className="flex flex-col justify-between gap-6 border-b-2 border-[#123328] pb-6 sm:flex-row sm:items-start">
          <div>
            <YemmaLogo className="h-24 w-auto" variant="original" />
            <p className="mt-4 text-sm text-[#536057]">+216 93 080 722</p>
            <p className="text-sm text-[#536057]">yemmamaison1@gmail.com</p>
          </div>
          <div className="grid gap-3 sm:w-64">
            <h1 id="invoice-title" className="text-3xl font-semibold text-[#123328]">
              Facture
            </h1>
            <label className="text-xs font-semibold text-[#667468]">
              N° facture
              <input
                value={invoiceNumber}
                onChange={(event) => setInvoiceNumber(event.target.value)}
                className={`${fieldClass} mt-1`}
                aria-label="Numéro de facture"
              />
            </label>
            <label className="text-xs font-semibold text-[#667468]">
              Date
              <input
                type="date"
                value={invoiceDate}
                onChange={(event) => setInvoiceDate(event.target.value)}
                className={`${fieldClass} mt-1`}
                aria-label="Date de facture"
              />
            </label>
          </div>
        </header>

        <section className="grid gap-6 py-6 sm:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8C5F24]">
              Facturé à
            </h2>
            <label className="block text-xs font-semibold text-[#667468]">
              Nom du client
              <input
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                className={`${fieldClass} mt-1`}
                aria-label="Nom du client sur la facture"
              />
            </label>
            <label className="block text-xs font-semibold text-[#667468]">
              Téléphone
              <input
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
                className={`${fieldClass} mt-1`}
                aria-label="Téléphone du client sur la facture"
              />
            </label>
            <label className="block text-xs font-semibold text-[#667468]">
              E-mail
              <input
                type="email"
                value={customerEmail}
                onChange={(event) => setCustomerEmail(event.target.value)}
                className={`${fieldClass} mt-1`}
                aria-label="E-mail du client sur la facture"
              />
            </label>
          </div>
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8C5F24]">
              Livraison
            </h2>
            <label className="block text-xs font-semibold text-[#667468]">
              Zone et adresse
              <textarea
                value={deliveryDetails}
                onChange={(event) => setDeliveryDetails(event.target.value)}
                rows={5}
                className={`${fieldClass} mt-1 resize-y`}
                aria-label="Zone et adresse de livraison sur la facture"
              />
            </label>
            <p className="text-xs text-[#667468]">
              Référence commande : <span className="font-semibold">{order.order_number}</span>
            </p>
            <p className="text-xs text-[#667468]">
              Paiement :{' '}
              <span className="font-semibold">
                {order.payment_status === 'paid'
                  ? 'Payée'
                  : order.payment_status === 'refunded'
                    ? 'Remboursée'
                    : 'À payer'}
              </span>
            </p>
          </div>
        </section>

        <div className="invoice-no-print mb-3 flex justify-end">
          <button
            type="button"
            onClick={() =>
              setLines((current) => [
                ...current,
                { description: '', unit: '', quantity: '1', unit_price: '0.000' },
              ])
            }
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#EDE5D5] px-3 text-xs font-semibold text-[#123328]"
          >
            <Plus className="h-4 w-4" /> Ajouter un article
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-[#EDE5D5] text-xs uppercase tracking-wide text-[#667468]">
                <th className="py-3 pr-3 font-semibold">Désignation</th>
                <th className="px-2 py-3 font-semibold">Unité</th>
                <th className="px-2 py-3 font-semibold">Qté</th>
                <th className="px-2 py-3 font-semibold">Prix unitaire</th>
                <th className="py-3 pl-2 text-right font-semibold">Montant</th>
                <th className="invoice-no-print w-10" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => {
                const quantity = Number(line.quantity);
                const lineMillimes = Math.round(
                  (Number.isFinite(quantity) ? quantity : 0) *
                    amountInMillimes(line.unit_price),
                );
                return (
                  <tr key={index} className="border-b border-[#F2EEE6] align-middle">
                    <td className="py-2 pr-3">
                      <input
                        value={line.description}
                        onChange={(event) => updateLine(index, { description: event.target.value })}
                        className={fieldClass}
                        aria-label={`Désignation de l’article ${index + 1}`}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        value={line.unit}
                        onChange={(event) => updateLine(index, { unit: event.target.value })}
                        className={`${fieldClass} w-20`}
                        aria-label={`Unité de l’article ${index + 1}`}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={line.quantity}
                        onChange={(event) => updateLine(index, { quantity: event.target.value })}
                        className={`${fieldClass} w-20`}
                        aria-label={`Quantité de l’article ${index + 1}`}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        value={line.unit_price}
                        onChange={(event) => updateLine(index, { unit_price: event.target.value })}
                        className={`${fieldClass} w-28`}
                        aria-label={`Prix unitaire de l’article ${index + 1}`}
                      />
                    </td>
                    <td className="py-2 pl-2 text-right font-medium">
                      {formatMoney(lineMillimes / 1000)}
                    </td>
                    <td className="invoice-no-print pl-2">
                      <button
                        type="button"
                        onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                        aria-label={`Retirer l’article ${index + 1} de la facture`}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-[#EDE5D5] text-[#9b3b32]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <section className="ml-auto mt-6 w-full space-y-3 sm:w-72">
          <div className="flex items-center justify-between text-sm text-[#536057]">
            <span>Sous-total</span>
            <span>{formatMoney(subtotalMillimes / 1000)}</span>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm text-[#536057]">
            <span>Livraison (TND)</span>
            <input
              type="number"
              min="0"
              step="0.001"
              value={deliveryFee}
              onChange={(event) => setDeliveryFee(event.target.value)}
              className={`${fieldClass} w-32 text-right`}
              aria-label="Frais de livraison sur la facture"
            />
          </label>
          <div className="flex items-center justify-between border-t-2 border-[#123328] pt-3 text-lg font-bold text-[#123328]">
            <span>Total TTC</span>
            <span>{formatMoney(totalMillimes / 1000)}</span>
          </div>
        </section>

        <footer className="mt-12 border-t border-[#EDE5D5] pt-4 text-center text-xs text-[#879289]">
          Merci pour votre confiance.
        </footer>
      </article>
    </AdminDialog>
  );
}
