'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShoppingBag, Menu as MenuIcon, X, PhoneCall, Sparkles, ArrowRight } from 'lucide-react';
import { getCart } from '@/lib/cart';
import YemmaLogo from '@/components/YemmaLogo';

export default function Navbar() {
  const pathname = usePathname();
  const [cartCount, setCartCount] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [scrolled, setScrolled] = useState<boolean>(false);

  useEffect(() => {
    const updateCount = () => {
      const items = getCart();
      const count = items.reduce((sum, item) => sum + item.quantity, 0);
      setCartCount(count);
    };

    updateCount();
    window.addEventListener('cart_updated', updateCount);

    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);

    return () => {
      window.removeEventListener('cart_updated', updateCount);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Close mobile menu on pathname change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const navLinks = [
    { href: '/', label: 'Accueil' },
    { href: '/menu', label: 'La Carte' },
    { href: '/notre-histoire', label: 'Notre Histoire' },
    { href: '/evenementiel', label: 'Événementiel & Devis' },
    { href: '/contact', label: 'Contact' },
  ];

  return (
    <>
      {/* ── Top Luxury Announcement Bar ── */}
      <div className="bg-yemma-green-dark text-yemma-gold border-b border-yemma-gold/20 text-[11px] sm:text-xs py-2 px-4 select-none">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-2 mx-auto sm:mx-0">
            <span className="text-yemma-gold font-serif">❖</span>
            <span className="font-medium tracking-wide text-yemma-ivory/90">
              YEMMA — Haute Gastronomie & Traiteur Marocain Authentique · Tunis
            </span>
          </div>
          <div className="hidden sm:flex items-center space-x-5 text-yemma-ivory/80 text-[11px]">
            <a
              href="https://wa.me/21693080722"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-yemma-gold transition-colors flex items-center space-x-1.5 font-medium"
              title="Contacter sur WhatsApp"
            >
              <PhoneCall className="w-3.5 h-3.5 text-yemma-gold" />
              <span>WhatsApp : +216 93 080 722</span>
            </a>
            <span className="text-yemma-gold/40">•</span>
            <span className="text-yemma-gold font-semibold tracking-wide">Précommandes 24h à 48h</span>
          </div>
        </div>
      </div>

      {/* ── Main Sticky Navbar ── */}
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'bg-yemma-green/95 text-yemma-ivory backdrop-blur-md shadow-luxury border-b border-yemma-gold/30 py-2.5'
            : 'bg-yemma-green text-yemma-ivory border-b border-yemma-gold/20 py-3.5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">

            {/* ── Brand Logo (Pristine Vector SVG without rounded badge borders) ── */}
            <Link
              href="/"
              className="flex-shrink-0 flex items-center"
              aria-label="YEMMA — Accueil"
            >
              <YemmaLogo
                className={`block w-auto transition-all duration-200 ${
                  scrolled ? 'h-10 sm:h-12 lg:h-14' : 'h-12 sm:h-14 lg:h-16'
                }`}
                variant="light"
              />
            </Link>

            {/* ── Desktop Navigation Links ── */}
            <nav className="hidden lg:flex items-center space-x-8 text-[12px] font-semibold tracking-wider uppercase">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`relative py-1 transition-all duration-200 group ${
                      isActive
                        ? 'text-yemma-gold font-bold'
                        : 'text-yemma-ivory/85 hover:text-yemma-gold'
                    }`}
                  >
                    <span>{link.label}</span>
                    <span
                      className={`
                        absolute -bottom-1 left-0 h-[2px] rounded-full
                        transition-all duration-300
                        ${isActive
                          ? 'w-full bg-yemma-gold'
                          : 'w-0 bg-yemma-gold/70 group-hover:w-full'
                        }
                      `}
                    />
                  </Link>
                );
              })}
            </nav>

            {/* ── Desktop CTAs + Cart + Mobile Hamburger ── */}
            <div className="flex items-center space-x-3">
              {/* Desktop Direct "Demander un devis" CTA */}
              <Link
                href="/evenementiel"
                className="hidden xl:inline-flex items-center space-x-1.5 px-4 py-2 rounded-full border border-yemma-gold/50 bg-yemma-gold/15 hover:bg-yemma-gold hover:text-yemma-dark text-yemma-gold text-[11px] font-bold uppercase tracking-wider transition-all duration-200"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Demander un Devis</span>
              </Link>

              {/* Shopping Bag Button */}
              <Link
                href="/panier"
                className="relative flex items-center space-x-2 px-3.5 sm:px-4 py-2 rounded-full border border-yemma-gold/35 bg-white/5 hover:bg-yemma-gold/20 hover:border-yemma-gold/70 text-yemma-ivory transition-all duration-200 group"
                aria-label="Voir le panier de commande"
              >
                <ShoppingBag className="w-4 h-4 text-yemma-gold group-hover:scale-110 transition-transform" />
                <span className="text-[11px] font-semibold tracking-wide hidden sm:inline">
                  Panier
                </span>
                {cartCount > 0 ? (
                  <span className="bg-yemma-terracotta text-white text-[10px] font-bold rounded-full h-5 min-w-[20px] px-1.5 flex items-center justify-center animate-pulse shadow-sm">
                    {cartCount}
                  </span>
                ) : (
                  <span className="text-yemma-ivory/50 text-[11px] hidden sm:inline">(0)</span>
                )}
              </Link>

              {/* Mobile Menu Hamburger Toggle */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden p-2 rounded-full border border-yemma-gold/40 bg-white/5 hover:bg-white/10 text-yemma-ivory focus:outline-none transition-colors"
                aria-label={mobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu de navigation"}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5 text-yemma-gold" />
                ) : (
                  <MenuIcon className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── Mobile Navigation Drawer ── */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-yemma-green-dark border-t border-yemma-gold/25 px-5 pt-4 pb-7 space-y-4 shadow-2xl animate-page-in">
            {/* Logo inside mobile menu */}
            <div className="flex justify-center pb-2">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center hover:opacity-90 transition-opacity"
                aria-label="YEMMA Traiteur"
              >
                <YemmaLogo className="h-14 w-auto" variant="light" />
              </Link>
            </div>

            {/* Nav links */}
            <div className="flex flex-col space-y-1">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`py-3 px-4 rounded-xl text-sm font-medium tracking-wide transition-all ${
                      isActive
                        ? 'bg-yemma-gold/15 text-yemma-gold font-bold border-l-4 border-yemma-gold'
                        : 'text-yemma-ivory/90 hover:text-yemma-gold hover:bg-white/5'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>

            {/* Mobile Actions: Découvrir la carte & Demander un devis */}
            <div className="pt-3 border-t border-yemma-gold/20 flex flex-col gap-2.5">
              <Link
                href="/menu"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full py-3 text-center rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-wider shadow-luxury-gold flex items-center justify-center space-x-2"
              >
                <span>Découvrir la Carte</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/evenementiel"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full py-3 text-center rounded-full border border-yemma-gold/50 bg-white/5 hover:bg-white/10 text-yemma-ivory font-semibold text-xs uppercase tracking-wider transition-colors"
              >
                Demander un Devis Traiteur
              </Link>
            </div>

            {/* WhatsApp Contact */}
            <div className="pt-2 text-center">
              <a
                href="https://wa.me/21693080722"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-2 text-xs font-semibold text-yemma-gold hover:text-yemma-gold-light transition-colors py-1"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Assistance WhatsApp : +216 93 080 722</span>
              </a>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
