import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        arena: {
          // Minimal, elegant, WCAG-high-contrast daylight palette
          bg: '#F4F5F7',
          surface: '#FFFFFF',
          elevated: '#F1F5F9',
          border: '#CBD5E1',
          primary: '#1D4ED8',
          accent: '#EA580C',
          purple: '#6D28D9',
          success: '#059669',
          danger: '#E11D48',
          warning: '#D97706',
          text: '#0F172A',
          muted: '#475569',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.06), 0 8px 24px -14px rgba(15, 23, 42, 0.12)',
        glowPrimary: '0 8px 22px -6px rgba(29, 78, 216, 0.45)',
        glowAccent: '0 8px 22px -6px rgba(234, 88, 12, 0.45)',
        glowSuccess: '0 8px 22px -6px rgba(5, 150, 105, 0.42)',
        glowDanger: '0 8px 22px -6px rgba(225, 29, 72, 0.42)',
      },
    },
  },
  plugins: [],
} satisfies Config;
