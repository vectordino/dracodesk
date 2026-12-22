/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './admin.html',
    './customer.html',
    './src/**/*.{ts,tsx}'
  ],
  safelist: [
    'dd-from-violet-600',
    'dd-to-indigo-600',
    'dd-from-emerald-500',
    'dd-to-teal-600',
    'dd-from-rose-500',
    'dd-to-pink-600',
    'dd-from-amber-500',
    'dd-to-orange-600',
    'dd-from-gray-400',
    'dd-to-gray-500',
    'dd-bg-gradient-to-br'
  ],
  theme: {
    extend: {
      transitionDuration: {
        400: '400ms'
      },
      animationDuration: {
        400: '400ms'
      }
    }
  },
  corePlugins: {
    preflight: false
  },
  prefix: 'dd-',
  plugins: [
    require('tailwindcss-animate')
  ]
}
