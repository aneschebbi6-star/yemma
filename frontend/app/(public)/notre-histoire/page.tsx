import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  Flame,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'Notre histoire & Savoir-faire | Maison Yemma',
  description:
    'Découvrez l’histoire de Maison Yemma à Tunis : une cuisine marocaine authentique faite maison, des ingrédients nobles, une cuisson lente et un service traiteur pour vos réceptions.',
};

const HIGHLIGHTS = [
  { value: '100 %', label: 'Fait maison' },
  { value: '4 h', label: 'Mijotage lent' },
  { value: 'Grand Tunis', label: 'Livraison' },
];

const PILLARS = [
  {
    icon: UtensilsCrossed,
    accent: 'text-yemma-green bg-yemma-green/10 border-yemma-green/20',
    title: 'Gestes & Recettes d’Antan',
    description:
      'Cannelle noble de Ceylan, safran pur de Taliouine, citrons confits beldi, olives charnues et amandes torréfiées : chaque plat respecte les équilibres de la cuisine marocaine familiale.',
  },
  {
    icon: Clock,
    accent: 'text-yemma-terracotta bg-yemma-terracotta/10 border-yemma-terracotta/20',
    title: 'Fraîcheur & Zéro Industrie',
    description:
      'Aucune préparation à l’avance ni chaîne industrielle. Votre commande est cuisinée le jour même à feu doux, sur précommande 24 h à 48 h avant la livraison.',
  },
  {
    icon: ShieldCheck,
    accent: 'text-yemma-gold-dark bg-yemma-gold/15 border-yemma-gold/30',
    title: 'Soin, Hygiène & Dressage',
    description:
      'De la sélection des produits jusqu’au conditionnement, nous veillons à une hygiène irréprochable et à une présentation soignée, prête à être posée au centre de votre table.',
  },
];

const TABLE_UNIVERSES = [
  {
    tag: 'Snacks & Douceurs',
    title: 'Msemen, Briouates & Harcha',
    description:
      'Pâte feuilletée au beurre animal et à l’huile d’olive, bricks croustillantes au poulet et amandes, galettes de semoule dorées au miel.',
    image: '/images/produits/msemen.jpg',
    alt: 'Msemen feuilletés dorés préparés maison.',
    href: '/produits/msemen',
    cta: 'Voir le msemen',
  },
  {
    tag: 'Plats de Partage',
    title: 'Tajines, Couscous & Bastilla',
    description:
      'Viandes confites aux pruneaux ou au citron beldi, couscous aux légumes et tfaya caramélisée, bastilla feuilletée aux amandes grillées.',
    image: '/images/produits/bastilla-poulet-amandes.jpg',
    alt: 'Bastilla dorée au poulet et aux amandes parsemée de sucre glace et cannelle.',
    href: '/produits/bastilla-poulet-amandes',
    cta: 'Voir la bastilla',
  },
  {
    tag: 'Salades Cuites',
    title: 'Zaalouk & Taktouka',
    description:
      'Aubergines fondantes et poivrons confits aux épices douces et à l’huile d’olive, pour ouvrir le repas ou accompagner vos grillades et tajines.',
    image: '/images/produits/zaalouk-aubergine-poivron.jpg',
    alt: 'Zaalouk d’aubergines et poivrons confits servi dans un plat traditionnel.',
    href: '/produits/zaalouk-aubergine-poivron',
    cta: 'Voir les salades',
  },
];

const WHATSAPP_URL = `https://wa.me/21693080722?text=${encodeURIComponent(
  'Bonjour Maison Yemma, je souhaite échanger au sujet d’une commande ou d’une réception :',
)}`;

