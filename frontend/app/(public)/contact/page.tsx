'use client';

import React, { useState } from 'react';
import {
  Send,
  CheckCircle2,
  Mail,
  Instagram,
  MessageCircle,
  Clock,
  MapPin,
  ArrowUpRight,
} from 'lucide-react';
import { API_URL } from '@/lib/api';

const WHATSAPP_NUMBER = '21693080722';
const WHATSAPP_DISPLAY = '+216 93 080 722';
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  'Bonjour YEMMA, j’ai une question :',
)}`;

const CHANNELS = [
  {
    icon: Mail,
    label: 'E-mail',
    value: 'yemmamaison1@gmail.com',
    hint: 'Devis, partenariats et factures',
    href: 'mailto:yemmamaison1@gmail.com',
    external: false,
  },
  {
    icon: Instagram,
    label: 'Instagram',
    value: '@yemma.maison',
    hint: 'Nos plats et événements en images',
    href: 'https://www.instagram.com/yemma.maison?utm_source=ig_web_button_share_sheet&cnvx=ZDNlZDc0MzIxNw==',
    external: true,
  },
];

const INFOS = [
  { icon: Clock, text: 'Précommandes 24 h à 48 h à l’avance' },
  { icon: MapPin, text: 'Livraison dans le Grand Tunis' },
];

const EMPTY_FORM = { name: '', contact_phone: '', contact_email: '', message: '' };

const inputClass =
  'w-full h-12 px-4 rounded-xl border border-yemma-ivory-dark bg-yemma-ivory/40 text-sm text-yemma-dark placeholder:text-yemma-dark/40 focus:bg-white focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none transition-colors';
const labelClass = 'block text-sm font-semibold text-yemma-dark mb-1.5';

export default function ContactPage() {
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const update = (field: keyof typeof EMPTY_FORM) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setFormData({ ...formData, [field]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Sans téléphone ni e-mail, l'équipe ne peut pas répondre
    if (!formData.contact_phone.trim() && !formData.contact_email.trim()) {
      setErrorMsg('Indiquez un numéro de téléphone ou une adresse e-mail pour que l’on puisse vous répondre.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setSubmitted(true);
        setFormData(EMPTY_FORM);
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.detail || 'Le message n’a pas pu être envoyé. Réessayez ou écrivez-nous sur WhatsApp.');
      }
    } catch {
      setErrorMsg('Le message n’a pas pu être envoyé. Réessayez ou écrivez-nous sur WhatsApp.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
      <div className="max-w-6xl mx-auto">
        {/* En-tête */}
        <header className="max-w-2xl">
          <p className="inline-flex items-center gap-3 text-yemma-gold text-xs font-semibold uppercase tracking-[0.25em]">
            <span aria-hidden className="h-px w-8 bg-yemma-gold/70" />
            Contact
          </p>
          <h1 className="mt-5 font-serif text-4xl sm:text-5xl font-bold tracking-tight text-yemma-green">
            Parlons de votre commande
          </h1>
          <p className="mt-4 text-base sm:text-lg text-yemma-dark/70 font-light leading-relaxed">
            Une question sur un plat, une allergie ou une réception à organiser ? Écrivez-nous,
            nous vous répondons rapidement.
          </p>
        </header>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-5 gap-6 lg:gap-8 items-start">
          {/* Coordonnées */}
          <aside className="lg:col-span-2 space-y-6">
            {/* WhatsApp : canal principal */}
            <div className="rounded-3xl bg-yemma-green-dark text-yemma-ivory p-7 sm:p-8">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#25D366]/15 text-[#25D366]">
                <MessageCircle className="w-5 h-5" />
              </span>
              <h2 className="mt-5 font-serif text-2xl font-bold">Le plus rapide : WhatsApp</h2>
              <p className="mt-2 text-sm text-yemma-ivory/70 font-light leading-relaxed">
                Commandes, questions ou devis : échangez directement avec notre équipe.
              </p>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 h-12 w-full rounded-full bg-[#25D366] hover:brightness-95 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4" />
                Écrire sur WhatsApp
              </a>
              <p className="mt-3 text-center text-sm text-yemma-ivory/60">{WHATSAPP_DISPLAY}</p>
            </div>

            {/* Autres canaux */}
            <ul className="rounded-3xl bg-white border border-yemma-gold/20 divide-y divide-yemma-ivory-dark">
              {CHANNELS.map(({ icon: Icon, label, value, hint, href, external }) => (
                <li key={label}>
                  <a
                    href={href}
                    {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="group flex items-center gap-4 p-5 hover:bg-yemma-ivory/60 transition-colors first:rounded-t-3xl last:rounded-b-3xl"
                  >
                    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-yemma-green/10 text-yemma-green">
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-yemma-dark/55">{label}</span>
                      <span className="block text-sm font-bold text-yemma-green truncate">{value}</span>
                      <span className="block text-xs text-yemma-dark/55">{hint}</span>
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-yemma-dark/30 group-hover:text-yemma-gold transition-colors" />
                  </a>
                </li>
              ))}
            </ul>

            {/* Infos pratiques */}
            <ul className="space-y-3 px-1">
              {INFOS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-sm text-yemma-dark/70">
                  <Icon className="w-4 h-4 text-yemma-gold flex-shrink-0" />
                  {text}
                </li>
              ))}
            </ul>
          </aside>

          {/* Formulaire */}
          <section className="lg:col-span-3 rounded-3xl bg-white border border-yemma-gold/20 shadow-card p-7 sm:p-10">
            {submitted ? (
              <div className="py-10 text-center" role="status">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-yemma-green/10 text-yemma-green">
                  <CheckCircle2 className="w-8 h-8" />
                </span>
                <h2 className="mt-6 font-serif text-3xl font-bold text-yemma-green">Message envoyé</h2>
                <p className="mt-3 text-sm text-yemma-dark/70 font-light max-w-sm mx-auto leading-relaxed">
                  Merci ! Notre équipe vous répond dans les plus brefs délais.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-8 text-sm font-semibold text-yemma-green underline underline-offset-4 hover:text-yemma-gold"
                >
                  Envoyer un autre message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate={false} className="space-y-5">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-yemma-green">Envoyer un message</h2>
                  <p className="mt-1 text-sm text-yemma-dark/60">
                    Les champs marqués d’un * sont obligatoires.
                  </p>
                </div>

                <div>
                  <label htmlFor="contact-name" className={labelClass}>
                    Nom complet *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={formData.name}
                    onChange={update('name')}
                    className={inputClass}
                    placeholder="Leila Ben Youssef"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="contact-phone" className={labelClass}>
                      Téléphone
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      autoComplete="tel"
                      value={formData.contact_phone}
                      onChange={update('contact_phone')}
                      className={inputClass}
                      placeholder="+216 …"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className={labelClass}>
                      E-mail
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      autoComplete="email"
                      value={formData.contact_email}
                      onChange={update('contact_email')}
                      className={inputClass}
                      placeholder="leila@exemple.com"
                    />
                  </div>
                </div>
                <p className="-mt-2 text-xs text-yemma-dark/55">
                  Indiquez au moins un téléphone ou un e-mail pour recevoir notre réponse.
                </p>

                <div>
                  <label htmlFor="contact-message" className={labelClass}>
                    Votre message *
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    required
                    value={formData.message}
                    onChange={update('message')}
                    className={`${inputClass} h-auto py-3 resize-y`}
                    placeholder="Votre question, le plat qui vous intéresse, la date ou le nombre de personnes…"
                  />
                </div>

                {errorMsg && (
                  <div className="text-sm text-red-800 bg-red-50 p-4 rounded-xl border border-red-200" role="alert">
                    {errorMsg}{' '}
                    <a
                      href={WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline underline-offset-2"
                    >
                      Ouvrir WhatsApp
                    </a>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="h-12 w-full sm:w-auto sm:px-10 rounded-full bg-yemma-gold hover:bg-yemma-gold-light text-yemma-dark font-bold text-sm shadow-lg shadow-yemma-gold/20 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {loading ? 'Envoi en cours…' : 'Envoyer le message'}
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
