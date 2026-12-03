import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';

import './globals.css';

// Las mismas fuentes que la app del pasajero (licencia OFL), servidas desde el repo:
// DM Sans para el texto y Syne para los titulos. Con `next/font/google`, Turbopack
// falla cuando Google responde con URLs `fonts.gstatic.com/l/font?...`.
const dmSans = localFont({
  src: [
    { path: './fonts/DMSans_400Regular.ttf', weight: '400', style: 'normal' },
    { path: './fonts/DMSans_500Medium.ttf', weight: '500', style: 'normal' },
    { path: './fonts/DMSans_600SemiBold.ttf', weight: '600', style: 'normal' },
    { path: './fonts/DMSans_700Bold.ttf', weight: '700', style: 'normal' },
  ],
  variable: '--font-dm-sans',
  display: 'swap',
});

const syne = localFont({
  src: './fonts/Syne_700Bold.ttf',
  weight: '700',
  variable: '--font-syne',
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
    <html lang="es" className={`${dmSans.variable} ${syne.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