export default function NotreHistoirePage() {
  return (
    <div className="animate-page-in bg-yemma-ivory">
      {/* ══════════════════════════════════════════════════════════════
          HERO — Identité Maison Yemma, contexte Tunis & arche marocaine
      ══════════════════════════════════════════════════════════════ */}
      <section
        aria-labelledby="story-title"
        className="relative overflow-hidden border-b border-yemma-gold/25 bg-yemma-green-dark text-yemma-ivory"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-moroccan-pattern-dark opacity-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_35%,rgba(188,132,60,0.16),transparent_60%)]"
        />

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16 lg:py-24">
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.25em] text-yemma-gold sm:text-xs">
              <span aria-hidden="true" className="h-px w-8 bg-yemma-gold/70" />
              Notre histoire · Tunis
            </p>

            <h1
              id="story-title"
              className="mt-6 font-serif text-[2.6rem] font-bold leading-[1.06] tracking-tight sm:text-6xl lg:text-[3.75rem]"
            >
              Le Maroc se partage
              <em className="mt-1 block font-normal italic text-yemma-gold">à table.</em>
            </h1>

            <p className="mx-auto mt-6 max-w-lg text-base font-light leading-relaxed text-yemma-ivory/80 sm:text-lg lg:mx-0">
              Maison Yemma prépare à Tunis les plats qui rassemblent : du msemen feuilleté à la main au tajine
              mijoté à feu doux, jusqu’à la bastilla dorée des grands jours.
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link
                href="/menu"
                className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-yemma-gold px-7 text-sm font-bold text-yemma-dark shadow-lg shadow-black/20 transition-colors hover:bg-yemma-gold-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yemma-gold"
              >
                <span>Découvrir la carte</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
              <Link
                href="/evenementiel"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-yemma-ivory/25 px-7 text-sm font-semibold text-yemma-ivory transition-colors hover:border-yemma-gold hover:text-yemma-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yemma-gold"
              >
                <Sparkles aria-hidden="true" className="h-4 w-4 text-yemma-gold" />
                <span>Service traiteur</span>
              </Link>
            </div>

            <dl className="mx-auto mt-12 grid max-w-md grid-cols-3 gap-4 border-t border-yemma-ivory/15 pt-8 text-center lg:mx-0 lg:text-left">
              {HIGHLIGHTS.map((item) => (
                <div key={item.label}>
                  <dt className="sr-only">{item.label}</dt>
                  <dd className="whitespace-nowrap font-serif text-base font-bold text-yemma-ivory sm:text-xl">
                    {item.value}
                  </dd>
                  <dd className="mt-1 text-[11px] uppercase tracking-wider text-yemma-ivory/60">
                    {item.label}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <figure className="mx-auto w-full max-w-md lg:max-w-lg">
            <div className="rounded-t-full border border-yemma-gold/45 bg-yemma-green/40 p-2 shadow-luxury sm:p-2.5">
              <div className="relative aspect-[5/4] overflow-hidden rounded-t-full bg-yemma-green md:aspect-[4/5]">
                <Image
                  src="/images/histoire/transmission-cuisine.jpg"
                  alt="Mains d’une mère et de sa fille pliant ensemble la pâte dorée du msemen sur une table en bois d’olivier, entourées de bols d’épices et d’amandes."
                  fill
                  priority
                  sizes="(min-width: 1152px) 460px, (min-width: 768px) 44vw, (min-width: 560px) 448px, 90vw"
                  className="object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-yemma-green-dark/60 to-transparent"
                />
              </div>
            </div>
            <figcaption className="mt-4 text-center font-serif text-sm italic text-yemma-gold-soft sm:text-base">
              Des gestes transmis de mère en fille, au cœur de nos fourneaux
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          L'ÂME DE LA MAISON — L'esprit des grandes tablées
      ══════════════════════════════════════════════════════════════ */}
      <section
        aria-labelledby="house-title"
        className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24"
      >
        <div className="grid items-center gap-10 md:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="relative">
            <div className="rounded-3xl border border-yemma-gold/25 bg-white p-2.5 shadow-luxury">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-yemma-ivory-deeper md:aspect-[4/5]">
                <Image
                  src="/images/histoire/hospitalite-table.jpg"
                  alt="Thé à la menthe versé depuis une théière marocaine sur une grande table familiale en lin, entourée de convives dans une salle baignée de soleil."
                  fill
                  sizes="(min-width: 1152px) 440px, (min-width: 768px) 42vw, calc(100vw - 2.5rem)"
                  className="object-cover object-center"
                />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-yemma-gold-dark md:justify-start">
              <Flame aria-hidden="true" className="h-3.5 w-3.5 text-yemma-terracotta" />
              <span>Recettes familiales &amp; cuisson à la commande</span>
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-yemma-terracotta">
                L’âme de la maison
              </p>
              <h2
                id="house-title"
                className="mt-2 font-serif text-3xl font-bold leading-tight text-yemma-green sm:text-5xl"
              >
                L’esprit des grandes tablées
              </h2>
              <div className="mt-4 h-0.5 w-20 bg-gradient-to-r from-yemma-gold to-transparent" />
            </div>

            <p className="text-base font-light leading-relaxed text-yemma-dark/80 sm:text-lg">
              Tout commence par un plat généreux posé au milieu de la table. On se sert, on se ressert,
              et le repas se prolonge autour d’un thé à la menthe. C’est cette façon chaleureuse de
              recevoir, fidèle à la cuisine maternelle marocaine, que Maison Yemma fait vivre à Tunis.
            </p>

            <p className="text-base font-light leading-relaxed text-yemma-dark/80 sm:text-lg">
              Nos fourneaux suivent des gestes précis : pétrir le msemen au beurre animal et à l’huile
              d’olive, laisser mijoter les tajines pendant quatre heures, torréfier les amandes avant de
              les parfumer à la cannelle. Des briouates croustillantes pour ouvrir le repas, un tajine au
              citron confit pour le partager, une bastilla pour les jours de fête.
            </p>

            <div className="rounded-2xl border border-yemma-gold/25 border-l-4 border-l-yemma-terracotta bg-yemma-ivory-dark/70 p-5">
              <div className="flex items-start gap-3">
                <MapPin aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-yemma-terracotta" />
                <p className="text-sm font-medium leading-relaxed text-yemma-green sm:text-base">
                  Précommandez 24 h à 48 h à l’avance pour vos déjeuners, dîners en famille ou réceptions,
                  avec livraison soignée dans tout le Grand Tunis.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          SAVOIR-FAIRE — 3 Piliers de la Maison
      ══════════════════════════════════════════════════════════════ */}
      <section
        aria-labelledby="craft-title"
        className="border-y border-yemma-gold/20 bg-yemma-ivory-dark/60 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8 space-y-12">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-yemma-terracotta">
              Notre Savoir-Faire
            </span>
            <h2 id="craft-title" className="font-serif text-3xl font-bold text-yemma-green sm:text-4xl">
              La patience comme premier ingrédient
            </h2>
            <div className="gold-divider mx-auto my-3 w-32" />
            <p className="text-sm font-light leading-relaxed text-yemma-dark/75 sm:text-base">
              Chaque spécialité naît d’un équilibre entre produits choisis, temps de cuisson respecté et
              préparation sur-mesure.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-7 md:grid-cols-3">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="flex flex-col rounded-3xl border border-yemma-gold/20 bg-white p-7 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-luxury"
                >
                  <div
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border ${pillar.accent}`}
                  >
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-serif text-xl font-bold text-yemma-green">
                    {pillar.title}
                  </h3>
                  <p className="mt-3 text-sm font-light leading-relaxed text-yemma-dark/75">
                    {pillar.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          LES TROIS UNIVERS DE LA TABLE
      ══════════════════════════════════════════════════════════════ */}
      <section
        aria-labelledby="universes-title"
        className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24 space-y-12"
      >
        <div className="mx-auto max-w-2xl space-y-3 text-center">
          <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-yemma-terracotta">
            Au Fil du Repas
          </span>
          <h2 id="universes-title" className="font-serif text-3xl font-bold text-yemma-green sm:text-4xl">
            Une carte pensée pour être partagée
          </h2>
          <div className="gold-divider mx-auto my-3 w-28" />
        </div>

        <div className="grid grid-cols-1 gap-7 md:grid-cols-3">
          {TABLE_UNIVERSES.map((item) => (
            <div
              key={item.title}
              className="group flex flex-col overflow-hidden rounded-3xl border border-yemma-gold/20 bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-luxury"
            >
              <div className="relative h-56 overflow-hidden bg-yemma-green-dark">
                <Image
                  src={item.image}
                  alt={item.alt}
                  fill
                  sizes="(min-width: 1024px) 360px, (min-width: 768px) 31vw, calc(100vw - 2.5rem)"
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <span className="absolute left-3.5 top-3.5 rounded-full border border-yemma-gold/40 bg-yemma-green-dark/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-yemma-gold backdrop-blur-md">
                  {item.tag}
                </span>
              </div>

              <div className="flex flex-grow flex-col justify-between p-6">
                <div>
                  <h3 className="font-serif text-xl font-bold text-yemma-green transition-colors group-hover:text-yemma-terracotta">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm font-light leading-relaxed text-yemma-dark/75">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 border-t border-yemma-ivory-dark pt-4">
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-yemma-green transition-colors hover:text-yemma-terracotta"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 text-center">
          <Link
            href="/menu"
            className="group inline-flex items-center gap-2 border-b-2 border-yemma-gold pb-0.5 font-serif text-lg font-bold text-yemma-green transition-colors hover:text-yemma-terracotta"
          >
            <span>Consulter toute la carte des spécialités</span>
            <ArrowRight
              aria-hidden="true"
              className="h-4 w-4 transition-transform group-hover:translate-x-1"
            />
          </Link>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          CTA RÉCEPTIONS & CONCIERGERIE
      ══════════════════════════════════════════════════════════════ */}
      <section
        aria-labelledby="reception-title"
        className="relative overflow-hidden bg-yemma-terracotta-dark text-yemma-ivory"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-moroccan-pattern-dark opacity-15"
        />

        <div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-5 py-14 sm:px-8 sm:py-16 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-yemma-gold-soft">
              Traiteur &amp; Événements
            </p>
            <h2 id="reception-title" className="mt-2 font-serif text-3xl font-bold leading-tight sm:text-4xl">
              Vous recevez bientôt ?
            </h2>
            <p className="mt-3 text-base font-light leading-relaxed text-yemma-ivory/90">
              Pour un repas de famille, des fiançailles ou un dîner professionnel dans le Grand Tunis,
              nous composons avec vous un menu sur-mesure adapté à vos convives.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/evenementiel"
              className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-yemma-ivory px-7 py-3 text-sm font-bold text-yemma-terracotta-dark shadow-lg transition-colors hover:bg-yemma-gold-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <span>Découvrir le service traiteur</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            </Link>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-yemma-ivory/40 px-6 py-3 text-sm font-semibold text-yemma-ivory transition-colors hover:border-yemma-gold-soft hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <MessageCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
