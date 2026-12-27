import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Púlpito Pro Digital',
    short_name: 'Púlpito Pro',
    description: 'Organize, edite e apresente sermões com modo púlpito, timer, teleprompter e funcionamento offline.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0B1F3A',
    theme_color: '#0B1F3A',
    lang: 'pt-BR',
    categories: ['productivity', 'education', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
    shortcuts: [
      { name: 'Painel', url: '/', icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }] },
      { name: 'Biblioteca', url: '/biblioteca', icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }] },
      { name: 'Modo Púlpito', url: '/pulpito', icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }] },
      { name: 'Bíblia', url: '/biblia', icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }] },
    ],
  }
}
