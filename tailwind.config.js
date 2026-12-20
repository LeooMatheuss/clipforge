const path = require('path')

// caminhos absolutos: o Tailwind resolve `content` a partir do cwd, e o
// electron-vite usa apps/desktop/renderer como root do renderer
const renderer = path.join(__dirname, 'apps/desktop/renderer')

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [path.join(renderer, 'index.html'), path.join(renderer, 'src/**/*.{ts,tsx}')],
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
