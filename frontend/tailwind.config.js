/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        yemma: {
          green: '#143C2C',        // Vert profond chérifien officiel
          'green-dark': '#0D271D', // Vert sombre d'accent
          'green-light': '#1C523C',// Vert émeraude adouci
          'green-surface': '#103325',
          gold: '#BC843C',         // Or chaud marocain officiel
          'gold-light': '#D69E52', // Or éclatant
          'gold-soft': '#E8C88A',  // Or délicat
          'gold-dark': '#8C5F24',  // Or antique
          terracotta: '#B44C2C',   // Terracotta Majorelle officiel
          'terracotta-dark': '#8C371C',
          'terracotta-light': '#CE6644',
          ivory: '#FEFBF5',        // Ivoire principal — couleur de fond officielle
          'ivory-dark': '#F5EFE2', // Ivoire secondaire
          'ivory-deeper': '#EDE5D5',
          'ivory-light': '#FFFEF9',
          dark: '#1F1F1F',         // Noir doux charbon
          charcoal: '#2D2D2D',
          cream: '#FFFDF9',
        },
      },
      fontFamily: {
        serif: ['var(--font-serif)', 'Playfair Display', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'Plus Jakarta Sans', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        'luxury': '0 10px 30px -10px rgba(20, 60, 44, 0.15), 0 4px 6px -2px rgba(188, 132, 60, 0.06)',
        'luxury-gold': '0 12px 35px -8px rgba(188, 132, 60, 0.38)',
        'luxury-hover': '0 20px 40px -12px rgba(20, 60, 44, 0.22)',
        'card': '0 2px 15px -3px rgba(0, 0, 0, 0.05), 0 4px 6px -2px rgba(0, 0, 0, 0.02)',
        'logo': '0 2px 12px rgba(188, 132, 60, 0.20), 0 0 0 3px rgba(188, 132, 60, 0.08)',
        'logo-hover': '0 6px 20px rgba(188, 132, 60, 0.35), 0 0 0 4px rgba(188, 132, 60, 0.14)',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gold-shimmer': 'linear-gradient(135deg, #D69E52 0%, #BC843C 50%, #8C5F24 100%)',
        'green-gradient': 'linear-gradient(180deg, #143C2C 0%, #0D271D 100%)',
      },
      borderRadius: {
        'pill': '9999px',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        pulseSlow: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        float: 'float 4s ease-in-out infinite',
        'pulse-slow': 'pulseSlow 3s ease-in-out infinite',
        shimmer: 'shimmer 3s linear infinite',
      },
    },
  },
  plugins: [],
};
