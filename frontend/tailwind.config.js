/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        // Render-style violet accent
        brand: {
          50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd',
          400: '#a78bfa', 500: '#a855f7', 600: '#8a05ff', 700: '#6d05cc',
          800: '#5b21b6', 900: '#4c1d95', 950: '#2a0052',
        },
        // Neutral dark surfaces (no blue tint — Render is neutral black)
        af: {
          canvas: '#0d0d0d',
          panel: '#0d0d0d',
          raised: '#141414',
          side: '#141414',
          // Foreground on app surfaces (renders white, same as text-white; the
          // light theme flips it to ink — see html.light overrides in index.css)
          ink: '#ffffff',
        },
      },
      borderRadius: { sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0' },
      boxShadow: {
        card: '0 1px 2px rgba(0,0,0,0.45)',
        pop: '0 20px 50px -12px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.06)',
      },
    },
  },
  plugins: [],
};
