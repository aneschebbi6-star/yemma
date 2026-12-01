import React from 'react';
import Link from 'next/link';
import { Sparkles, Utensils, Heart, Award, ArrowRight } from 'lucide-react';

export default function NotreHistoirePage() {
  return (
    <div className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-16">
      {/* Title Header */}
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <div className="inline-flex items-center space-x-2 text-yemma-gold text-xs font-bold uppercase tracking-[0.25em]">
          <span>۞</span>
          <span>Héritage & Savoir-Faire d’Exception</span>
        </div>
        <h1 className="font-serif text-4xl sm:text-6xl font-bold text-yemma-green">
          L’Âme de Maison YEMMA
        </h1>
        <div className="gold-divider w-28 mx-auto my-3" />
        <p className="text-sm sm:text-base text-yemma-dark/80 font-light leading-relaxed">
          La mémoire vivante de la gastronomie marocaine traditionnelle, partagée avec passion sur les plus belles tables de Tunisie.
        </p>
      </div>

      {/* Main Narrative Card with Brand Emblem */}
      <div className="bg-white p-8 sm:p-14 rounded-3xl border border-yemma-gold/25 shadow-luxury space-y-10 text-yemma-dark/80 leading-relaxed font-light text-base sm:text-lg">
        {/* Official Brand Emblem Display */}
        <div className="text-center pb-4">
          <div className="inline-block bg-[#FAF7EF] p-6 rounded-3xl border border-yemma-gold/30 shadow-card">
            <img
              src="/images/logo/logo-main.png"
              alt="YEMMA Logo Officiel"
              className="max-w-[280px] sm:max-w-[340px] h-auto mx-auto"
            />
          </div>
          <p className="text-xs text-yemma-dark/50 uppercase tracking-widest mt-3">
            L'Emblème Royal YEMMA — Arc Polylobé & Rosette Zellige
          </p>
        </div>

        <p className="first-letter:text-6xl first-letter:font-serif first-letter:font-bold first-letter:text-yemma-green first-letter:mr-3.5 first-letter:float-left first-letter:leading-none">
          <strong>YEMMA</strong> est née d’une promesse sacrée : celle de préserver l’incomparable générosité et la finesse séculaire de la cuisine marocaine, sans jamais déroger à l’authenticité des recettes transmises de mère en fille à Fès, Marrakech et Meknès.
        </p>

        {/* Elegant Quote Box */}
        <div className="relative p-8 rounded-2xl bg-gradient-to-r from-yemma-green-dark via-yemma-green to-yemma-green-dark text-yemma-ivory border border-yemma-gold/40 shadow-inner overflow-hidden">
          <div className="absolute inset-0 bg-moroccan-pattern-dark opacity-15 pointer-events-none" />
          <span className="font-serif text-5xl text-yemma-gold/30 block -mb-4">“</span>
          <p className="relative font-serif italic text-xl sm:text-2xl text-yemma-gold-soft leading-relaxed">
            Chez YEMMA, nous ne cuisinons pas simplement des mets. Nous ranimons les émotions de l’enfance, le parfum de la fleur d’oranger au petit matin et le frémissement des épices nobles qui embaument toute la demeure.
          </p>
          <span className="relative block text-xs tracking-widest uppercase text-yemma-gold font-bold mt-4">
            — L’Équipe de la Maison YEMMA
          </span>
        </div>

        {/* Brand Sheet Presentation Section */}
        <div className="pt-6 border-t border-yemma-ivory-dark space-y-6">
          <h3 className="font-serif text-2xl font-bold text-yemma-green text-center">
            Les Déclinaisons de Notre Identité
          </h3>
          <div className="rounded-2xl overflow-hidden border border-yemma-gold/30 shadow-card bg-[#FAF7EF] p-4 sm:p-6">
            <img
              src="/images/logo/logo-brand-sheet.jpg"
              alt="Charte graphique officielle YEMMA"
              className="w-full h-auto rounded-xl object-contain"
            />
          </div>
          <p className="text-xs text-center text-yemma-dark/60 font-light max-w-xl mx-auto">
            Une identité visuelle harmonieuse associant le vert profond impérial, la terracotta des terres de Marrakech et l’or chaleureux du soleil chérifien.
          </p>
        </div>

        {/* Three Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-yemma-ivory-dark">
          <div className="space-y-3">
            <h3 className="font-serif text-2xl font-bold text-yemma-green flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-yemma-gold" />
              <span>Des Ingrédients Rares & Nobles</span>
            </h3>
            <p className="text-sm text-yemma-dark/75 leading-relaxed font-light">
              Du safran pur sélectionné avec soin, de la cannelle de Ceylan aux arômes suaves, des amandes douces mondées et torréfiées sur place, et des viandes fraîches locales choisies chez les meilleurs éleveurs.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-serif text-2xl font-bold text-yemma-green flex items-center space-x-2">
              <Utensils className="w-5 h-5 text-yemma-gold" />
              <span>Le Respect Absolu du Temps</span>
            </h3>
            <p className="text-sm text-yemma-dark/75 leading-relaxed font-light">
              La gastronomie marocaine ne souffre aucun compromis ni hâte. Nos viandes confisent des heures entières à feu très doux, laissant les oignons caraméliser jusqu’à obtenir des sucs concentrés inimitables.
            </p>
          </div>
        </div>
      </div>

      {/* Call to action */}
      <div className="text-center space-y-4">
        <h3 className="font-serif text-2xl font-bold text-yemma-green">
          Prêt à goûter la différence YEMMA ?
        </h3>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href="/menu"
            className="px-8 py-3.5 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-wider shadow-luxury-gold hover:scale-105 transition-all flex items-center space-x-2"
          >
            <span>Explorer notre carte</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/evenementiel"
            className="px-8 py-3.5 rounded-full border border-yemma-gold/40 text-yemma-green font-semibold text-xs uppercase tracking-wider hover:bg-yemma-ivory transition-colors"
          >
            Prestations pour événements
          </Link>
        </div>
      </div>
    </div>
  );
}
