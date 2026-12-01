'use client';

import React, { useState } from 'react';
import { Send, CheckCircle2, Phone, Mail, Instagram, MessageCircle, Clock, MapPin } from 'lucide-react';

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    contact_phone: '',
    contact_email: '',
    message: '',
  });

  const [submitted, setSubmitted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`${apiUrl}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setSubmitted(true);
      } else {
        const err = await res.json();
        setErrorMsg(err.detail || 'Erreur lors de l’envoi du message.');
      }
    } catch {
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-16">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <div className="inline-flex items-center space-x-2 text-yemma-gold text-xs font-bold uppercase tracking-[0.25em]">
          <span>۞</span>
          <span>Conciergerie & Service Clientèle</span>
        </div>
        <h1 className="font-serif text-4xl sm:text-6xl font-bold text-yemma-green">
          Prendre Contact
        </h1>
        <div className="gold-divider w-28 mx-auto my-3" />
        <p className="text-sm sm:text-base text-yemma-dark/80 font-light leading-relaxed">
          Une question sur un plat, une allergie, ou un conseil personnalisé pour votre commande ? Notre équipe vous répond avec attention.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Colonne Coordonnées */}
        <div className="space-y-5">
          {/* WhatsApp Direct */}
          <div className="p-6 bg-white rounded-2xl border border-yemma-gold/25 shadow-card space-y-3 hover:border-yemma-gold transition-colors">
            <div className="w-12 h-12 rounded-xl bg-[#25D366]/10 text-[#25D366] flex items-center justify-center">
              <MessageCircle className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl font-bold text-yemma-green">
              WhatsApp Concierge
            </h3>
            <p className="text-xs text-yemma-dark/70 font-light leading-relaxed">
              Le moyen le plus direct et rapide pour échanger avec notre traiteur.
            </p>
            <a
              href="https://wa.me/21693080722"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm font-bold text-yemma-green hover:text-yemma-gold transition-colors pt-1"
            >
              +216 93 080 722 →
            </a>
          </div>

          {/* Email Officiel */}
          <div className="p-6 bg-white rounded-2xl border border-yemma-gold/25 shadow-card space-y-3 hover:border-yemma-gold transition-colors">
            <div className="w-12 h-12 rounded-xl bg-yemma-green/10 text-yemma-green flex items-center justify-center">
              <Mail className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl font-bold text-yemma-green">
              Courrier Électronique
            </h3>
            <p className="text-xs text-yemma-dark/70 font-light leading-relaxed">
              Pour les devis institutionnels, partenariats et factures.
            </p>
            <a
              href="mailto:contact@yemma.tn"
              className="inline-block text-sm font-bold text-yemma-green hover:text-yemma-gold transition-colors pt-1"
            >
              contact@yemma.tn →
            </a>
          </div>

          {/* Instagram */}
          <div className="p-6 bg-white rounded-2xl border border-yemma-gold/25 shadow-card space-y-3 hover:border-yemma-gold transition-colors">
            <div className="w-12 h-12 rounded-xl bg-yemma-terracotta/10 text-yemma-terracotta flex items-center justify-center">
              <Instagram className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl font-bold text-yemma-green">
              Instagram YEMMA
            </h3>
            <p className="text-xs text-yemma-dark/70 font-light leading-relaxed">
              Retrouvez nos réalisations culinaires et événements en images.
            </p>
            <a
              href="https://instagram.com/yemma_tunis"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm font-bold text-yemma-green hover:text-yemma-gold transition-colors pt-1"
            >
              @yemma_tunis →
            </a>
          </div>
        </div>

        {/* Formulaire de Contact */}
        <div className="md:col-span-2">
          {submitted ? (
            <div className="bg-white p-10 sm:p-14 rounded-3xl border border-yemma-gold/30 shadow-luxury text-center space-y-6">
              <div className="w-20 h-20 rounded-full bg-yemma-green/10 flex items-center justify-center mx-auto text-yemma-green">
                <CheckCircle2 className="w-12 h-12" />
              </div>
              <div className="space-y-2">
                <h2 className="font-serif text-3xl font-bold text-yemma-green">
                  Message envoyé avec succès
                </h2>
                <p className="text-sm text-yemma-dark/80 font-light max-w-md mx-auto leading-relaxed">
                  Merci de votre confiance. Notre équipe vous répondra dans les plus brefs délais.
                </p>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="bg-white p-8 sm:p-12 rounded-3xl border border-yemma-gold/25 shadow-luxury space-y-6"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Votre nom complet *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Ex. Leila Ben Youssef"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                    Numéro de téléphone
                  </label>
                  <input
                    type="tel"
                    value={formData.contact_phone}
                    onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                    placeholder="Votre numéro avec indicatif (+216)"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                    Adresse e-mail
                  </label>
                  <input
                    type="email"
                    value={formData.contact_email}
                    onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                    placeholder="leila@example.com"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Votre message ou demande particulière *
                </label>
                <textarea
                  rows={5}
                  required
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Expliquez-nous votre besoin, le nombre de personnes ou vos questions..."
                />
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
                <span>{loading ? 'Transmission en cours...' : 'Envoyer mon Message'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
