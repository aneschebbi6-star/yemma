import type { Metadata } from 'next';
import { Playfair_Display, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'YEMMA — Cuisine Marocaine Authentique & Traiteur Gastronomique en Tunisie',
  description:
    "Maison de gastronomie et traiteur marocain d'exception à Tunis : Pastillas royales dorées, Tajines mijotés aux épices rares, Couscous d'apparat et pâtisseries fines pour vos événements et déjeuners raffinés.",
  keywords: [
    'traiteur marocain tunisie',
    'cuisine marocaine grand tunis',
    'pastilla poulet amandes tunis',
    'tajine agneau pruneaux',
    'traiteur de luxe tunisie',
    'traiteur mariage tunisie',
  ],
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${playfair.variable} ${plusJakarta.variable} scroll-smooth`}>
      <body className="min-h-screen flex flex-col bg-yemma-ivory text-yemma-dark font-sans selection:bg-yemma-gold/30 selection:text-yemma-green antialiased">
        {children}
      </body>
    </html>
  );
}
