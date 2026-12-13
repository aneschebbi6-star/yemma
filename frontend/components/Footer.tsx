import React from 'react';
import Link from 'next/link';
import { Phone, Mail, Instagram, ShieldCheck, ArrowRight } from 'lucide-react';
import YemmaLogo from '@/components/YemmaLogo';

export default function Footer() {
  return (
    <footer className="bg-yemma-green-dark text-yemma-ivory border-t border-yemma-gold/30 mt-auto relative overflow-hidden">
      {/* Subtle Moroccan motif backdrop */}
      <div className="absolute inset-0 bg-moroccan-pattern-dark opacity-15 pointer-events-none" />

      {/* Top Banner inside Footer */}
      <div className="relative border-b border-yemma-gold/20 bg-yemma-green/50 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center md:text-left">
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-yemma-gold">
              Une réception, un événement privé ou une fête de famille ?
            </h3>
            <p className="text-xs sm:text-sm text-yemma-ivory/80 font-light">
              Notre maître traiteur vous conseille et personnalise vos buffets et plateaux gastronomiques.
            </p>
          </div>
          <Link
            href="/evenementiel"
            className="px-7 py-3.5 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-wider shadow-luxury-gold hover:scale-105 transition-all duration-300 flex items-center space-x-2 whitespace-nowrap"
          >
            <span>Obtenir un devis gratuit</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {/* Brand Identity with Official Logo */}
          <div className="space-y-4">
            <Link href="/" className="inline-block hover:opacity-95 transition-opacity" aria-label="YEMMA — Accueil">
              <YemmaLogo className="block h-[4.2rem] w-auto sm:h-[4.9rem]" variant="light" />
            </Link>
            <p className="text-xs tracking-widest uppercase text-yemma-gold-soft font-semibold">
              Cuisine Marocaine Authentique
            </p>
            <p className="text-xs sm:text-sm text-yemma-ivory/80 leading-relaxed font-light">
              L’excellence de l’art culinaire chérifien en Tunisie. Ingrédients nobles, cuissons lentes au feu doux et gestes traditionnels d’antan.
            </p>
            <div className="flex items-center space-x-2 text-xs text-yemma-gold pt-2">
              <ShieldCheck className="w-4 h-4 text-yemma-gold-light" />
              <span>Fraîcheur & Hygiène rigoureusement contrôlées</span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="space-y-4">
            <h4 className="font-serif text-lg font-bold text-yemma-gold flex items-center space-x-2">
              <span>La Maison</span>
            </h4>
            <div className="w-8 h-0.5 bg-yemma-gold/40 mb-2"></div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-yemma-ivory/80">
              <li>
                <Link href="/menu" className="hover:text-yemma-gold transition-colors flex items-center space-x-1.5">
                  <span className="text-yemma-gold/60">›</span>
                  <span>La Carte des Spécialités</span>
                </Link>
              </li>
              <li>
                <Link href="/notre-histoire" className="hover:text-yemma-gold transition-colors flex items-center space-x-1.5">
                  <span className="text-yemma-gold/60">›</span>
                  <span>Notre Histoire & Savoir-Faire</span>
                </Link>
              </li>
              <li>
                <Link href="/evenementiel" className="hover:text-yemma-gold transition-colors flex items-center space-x-1.5">
                  <span className="text-yemma-gold/60">›</span>
                  <span>Traiteur Événementiel & Mariages</span>
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-yemma-gold transition-colors flex items-center space-x-1.5">
                  <span className="text-yemma-gold/60">›</span>
                  <span>Nous Contacter</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Direct Concierge Contact */}
          <div className="space-y-4">
            <h4 className="font-serif text-lg font-bold text-yemma-gold">
              Service Client & Conciergerie
            </h4>
            <div className="w-8 h-0.5 bg-yemma-gold/40 mb-2"></div>
            <ul className="space-y-3 text-xs sm:text-sm text-yemma-ivory/80">
              <li>
                <span className="block text-[10px] uppercase tracking-wider text-yemma-gold font-bold">
                  Commandes directes WhatsApp :
                </span>
                <a
                  href="https://wa.me/21693080722"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 text-sm font-bold text-yemma-ivory hover:text-yemma-gold transition-colors mt-0.5"
                >
                  <Phone className="w-3.5 h-3.5 text-yemma-gold" />
                  <span>+216 93 080 722</span>
                </a>
              </li>
              <li>
                <span className="block text-[10px] uppercase tracking-wider text-yemma-gold font-bold">
                  Courrier Électronique :
                </span>
                <a
                  href="mailto:yemmamaison1@gmail.com"
                  className="inline-flex items-center space-x-1.5 hover:text-yemma-gold transition-colors mt-0.5"
                >
                  <Mail className="w-3.5 h-3.5 text-yemma-gold" />
                  <span>yemmamaison1@gmail.com</span>
                </a>
              </li>
              <li>
                <span className="block text-[10px] uppercase tracking-wider text-yemma-gold font-bold">
                  Galerie & Coulisses Instagram :
                </span>
                <a
                  href="https://www.instagram.com/yemma.maison?utm_source=ig_web_button_share_sheet&cnvx=ZDNlZDc0MzIxNw=="
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 hover:text-yemma-gold transition-colors mt-0.5"
                >
                  <Instagram className="w-3.5 h-3.5 text-yemma-gold" />
                  <span>@yemma.maison</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer Bottom Line */}
        <div className="mt-12 pt-7 border-t border-yemma-gold/20 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-yemma-ivory/55">
          <p>© {new Date().getFullYear()} Maison YEMMA — Tous droits réservés.</p>
          <div className="flex items-center space-x-6 text-[11px]">
            <Link href="/admin/connexion" className="text-yemma-gold/80 hover:text-yemma-gold transition-colors">
              Espace Administrateur
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
