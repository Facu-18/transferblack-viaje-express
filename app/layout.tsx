import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';

import './globals.css';

// Montserrat variable (subconjunto latino, licencia OFL) servida desde el repo.
// Con `next/font/google`, Turbopack falla cuando Google responde con URLs
// `fonts.gstatic.com/l/font?...` (varios parametros), y eso depende de Google.
const montserrat = localFont({
  src: './fonts/montserrat-latin-variable.woff2',
  variable: '--font-montserrat',
  weight: '100 900',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Transfer Black — Pedí tu viaje',
  description: 'Pedí un viaje de Transfer Black desde el navegador, sin descargar la app.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0a090c',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es" className={`${montserrat.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
