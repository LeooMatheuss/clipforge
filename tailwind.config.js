/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: {
          900: '#0b0d12',
          850: '#10131a',
          800: '#161a23',
          700: '#1e2430',
          600: '#2a3140'
        },
        accent: {
          DEFAULT: '#6366f1',
          hover: '#818cf8'
        }
      }
    }
  },
  plugins: []
}
