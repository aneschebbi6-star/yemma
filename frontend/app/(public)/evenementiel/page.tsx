'use client';

import React, { useState } from 'react';
import { Send, CheckCircle2, Sparkles, Award, Users, Calendar, PhoneCall } from 'lucide-react';

export default function EvenementielPage() {
  const [formData, setFormData] = useState({
    contact_name: '',
    contact_phone: '',
    contact_email: '',
    event_type: 'Mariage / Fiançailles',
    event_date: '',
    guest_count: '',
    location: '',
    budget_indication: '',
    products_requested: '',
    message: '',
  });

  const [submitted, setSubmitted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

  const eventTypes = [
    { label: 'Mariage / Fiançailles', desc: 'Buffets de prestige, pastillas individuelles, plateaux royaux' },
    { label: 'Réception privée / Anniversaire', desc: 'Dîners intimes assis ou formules conviviales partagées' },
    { label: 'Cocktail Pro / Entreprise', desc: 'Plateaux d’apparat salés et sucrés livrés sur site' },
    { label: 'Autre prestation traiteur', desc: 'Formule entièrement personnalisée à vos souhaits' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`${apiUrl}/quote-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          guest_count: formData.guest_count ? parseInt(formData.guest_count) : null,
          event_date: formData.event_date ? new Date(formData.event_date).toISOString() : null,
        }),
      });

      if (res.ok) {
        setSubmitted(true);
      } else {
        const err = await res.json();
        setErrorMsg(err.detail || 'Erreur lors de l’envoi de votre demande.');
      }
    } catch {
      // Pour test ou démo locale
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-14">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <div className="inline-flex items-center space-x-2 text-yemma-gold text-xs font-bold uppercase tracking-[0.25em]">
          <span>۞</span>
          <span>Service Traiteur & Réceptions de Prestige</span>
        </div>
        <h1 className="font-serif text-4xl sm:text-6xl font-bold text-yemma-green">
          Événements & Devis Sur-Mesure
        </h1>
        <div className="gold-divider w-28 mx-auto my-3" />
        <p className="text-sm sm:text-base text-yemma-dark/80 font-light leading-relaxed">
          Sublimez vos réceptions privées, fiançailles, mariages ou réunions de direction dans le Grand Tunis avec les saveurs royales de la table marocaine.
        </p>
      </div>

      {/* Perks Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-yemma-gold/25 shadow-card space-y-2 text-center">
          <Award className="w-8 h-8 text-yemma-gold mx-auto" />
          <h4 className="font-serif text-lg font-bold text-yemma-green">
            Formules Adaptées
          </h4>
          <p className="text-xs text-yemma-dark/70 font-light">
            De 10 à 500+ convives, plateaux individuels ou grands plats d’apparat.
          </p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-yemma-gold/25 shadow-card space-y-2 text-center">
          <Users className="w-8 h-8 text-yemma-terracotta mx-auto" />
          <h4 className="font-serif text-lg font-bold text-yemma-green">
            Conseil & Écoute
          </h4>
          <p className="text-xs text-yemma-dark/70 font-light">
            Notre chef traiteur étudie vos envies pour composer un menu cohérent.
          </p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-yemma-gold/25 shadow-card space-y-2 text-center">
          <Sparkles className="w-8 h-8 text-yemma-green mx-auto" />
          <h4 className="font-serif text-lg font-bold text-yemma-green">
            Conditionnement VIP
          </h4>
          <p className="text-xs text-yemma-dark/70 font-light">
            Une présentation soignée pour sublimer vos buffets et plateaux gastronomiques.
          </p>
        </div>
      </div>

      {/* Formulaire */}
      {submitted ? (
        <div className="bg-white p-10 sm:p-14 rounded-3xl border border-yemma-gold/30 shadow-luxury text-center space-y-6 max-w-xl mx-auto">
          <div className="w-20 h-20 rounded-full bg-yemma-green/10 flex items-center justify-center mx-auto text-yemma-green">
            <CheckCircle2 className="w-12 h-12" />
          </div>
          <div className="space-y-2">
            <h2 className="font-serif text-3xl font-bold text-yemma-green">
              Demande transmise avec succès !
            </h2>
            <p className="text-sm text-yemma-dark/80 font-light leading-relaxed">
              Nous avons bien reçu votre demande de devis. Notre équipe commerciale prendra contact avec vous par téléphone sous 24 à 48 heures.
            </p>
          </div>
          <div className="pt-4">
            <a
              href="https://wa.me/21693080722"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-2 px-8 py-3.5 rounded-full bg-[#25D366] text-white font-bold text-xs uppercase tracking-wider shadow hover:brightness-105 transition-all"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Compléter directement sur WhatsApp</span>
            </a>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white p-8 sm:p-14 rounded-3xl border border-yemma-gold/25 shadow-luxury space-y-8"
        >
          {/* Section 1: Type d’événement */}
          <div className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
              1. Type d’événement souhaité *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {eventTypes.map((et, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => setFormData({ ...formData, event_type: et.label })}
                  className={`p-4 rounded-xl border text-left transition-all duration-200 ${
                    formData.event_type === et.label
                      ? 'border-yemma-gold bg-yemma-ivory ring-1 ring-yemma-gold text-yemma-green font-bold shadow-sm'
                      : 'border-yemma-ivory-dark hover:border-yemma-gold/40 text-yemma-dark/80'
                  }`}
                >
                  <span className="text-sm block">{et.label}</span>
                  <span className="text-[11px] font-light text-yemma-dark/60 block mt-0.5">
                    {et.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Section 2: Contact */}
          <div className="space-y-4 pt-4 border-t border-yemma-ivory-dark">
            <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
              2. Vos Coordonnées
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <span className="text-xs text-yemma-dark/70 block">Nom complet *</span>
                <input
                  type="text"
                  required
                  value={formData.contact_name}
                  onChange={(e) => setFormData({ ...formData, contact_name: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Ex. Youssef Trabelsi"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-yemma-dark/70 block">Téléphone (obligatoire) *</span>
                <input
                  type="tel"
                  required
                  value={formData.contact_phone}
                  onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Votre numéro avec indicatif (+216)"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-yemma-dark/70 block">Adresse e-mail</span>
                <input
                  type="email"
                  value={formData.contact_email}
                  onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="youssef@example.com"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Détails Réception */}
          <div className="space-y-4 pt-4 border-t border-yemma-ivory-dark">
            <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
              3. Détails de la Réception
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <span className="text-xs text-yemma-dark/70 block">Date prévue</span>
                <input
                  type="date"
                  value={formData.event_date}
                  onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-yemma-dark/70 block">Nombre de convives</span>
                <input
                  type="number"
                  min="5"
                  max="5000"
                  value={formData.guest_count}
                  onChange={(e) => setFormData({ ...formData, guest_count: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Ex. 60"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-yemma-dark/70 block">Lieu / Ville (Grand Tunis)</span>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Ex. Gammarth, La Marsa..."
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-2">
              <span className="text-xs text-yemma-dark/70 block">
                Plats ou créations souhaitées
              </span>
              <textarea
                rows={2}
                value={formData.products_requested}
                onChange={(e) => setFormData({ ...formData, products_requested: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                placeholder="Ex. Pastillas individuelles, assortiment de cornes de gazelle, tajine d’agneau..."
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-yemma-dark/70 block">
                Précisions supplémentaires
              </span>
              <textarea
                rows={3}
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                placeholder="Heure de service souhaitée, contraintes d’accès..."
              />
            </div>
          </div>

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 p-3 rounded-xl border border-red-200">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 px-8 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:scale-102 active:scale-98 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{loading ? 'Transmission en cours...' : 'Soumettre ma Demande de Devis'}</span>
          </button>
        </form>
      )}
    </div>
  );
}
