'use client';

import { adminFetch } from '@/lib/admin-api';

import AdminDialog from '@/components/AdminDialog';

import { useRefreshAdminCounts } from '@/components/AdminMenu';
import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CircleAlert,
  Eye,
  LoaderCircle,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';

type QuoteStatus = 'new' | 'processing' | 'sent' | 'accepted' | 'refused' | 'closed';
type ContactStatus = 'new' | 'read' | 'replied' | 'archived';

type QuoteRequest = {
  id: number;
  public_id: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  event_type: string;
  event_date: string | null;
  guest_count: number | null;
  location: string | null;
  budget_indication: string | null;
  products_requested: string | null;
  message: string | null;
  status: QuoteStatus;
  internal_notes: string | null;
  created_at: string;
};

type ContactRequest = {
  id: number;
  name: string;
  contact_phone: string | null;
  contact_email: string | null;
  message: string;
  status: ContactStatus;
  created_at: string;
};

type SelectedRequest =
  | { kind: 'quote'; request: QuoteRequest }
  | { kind: 'contact'; request: ContactRequest }
  | null;

const QUOTE_STATUSES: { value: QuoteStatus; label: string }[] = [
  { value: 'new', label: 'Nouveau' },
  { value: 'processing', label: 'En cours' },
  { value: 'sent', label: 'Devis envoyé' },
  { value: 'accepted', label: 'Accepté' },
  { value: 'refused', label: 'Refusé' },
  { value: 'closed', label: 'Clôturé' },
];

