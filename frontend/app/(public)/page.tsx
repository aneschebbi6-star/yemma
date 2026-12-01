'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Product } from '@/types';
import { resolveProductImageUrl } from '@/lib/media';
import { API_URL } from '@/lib/api';
import {
  ArrowRight,
  Clock,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Award,
  PhoneCall,
  CheckCircle2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Flame,
} from 'lucide-react';

export default function HomePage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [signatures, setSignatures] = useState<Product[]>([]);
  const [signaturesLoading, setSignaturesLoading] = useState(true);
  const [signaturesError, setSignaturesError] = useState('');
  const apiUrl = API_URL;

  useEffect(() => {
    const controller = new AbortController();
    let timedOut = false;
    let disposed = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 65_000);

    const loadSignatures = async () => {
      try {
        const response = await fetch(`${apiUrl}/catalog/products?limit=3`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Impossible de charger les créations (HTTP ${response.status}).`);
        }
        const products = (await response.json()) as Product[];
        setSignatures(products.slice(0, 3));
      } catch (reason) {
        if (disposed) return;
        if (timedOut) {
          setSignaturesError(
            'Le serveur met trop de temps à répondre (plus de 65 secondes). Réessaie dans un instant.',
          );
        } else if (reason instanceof TypeError) {
          setSignaturesError(
            'Impossible de joindre l’API. Vérifie que le serveur Render est disponible et que son accès CORS est configuré.',
          );
        } else {
          setSignaturesError(
            reason instanceof Error ? reason.message : 'Impossible de charger les créations.',
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!disposed) setSignaturesLoading(false);
      }
    };
    void loadSignatures();
    return () => {
      disposed = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [apiUrl]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const steps = [
    {
      num: '01',
      title: 'Sélectionnez vos Spécialités',
      desc: 'Explorez notre carte raffinée : pastillas croustillantes, tajines mijotés, couscous impériaux et douceurs marocaines.',
      icon: '🧆',
    },
    {
      num: '02',
      title: 'Finalisez votre Commande',
      desc: 'Choisissez vos formats et vos dates. Notre équipe confirme immédiatement votre créneau de préparation.',
      icon: '🛒',
    },
    {
      num: '03',
      title: 'Savourez l\'Excellence YEMMA',
      desc: 'Retrouvez le goût des recettes marocaines authentiques, dressées avec soin pour vos réceptions et déjeuners.',
      icon: '✨',
    },
  ];

  const pillars = [
    {
      icon: <UtensilsCrossed className="w-6 h-6" />,
      title: 'Gestes & Recettes d\'Antan',
      desc: 'Les véritables secrets de la gastronomie chérifienne : cannelle noble de Ceylan, safran pur de Taliouine et amandes torréfiées au mortier.',
    },
    {
      icon: <Clock className="w-6 h-6" />,
      title: 'Fraîcheur & Zéro Industrie',
      desc: "Chaque commande est cuisinée sur-mesure le jour même. La patience et la cuisson lente sont l'âme d'un véritable tajine marocain.",
    },
    {
      icon: <Award className="w-6 h-6" />,
      title: 'Service Traiteur Prestige',
      desc: "Mariages, fiançailles, dîners d'affaires et réceptions privées dans le Grand Tunis. Une brigade dédiée pour honorer vos convives.",
    },
  ];

  return (
    <div className="animate-page-in bg-yemma-ivory">

      {/* ══════════════════════════════════════════════════════════════
          HERO SECTION — DISPOSITION MODERNE EN 2 COLONNES
      ══════════════════════════════════════════════════════════════ */}
      <section className="relative bg-gradient-to-br from-yemma-green-dark via-yemma-green to-yemma-green-dark text-yemma-ivory py-14 sm:py-20 lg:py-24 px-4 sm:px-6 lg:px-8 overflow-hidden border-b border-yemma-gold/20">
        {/* Subtle geometric oriental pattern */}
        <div className="absolute inset-0 bg-moroccan-pattern-dark opacity-15 pointer-events-none" />
        
        {/* Ambient atmospheric glow */}
        <div className="absolute -top-32 right-1/4 w-96 h-96 bg-yemma-gold/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 left-10 w-80 h-80 bg-yemma-terracotta/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">

            {/* ── COLONNE GAUCHE : Textes, Promesses & Boutons de conversion ── */}
            <div className="lg:col-span-7 space-y-6 text-left">
              
              {/* Badge d'excellence */}
              <div className="inline-flex items-center space-x-2.5 px-4 py-2 rounded-full border border-yemma-gold/45 bg-yemma-green-dark/70 backdrop-blur-md shadow-sm">
                <span className="text-yemma-gold text-xs font-serif">❖</span>
                <span className="text-yemma-gold text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em]">
                  Maison de Gastronomie Marocaine · Tunis
                </span>
              </div>

              {/* Titre Principal */}
              <h1 className="font-serif text-3xl sm:text-5xl lg:text-[3.5rem] font-bold text-yemma-ivory leading-[1.12] tracking-tight">
                L’Élégance de la{' '}
                <span className="text-gold-gradient font-normal italic">
                  Table Chérifienne
                </span>
                , au Cœur de vos Moments.
              </h1>

              {/* Paragraphe descriptif */}
              <p className="text-base sm:text-lg text-yemma-ivory/85 leading-relaxed font-light max-w-2xl">
                Pastillas royales dorées au feuilletage aérien, tajines mijotés aux épices rares et douceurs impériales. Préparés sur-mesure à la commande pour vos réceptions d'exception et vos déjeuners raffinés en Tunisie.
              </p>

              {/* ── Boutons de Conversion Principaux ── */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                {/* 1. Découvrir la Carte */}
                <Link
                  href="/menu"
                  className="px-8 py-4 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark hover:brightness-110 text-yemma-dark font-bold text-xs uppercase tracking-widest transition-all duration-300 shadow-luxury-gold hover:scale-[1.02] flex items-center justify-center space-x-2.5 group"
                >
                  <span>Découvrir la Carte</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>

                {/* 2. Demander un Devis */}
                <Link
                  href="/evenementiel"
                  className="px-8 py-4 rounded-full border-2 border-yemma-gold/50 bg-yemma-green-dark/40 hover:bg-yemma-gold/15 hover:border-yemma-gold text-yemma-ivory font-semibold text-xs uppercase tracking-widest transition-all duration-300 flex items-center justify-center space-x-2 backdrop-blur-sm"
                >
                  <Sparkles className="w-4 h-4 text-yemma-gold" />
                  <span>Demander un Devis</span>
                </Link>

                {/* 3. Découvrir la Vidéo */}
                <a
                  href="#video-presentation"
                  className="inline-flex items-center justify-center space-x-2 px-5 py-4 rounded-full text-xs font-semibold uppercase tracking-wider text-yemma-gold hover:text-yemma-ivory transition-colors"
                >
                  <Play className="w-4 h-4 text-yemma-gold fill-yemma-gold" />
                  <span>Voir la Vidéo</span>
                </a>
              </div>

              {/* Réassurance & Piliers de confiance */}
              <div className="pt-4 border-t border-yemma-gold/20 flex flex-wrap gap-y-2 gap-x-6 text-xs text-yemma-ivory/80">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-yemma-gold flex-shrink-0" />
                  <span>Cuisiné le jour même à la commande</span>
                </div>
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-yemma-gold flex-shrink-0" />
                  <span>Précommandes 24h à 48h</span>
                </div>
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-yemma-gold flex-shrink-0" />
                  <span>Livraison & Service Grand Tunis</span>
                </div>
              </div>

            </div>

            {/* ── COLONNE DROITE : Belle Photo de Cuisine Marocaine (docsvir) ── */}
            <div className="lg:col-span-5 relative mt-6 lg:mt-0">
              
              {/* Cadre décoratif or & ombre luxe */}
              <div className="relative mx-auto max-w-md lg:max-w-none">
                
                {/* Glow d'arrière plan */}
                <div className="absolute -inset-1 bg-gradient-to-r from-yemma-gold/40 via-yemma-terracotta/30 to-yemma-gold/40 rounded-[2.2rem] blur-lg opacity-70 group-hover:opacity-100 transition duration-700" />
                
                <div className="relative rounded-[2rem] overflow-hidden border-2 border-yemma-gold/50 shadow-2xl bg-yemma-green-dark">
                  <img
                    src="/images/hero-festin-marocain.png"
                    alt="Festin marocain authentique YEMMA — Tajine d'agneau aux pruneaux et couscous d'apparat"
                    className="w-full h-[360px] sm:h-[440px] lg:h-[480px] object-cover object-center transform hover:scale-105 transition-transform duration-700"
                    loading="eager"
                  />
                  
                  {/* Overlay dégradé subtil au bas de l'image */}
                  <div className="absolute inset-0 bg-gradient-to-t from-yemma-green-dark/85 via-transparent to-black/15 pointer-events-none" />

                  {/* Badge flottant en bas de photo */}
                  <div className="absolute bottom-4 left-4 right-4 p-3.5 sm:p-4 rounded-2xl bg-yemma-green-dark/90 backdrop-blur-md border border-yemma-gold/40 text-yemma-ivory flex items-center justify-between shadow-lg">
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-1.5 text-yemma-gold text-[10px] font-bold uppercase tracking-wider">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Spécialité Traiteur</span>
                      </div>
                      <p className="font-serif text-sm sm:text-base font-bold text-yemma-ivory">
                        Festin Royal aux Saveurs Dorées
                      </p>
                      <p className="text-[11px] text-yemma-ivory/70 hidden sm:block">
                        Tajines mijotés, pastillas & cornes de gazelle
                      </p>
                    </div>
                    <Link
                      href="/menu"
                      className="flex-shrink-0 px-3.5 py-2 rounded-full bg-yemma-gold hover:bg-yemma-gold-light text-yemma-dark font-bold text-[10px] uppercase tracking-wider transition-colors shadow"
                    >
                      Voir Carte
                    </Link>
                  </div>
                </div>

              </div>

            </div>

          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          VALEURS ET ENGAGEMENTS (3 PILIERS)
      ══════════════════════════════════════════════════════════════ */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {pillars.map((pillar, i) => (
            <div
              key={i}
              className="bg-white p-7 sm:p-8 rounded-3xl border border-yemma-gold/25 shadow-card hover:shadow-luxury hover:-translate-y-1 transition-all duration-300 space-y-4 group"
            >
              <div className="w-12 h-12 rounded-2xl bg-yemma-ivory border border-yemma-gold/30 text-yemma-green flex items-center justify-center group-hover:bg-yemma-green group-hover:text-yemma-gold transition-colors duration-300 shadow-sm">
                {pillar.icon}
              </div>
              <h3 className="font-serif text-xl font-bold text-yemma-green group-hover:text-yemma-terracotta transition-colors">
                {pillar.title}
              </h3>
              <p className="text-sm text-yemma-dark/75 leading-relaxed font-light">
                {pillar.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          SECTION VIDÉO IMMERSIVE PLEINE LARGEUR (DOCSVIR)
          La vidéo prend toute la section et les boutons sont insérés dessus
      ══════════════════════════════════════════════════════════════ */}
      <section
        id="video-presentation"
        className="scroll-mt-24 relative w-full min-h-[600px] sm:min-h-[660px] lg:min-h-[720px] flex items-center justify-center overflow-hidden border-y-2 border-yemma-gold/30 bg-black text-yemma-ivory"
      >
        {/* ── Vidéo d'arrière-plan couvrant 100% de la section ── */}
        <video
          ref={videoRef}
          autoPlay
          loop
          muted={isMuted}
          playsInline
          poster="/images/hero-festin-marocain.png"
          className="absolute inset-0 w-full h-full object-cover object-center z-0 transform scale-[1.02]"
        >
          <source src="/videos/moroccan-tagine-commercial.mp4" type="video/mp4" />
          Votre navigateur ne supporte pas la lecture de cette vidéo.
        </video>

        {/* ── Overlays dégradés pour sublimer le contraste et la lisibilité ── */}
        <div className="absolute inset-0 bg-gradient-to-b from-yemma-green-dark/90 via-yemma-green-dark/65 to-yemma-green-dark/95 z-10 pointer-events-none" />
        <div className="absolute inset-0 bg-black/30 z-10 pointer-events-none" />
        <div className="absolute inset-0 bg-moroccan-pattern-dark opacity-10 z-10 pointer-events-none" />

        {/* ── Contrôles vidéo discrets en haut à droite (Son & Pause) ── */}
        <div className="absolute top-5 right-5 sm:top-7 sm:right-8 z-30 flex items-center space-x-2.5">
          <button
            onClick={toggleMute}
            className="p-3 rounded-full bg-yemma-green-dark/80 hover:bg-yemma-green-dark text-yemma-gold border border-yemma-gold/50 backdrop-blur-md shadow-luxury-gold transition-all duration-200 hover:scale-105"
            title={isMuted ? "Activer le son" : "Couper le son"}
            aria-label={isMuted ? "Activer le son" : "Couper le son"}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={togglePlay}
            className="p-3 rounded-full bg-yemma-green-dark/80 hover:bg-yemma-green-dark text-yemma-gold border border-yemma-gold/50 backdrop-blur-md shadow-luxury-gold transition-all duration-200 hover:scale-105"
            title={isPlaying ? "Mettre en pause" : "Lire la vidéo"}
            aria-label={isPlaying ? "Mettre en pause" : "Lire la vidéo"}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-yemma-gold" />}
          </button>
        </div>

        {/* ── Badge flottant en direct en haut à gauche ── */}
        <div className="absolute top-5 left-5 sm:top-7 sm:left-8 z-30 hidden sm:inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-yemma-green-dark/80 backdrop-blur-md border border-yemma-gold/40 text-xs text-yemma-gold shadow-md">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-semibold tracking-wider uppercase text-[10px]">Cuisson en direct de nos fourneaux</span>
        </div>

        {/* ── Contenu & Boutons superposés directement SUR la vidéo ── */}
        <div className="relative z-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-7">
          
          {/* Badge Prestige */}
          <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-yemma-green-dark/85 backdrop-blur-md border border-yemma-gold/50 text-yemma-gold text-[11px] font-bold uppercase tracking-[0.2em] shadow-lg">
            <Flame className="w-3.5 h-3.5 text-yemma-terracotta" />
            <span>L'Art du Mijoté Chérifien</span>
          </div>

          {/* Titre percutant */}
          <h2 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-bold text-yemma-ivory leading-[1.15] drop-shadow-lg">
            Le Frémissement d’un Grand Tajine,{' '}
            <span className="block mt-2 font-normal italic text-gold-gradient">
              au Cœur de vos Fêtes.
            </span>
          </h2>

          {/* Séparateur or */}
          <div className="gold-divider w-32 mx-auto" />

          {/* Description immersive */}
          <p className="max-w-2xl mx-auto text-base sm:text-lg text-yemma-ivory/90 font-light leading-relaxed drop-shadow">
            Observez la délicatesse de nos mijotés préparés à feu très doux : citrons confits beldi, olives charnues, herbes fraîches et épices nobles de Taliouine dans la plus pure tradition marocaine.
          </p>

          {/* ── BOUTONS INSÉRÉS SUR LA VIDÉO ── */}
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-4 max-w-xl mx-auto">
            {/* 1. Découvrir la carte & commander */}
            <Link
              href="/menu"
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark hover:brightness-110 text-yemma-dark font-bold text-xs uppercase tracking-widest transition-all duration-300 shadow-luxury-gold hover:scale-105 flex items-center justify-center space-x-2.5 group"
            >
              <span>Découvrir la Carte & Commander</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>

            {/* 2. Demander un devis traiteur */}
            <Link
              href="/evenementiel"
              className="w-full sm:w-auto px-8 py-4 rounded-full border-2 border-yemma-gold/60 bg-yemma-green-dark/75 hover:bg-yemma-gold/20 hover:border-yemma-gold text-yemma-ivory font-semibold text-xs uppercase tracking-widest transition-all duration-300 flex items-center justify-center space-x-2 backdrop-blur-md shadow-lg"
            >
              <Sparkles className="w-4 h-4 text-yemma-gold" />
              <span>Demander un Devis Traiteur</span>
            </Link>
          </div>

          {/* 3. Reassurance WhatsApp & badges de confiance sur la vidéo */}
          <div className="pt-6 border-t border-yemma-gold/25 flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-xs text-yemma-ivory/85">
            <span className="flex items-center space-x-1.5 bg-black/40 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-yemma-gold/30">
              <span className="text-yemma-gold font-bold">✓</span>
              <span>Tajine mijoté 4 heures</span>
            </span>
            <span className="flex items-center space-x-1.5 bg-black/40 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-yemma-gold/30">
              <span className="text-yemma-gold font-bold">✓</span>
              <span>100% Frais & Cuisiné à la commande</span>
            </span>
            <a
              href="https://wa.me/21693080722"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center space-x-1.5 bg-yemma-green-dark/80 hover:bg-yemma-gold/20 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-yemma-gold/40 text-yemma-gold font-semibold transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>WhatsApp : +216 93 080 722</span>
            </a>
          </div>

        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          PLATS SIGNATURES INCONTOURNABLES
      ══════════════════════════════════════════════════════════════ */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-[11px] uppercase tracking-[0.25em] text-yemma-terracotta font-bold">
            Les Incontournables de la Maison
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-yemma-green">
            Nos Créations Signatures
          </h2>
          <div className="gold-divider w-32 mx-auto my-3" />
          <p className="text-sm text-yemma-dark/75 font-light leading-relaxed">
            Une sélection emblématique alliant croustillant doré, viandes confites et parfums d'Orient.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          {signaturesLoading ? (
            <p className="md:col-span-3 py-10 text-center text-sm text-yemma-dark/60" role="status">
              Chargement des créations…
            </p>
          ) : signaturesError ? (
            <p className="md:col-span-3 py-10 text-center text-sm text-red-700" role="alert">
              {signaturesError}
            </p>
          ) : signatures.length === 0 ? (
            <p className="md:col-span-3 py-10 text-center text-sm text-yemma-dark/60" role="status">
              Nos nouvelles créations seront bientôt disponibles.
            </p>
          ) : (
            signatures.slice(0, 3).map((product) => {
              const defaultVariant =
                product.variants.find((variant) => variant.is_default) || product.variants[0];
              const mainImage =
                product.images.find((image) => image.is_main && image.image_url)?.image_url ||
                product.images.find((image) => image.image_url)?.image_url;
              const imageUrl = resolveProductImageUrl(mainImage);
              const price = defaultVariant?.discounted_price ?? defaultVariant?.price;
              const tag = product.taste || product.category || 'Création maison';

              return (
                <div
                  key={product.id}
                  className="bg-white rounded-3xl border border-yemma-gold/20 overflow-hidden shadow-card hover:shadow-luxury hover:-translate-y-1.5 transition-all duration-300 flex flex-col group"
                >
                  <div className="h-60 relative overflow-hidden bg-yemma-green-dark">
                    <img
                      src={imageUrl}
                      alt={product.images.find((image) => image.is_main)?.alt_text || product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                    <span className="absolute top-3 left-3 bg-yemma-green-dark/95 backdrop-blur-md text-yemma-gold border border-yemma-gold/40 text-[10px] font-semibold tracking-wider uppercase px-3 py-1 rounded-full shadow-sm">
                      {tag}
                    </span>
                    <div className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-black/30 to-transparent" />
                  </div>

                  <div className="p-6 flex-grow flex flex-col justify-between space-y-5 bg-white">
                    <div className="space-y-2">
                      <h3 className="font-serif text-xl font-bold text-yemma-green group-hover:text-yemma-terracotta transition-colors leading-snug">
                        {product.name}
                      </h3>
                      <p className="text-[11px] text-yemma-gold font-semibold uppercase tracking-wider">
                        {defaultVariant?.name || 'Voir les formats'}
                      </p>
                      <p className="text-sm text-yemma-dark/70 font-light leading-relaxed line-clamp-3 pt-1">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-yemma-ivory-dark flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-yemma-dark/50 block font-medium">
                          À partir de
                        </span>
                        <span className="text-xl font-bold text-yemma-terracotta font-serif">
                          {price != null ? Number(price).toFixed(3) : '—'}{' '}
                          <span className="text-xs font-semibold">TND</span>
                        </span>
                      </div>
                      <Link
                        href={`/produits/${product.slug}`}
                        className="px-5 py-2.5 rounded-full bg-yemma-green hover:bg-yemma-green-light text-yemma-gold text-[11px] font-bold uppercase tracking-wider transition-colors flex items-center space-x-1.5 shadow-sm"
                      >
                        <span>Commander</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Découvrir toute la carte */}
        <div className="text-center pt-4">
          <Link
            href="/menu"
            className="inline-flex items-center space-x-2 text-yemma-green hover:text-yemma-terracotta font-serif text-lg font-bold border-b-2 border-yemma-gold pb-0.5 transition-colors group"
          >
            <span>Consulter l'ensemble de notre carte gastronomique</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          PROCESSUS DE COMMANDE FLUIDE
      ══════════════════════════════════════════════════════════════ */}
      <section className="bg-yemma-ivory-dark/60 py-16 sm:py-20 border-y border-yemma-gold/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-xl mx-auto space-y-3">
            <span className="text-[11px] uppercase tracking-[0.25em] text-yemma-terracotta font-bold">
              Simplicité & Rigueur
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-yemma-green">
              Comment Commander chez YEMMA
            </h2>
            <div className="gold-divider w-24 mx-auto my-3" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {steps.map((step, idx) => (
              <div
                key={idx}
                className="bg-white p-8 rounded-3xl border border-yemma-gold/25 shadow-card hover:border-yemma-gold/50 hover:-translate-y-1 transition-all duration-300 space-y-4 relative group"
              >
                <div className="flex items-start justify-between">
                  <span className="font-serif text-5xl font-bold text-yemma-gold/35 leading-none">
                    {step.num}
                  </span>
                  <span className="text-3xl">{step.icon}</span>
                </div>
                <h3 className="font-serif text-xl font-bold text-yemma-green group-hover:text-yemma-terracotta transition-colors">
                  {step.title}
                </h3>
                <p className="text-sm text-yemma-dark/70 leading-relaxed font-light">
                  {step.desc}
                </p>
                {/* Arrow connector on desktop */}
                {idx < steps.length - 1 && (
                  <div className="hidden md:block absolute -right-3.5 top-1/2 -translate-y-1/2 z-10">
                    <div className="w-7 h-7 rounded-full bg-yemma-ivory border border-yemma-gold/40 flex items-center justify-center shadow-sm">
                      <ArrowRight className="w-3.5 h-3.5 text-yemma-gold" />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="text-center pt-2">
            <Link
              href="/menu"
              className="inline-flex items-center space-x-2.5 px-8 py-4 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:brightness-110 hover:scale-105 transition-all duration-300"
            >
              <span>Découvrir la carte & commander</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          BANNIÈRE TRAITEUR & ÉVÉNEMENTS DE PRESTIGE
      ══════════════════════════════════════════════════════════════ */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-yemma-green-dark via-yemma-green to-yemma-green-dark p-8 sm:p-14 border border-yemma-gold/40 shadow-luxury-hover text-yemma-ivory">
          <div className="absolute inset-0 bg-moroccan-pattern-dark opacity-15 pointer-events-none" />
          <div className="absolute -right-20 -top-20 w-80 h-80 bg-yemma-gold/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative max-w-3xl space-y-6">
            <div className="inline-flex items-center space-x-2 text-yemma-gold text-[11px] font-bold uppercase tracking-widest">
              <Sparkles className="w-4 h-4" />
              <span>Célébrations & Réceptions Privées</span>
            </div>

            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-yemma-ivory leading-tight">
              Organisez une Réception d'Exception{' '}
              <span className="italic font-normal text-gold-gradient">en Tunisie</span>
            </h2>

            <p className="text-sm sm:text-base text-yemma-ivory/80 font-light leading-relaxed max-w-2xl">
              Pour vos fiançailles, mariages, cocktails d'entreprise ou dîners privés sur Tunis et banlieues nord, notre service traiteur conçoit des formules sur-mesure d'une élégance rare.
            </p>

            <div className="flex flex-wrap gap-2.5 text-xs text-yemma-ivory/85">
              {['Mariages & Fiançailles', "Cocktails d'entreprise", 'Dîners Privés', 'Buffets Gastronomiques'].map((item) => (
                <span key={item} className="flex items-center space-x-1.5 bg-white/10 border border-yemma-gold/30 rounded-full px-3.5 py-1.5">
                  <span className="text-yemma-gold font-bold">✓</span>
                  <span>{item}</span>
                </span>
              ))}
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-4">
              <Link
                href="/evenementiel"
                className="px-8 py-4 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-wider shadow-luxury-gold hover:scale-105 transition-all text-center"
              >
                Demander un Devis Traiteur
              </Link>
              <a
                href="https://wa.me/21693080722"
                target="_blank"
                rel="noopener noreferrer"
                className="px-8 py-4 rounded-full border border-yemma-gold/45 text-yemma-ivory font-semibold text-xs uppercase tracking-wider hover:bg-white/10 transition-colors flex items-center justify-center space-x-2"
              >
                <PhoneCall className="w-4 h-4 text-yemma-gold" />
                <span>Échanger sur WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          GARANTIES & CONFIANCE
      ══════════════════════════════════════════════════════════════ */}
      <section className="border-t border-yemma-gold/20 bg-yemma-ivory py-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center">
            {[
              { icon: <ShieldCheck className="w-6 h-6" />, label: 'Fraîcheur Garantie', sub: 'Cuisiné le jour même à la commande' },
              { icon: <Award className="w-6 h-6" />, label: '100% Authentique', sub: 'Recettes et épices traditionnelles chérifiennes' },
              { icon: <Clock className="w-6 h-6" />, label: 'Précommande 24–48h', sub: 'Livraison soignée sur Grand Tunis & banlieues' },
            ].map((g, i) => (
              <div key={i} className="flex flex-col items-center gap-2.5 p-6 rounded-2xl border border-yemma-gold/25 bg-white/70 hover:border-yemma-gold/50 transition-all duration-200 shadow-sm">
                <div className="w-12 h-12 rounded-full bg-yemma-ivory border border-yemma-gold/30 flex items-center justify-center text-yemma-green shadow-sm">
                  {g.icon}
                </div>
                <span className="font-serif text-base font-bold text-yemma-green">{g.label}</span>
                <span className="text-xs text-yemma-dark/65 font-light">{g.sub}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

    </div>
  );
}
