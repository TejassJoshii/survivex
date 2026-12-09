/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        aegis: {
          bg: '#090D16',
          surface: '#111827',
          card: '#161F30',
          border: '#25324B',
          sos: '#EF4444',
          sosDark: '#B91C1C',
          warn: '#F59E0B',
          ok: '#10B981',
          info: '#38BDF8'
        }
      },
      animation: {
        'sos-pulse': 'sosPulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite'
      },
      keyframes: {
        sosPulse: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(239, 68, 68, 0.55)' },
          '50%': { boxShadow: '0 0 0 22px rgba(239, 68, 68, 0)' }
        }
      }
    }
  },
  plugins: []
};