const CONTACT_STATUSES: { value: ContactStatus; label: string }[] = [
  { value: 'new', label: 'Nouveau' },
  { value: 'read', label: 'Lu' },
  { value: 'replied', label: 'Répondu' },
  { value: 'archived', label: 'Archivé' },
];

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await adminFetch(url, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,

      },
    });
  } catch {
    throw new Error('Impossible de joindre le serveur.');
  }
  if (!response.ok) {
    let message = `Erreur serveur (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body?.detail === 'string') message = body.detail;
    } catch {
      // Keep status message
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-TN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export default function AdminDemandesPage() {
  const refreshAdminCounts = useRefreshAdminCounts();
  const [tab, setTab] = useState<'quotes' | 'contacts'>('quotes');
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);
  const [contacts, setContacts] = useState<ContactRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<SelectedRequest>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError('');
    const [qRes, cRes] = await Promise.allSettled([
      request<QuoteRequest[]>(`/api/v1/admin/quote-requests`),
      request<ContactRequest[]>(`/api/v1/admin/contact-requests`),
    ]);
    const errs: string[] = [];
    if (qRes.status === 'fulfilled') setQuotes(qRes.value);
    else errs.push('Impossible de charger les devis.');
    if (cRes.status === 'fulfilled') setContacts(cRes.value);
    else errs.push('Impossible de charger les messages.');
    if (errs.length) setError(errs.join(' '));
  }, []);

  useEffect(() => {
    const paramTab = new URLSearchParams(window.location.search).get('tab');
    if (paramTab === 'quotes' || paramTab === 'contacts') {
      setTab(paramTab);
    }

    loadAll().finally(() => setLoading(false));
  }, [loadAll]);

  const updateQuoteStatus = async (quoteId: number, status: QuoteStatus) => {
    setUpdatingId(`q-${quoteId}`);
    setError('');
    try {
      await request(`/api/v1/admin/quote-requests/${quoteId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      void refreshAdminCounts();
      setQuotes((prev) => prev.map((q) => (q.id === quoteId ? { ...q, status } : q)));
      setNotice('Statut du devis mis à jour.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Mise à jour impossible.');
    } finally {
      setUpdatingId(null);
    }
  };

  const updateContactStatus = async (contactId: number, status: ContactStatus) => {
    setUpdatingId(`c-${contactId}`);
    setError('');
    try {
      await request(`/api/v1/admin/contact-requests/${contactId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      void refreshAdminCounts();
      setContacts((prev) => prev.map((c) => (c.id === contactId ? { ...c, status } : c)));
      setNotice('Statut du message mis à jour.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Mise à jour impossible.');
    } finally {
      setUpdatingId(null);
    }
  };

  const deleteRequest = async (
    kind: 'quote' | 'contact',
    id: number,
    contactName: string,
  ) => {
    const isQuote = kind === 'quote';
    const label = isQuote ? 'la demande de devis' : 'le message de contact';
    if (!window.confirm(`Supprimer définitivement ${label} de ${contactName} ?`)) return;

    const key = `${isQuote ? 'q' : 'c'}-${id}`;
    setDeletingId(key);
    setError('');
    try {
      await request<void>(
        `/api/v1/admin/${isQuote ? 'quote-requests' : 'contact-requests'}/${id}`,

        { method: 'DELETE' },
      );
      void refreshAdminCounts();
      if (isQuote) {
        setQuotes((current) => current.filter((quote) => quote.id !== id));
      } else {
        setContacts((current) => current.filter((contact) => contact.id !== id));
      }
      setSelectedRequest(null);
      setNotice(isQuote ? 'La demande de devis a été supprimée.' : 'Le message de contact a été supprimé.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La suppression a échoué.');
    } finally {
      setDeletingId(null);
    }
  };

  const newQuotesCount = quotes.filter((q) => q.status === 'new').length;
  const newContactsCount = contacts.filter((c) => c.status === 'new').length;

  return (
    <div className="text-[#232524]">
        <main className="mx-auto max-w-[1500px] px-4 py-7 sm:px-7 sm:py-9 lg:px-10">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setTab('quotes')}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                tab === 'quotes'
                  ? 'bg-[#123328] text-white'
                  : 'border border-[#EDE5D5] bg-white text-[#123328] hover:bg-[#FAF7F2]'
              }`}
            >
              Demandes de devis ({quotes.length})
              {newQuotesCount > 0 && (
                <span className="ml-2 rounded-full bg-[#C2934B] px-2 py-0.5 text-xs text-[#123328]">
                  {newQuotesCount} nouv.
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('contacts')}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                tab === 'contacts'
                  ? 'bg-[#123328] text-white'
                  : 'border border-[#EDE5D5] bg-white text-[#123328] hover:bg-[#FAF7F2]'
              }`}
            >
              Messages de contact ({contacts.length})
              {newContactsCount > 0 && (
                <span className="ml-2 rounded-full bg-[#B84A27] px-2 py-0.5 text-xs text-white">
                  {newContactsCount} nouv.
                </span>
              )}
            </button>
          </div>

          {error && (
            <div role="alert" className="mb-5 flex items-center gap-3 rounded-xl border border-[#f1caca] bg-[#fff4f2] p-4 text-sm text-[#9b3b32]">
              <CircleAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div role="status" className="mb-5 flex items-center justify-between rounded-xl border border-[#d6e6d9] bg-[#f3faf4] p-4 text-sm text-[#1d5e37]">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice('')} className="text-xs font-semibold underline">
                Fermer
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-[#EDE5D5] bg-white text-sm text-[#667468]">
              <LoaderCircle className="mr-3 h-5 w-5 animate-spin text-[#C2934B]" />
              Chargement des demandes…
            </div>
          ) : tab === 'quotes' ? (
            quotes.length === 0 ? (
              <div className="rounded-2xl border border-[#EDE5D5] bg-white p-10 text-center text-sm text-[#667468]">
                Aucune demande de devis pour le moment.
              </div>
            ) : (
              <div className="space-y-4">
                {quotes.map((quote) => (
                  <article
                    key={quote.id}
                    className="rounded-2xl border border-[#EDE5D5] bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-[#123328]">{quote.contact_name}</h2>
                          <span className="rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-xs font-semibold text-[#8C5F24]">
                            {quote.event_type}
                          </span>
                          {quote.status === 'new' && (
                            <span className="rounded-full bg-[#B84A27] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                              Nouveau
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#667468]">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" /> {quote.contact_phone}
                          </span>
                          {quote.contact_email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3.5 w-3.5" /> {quote.contact_email}
                            </span>
                          )}
                          {quote.event_date && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" /> {formatDate(quote.event_date)}
                            </span>
                          )}
                          {quote.guest_count != null && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5" /> {quote.guest_count} convives
                            </span>
                          )}
                          {quote.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" /> {quote.location}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label htmlFor={`quote-status-${quote.id}`} className="sr-only">
                          Statut du devis
                        </label>
                        <select
                          id={`quote-status-${quote.id}`}
                          value={quote.status}
                          disabled={updatingId === `q-${quote.id}`}
                          onChange={(e) => updateQuoteStatus(quote.id, e.target.value as QuoteStatus)}
                          className="h-10 rounded-xl border border-[#EDE5D5] bg-white px-3 text-xs font-semibold text-[#123328] outline-none focus:border-[#C2934B]"
                        >
                          {QUOTE_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {(quote.products_requested || quote.budget_indication || quote.message) && (
                      <div className="mt-4 space-y-1.5 rounded-xl bg-[#FAF7F2] p-3.5 text-xs text-[#232524]">
                        {quote.products_requested && (
                          <p>
                            <span className="font-semibold">Plats souhaités :</span> {quote.products_requested}
                          </p>
                        )}
                        {quote.budget_indication && (
                          <p>
                            <span className="font-semibold">Budget indicatif :</span> {quote.budget_indication}
                          </p>
                        )}
                        {quote.message && (
                          <p>
                            <span className="font-semibold">Message :</span> {quote.message}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F2EEE6] pt-3">
                      <p className="text-[11px] text-[#89938a]">Reçu le {formatDate(quote.created_at)}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedRequest({ kind: 'quote', request: quote })}
                          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#EDE5D5] px-3 text-xs font-semibold text-[#123328] transition hover:border-[#C2934B] hover:bg-[#FAF7F2]"
                        >
                          <Eye className="h-4 w-4" /> Lire la demande
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === `q-${quote.id}`}
                          onClick={() => void deleteRequest('quote', quote.id, quote.contact_name)}
                          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#f1d8d4] px-3 text-xs font-semibold text-[#a1453c] transition hover:bg-[#fff4f2] disabled:opacity-50"
                        >
                          {deletingId === `q-${quote.id}` ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                          Supprimer
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )
          ) : contacts.length === 0 ? (
            <div className="rounded-2xl border border-[#EDE5D5] bg-white p-10 text-center text-sm text-[#667468]">
              Aucun message de contact pour le moment.
            </div>
          ) : (
            <div className="space-y-4">
              {contacts.map((contact) => (
                <article
                  key={contact.id}
                  className="rounded-2xl border border-[#EDE5D5] bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-[#123328]">{contact.name}</h2>
                        {contact.status === 'new' && (
                          <span className="rounded-full bg-[#B84A27] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            Nouveau
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#667468]">
                        {contact.contact_phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" /> {contact.contact_phone}
                          </span>
                        )}
                        {contact.contact_email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5" /> {contact.contact_email}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label htmlFor={`contact-status-${contact.id}`} className="sr-only">
                        Statut du message
                      </label>
                      <select
                        id={`contact-status-${contact.id}`}
                        value={contact.status}
                        disabled={updatingId === `c-${contact.id}`}
                        onChange={(e) => updateContactStatus(contact.id, e.target.value as ContactStatus)}
                        className="h-10 rounded-xl border border-[#EDE5D5] bg-white px-3 text-xs font-semibold text-[#123328] outline-none focus:border-[#C2934B]"
                      >
                        {CONTACT_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F2EEE6] pt-3">
                    <p className="text-[11px] text-[#89938a]">Reçu le {formatDate(contact.created_at)}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRequest({ kind: 'contact', request: contact })}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#EDE5D5] px-3 text-xs font-semibold text-[#123328] transition hover:border-[#C2934B] hover:bg-[#FAF7F2]"
                      >
                        <Eye className="h-4 w-4" /> Lire le message
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === `c-${contact.id}`}
                        onClick={() => void deleteRequest('contact', contact.id, contact.name)}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#f1d8d4] px-3 text-xs font-semibold text-[#a1453c] transition hover:bg-[#fff4f2] disabled:opacity-50"
                      >
                        {deletingId === `c-${contact.id}` ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                        Supprimer
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </main>
      {selectedRequest && (
        <AdminDialog labelledBy="request-detail-title" onClose={() => setSelectedRequest(null)} busy={Boolean(deletingId || updatingId)} className="open:flex items-center justify-center p-4">
          <section
            className="max-h-full w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <header className="sticky top-0 flex items-start justify-between gap-4 border-b border-[#EDE5D5] bg-white p-5 sm:p-6">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8C5F24]">
                  {selectedRequest.kind === 'quote' ? 'Demande de devis' : 'Message de contact'}
                </p>
                <h2 id="request-detail-title" className="mt-1 text-xl font-semibold text-[#123328]">
                  {selectedRequest.kind === 'quote'
                    ? selectedRequest.request.contact_name
                    : selectedRequest.request.name}
                </h2>
                <p className="mt-1 text-xs text-[#89938a]">
                  Reçu le {formatDate(selectedRequest.request.created_at)}
                </p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setSelectedRequest(null)} disabled={Boolean(deletingId || updatingId)}
                aria-label="Fermer le détail"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[#EDE5D5] text-[#536057] hover:bg-[#FAF7F2]"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="space-y-5 p-5 sm:p-6">
              {selectedRequest.kind === 'quote' ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <RequestDetail label="Téléphone" value={selectedRequest.request.contact_phone} />
                    <RequestDetail label="E-mail" value={selectedRequest.request.contact_email} />
                    <RequestDetail label="Événement" value={selectedRequest.request.event_type} />
                    <RequestDetail label="Date" value={formatDate(selectedRequest.request.event_date)} />
                    <RequestDetail
                      label="Nombre de convives"
                      value={selectedRequest.request.guest_count?.toString()}
                    />
                    <RequestDetail label="Lieu" value={selectedRequest.request.location} />
                    <RequestDetail label="Budget indicatif" value={selectedRequest.request.budget_indication} />
                    <RequestDetail
                      label="Statut"
                      value={QUOTE_STATUSES.find((item) => item.value === selectedRequest.request.status)?.label}
                    />
                  </div>
                  <RequestDetail label="Plats souhaités" value={selectedRequest.request.products_requested} />
                  <RequestMessage value={selectedRequest.request.message} />
                </>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <RequestDetail label="Téléphone" value={selectedRequest.request.contact_phone} />
                    <RequestDetail label="E-mail" value={selectedRequest.request.contact_email} />
                    <RequestDetail
                      label="Statut"
                      value={CONTACT_STATUSES.find((item) => item.value === selectedRequest.request.status)?.label}
                    />
                  </div>
                  <RequestMessage value={selectedRequest.request.message} />
                </>
              )}
            </div>
            <footer className="flex justify-end gap-2 border-t border-[#EDE5D5] bg-[#FAF7F2] p-4 sm:px-6">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() =>
                  selectedRequest.kind === 'quote'
                    ? void deleteRequest('quote', selectedRequest.request.id, selectedRequest.request.contact_name)
                    : void deleteRequest('contact', selectedRequest.request.id, selectedRequest.request.name)
                }
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#f1d8d4] bg-white px-3 text-xs font-semibold text-[#a1453c] hover:bg-[#fff4f2] disabled:opacity-50"
              >
                {deletingId ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Supprimer
              </button>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)} disabled={Boolean(deletingId || updatingId)}
                className="min-h-10 rounded-lg bg-[#123328] px-4 text-xs font-semibold text-white hover:bg-[#1b4837]"
              >
                Fermer
              </button>
            </footer>
          </section>
        </AdminDialog>
      )}
    </div>
  );
}

function RequestDetail({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="min-w-0 rounded-xl bg-[#FAF7F2] p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C5F24]">{label}</p>
      <p className="mt-1 break-words text-sm text-[#232524]">{value}</p>
    </div>
  );
}

function RequestMessage({ value }: { value: string | null | undefined }) {
  return (
    <div className="rounded-xl border border-[#EDE5D5] p-4">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C5F24]">Message</p>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#232524]">
        {value || 'Aucun message complémentaire.'}
      </p>
    </div>
  );
}
