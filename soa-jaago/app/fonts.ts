// Self-hosted Google fonts via next/font: downloaded at build time and served from this site,
// so there's no request to fonts.googleapis.com, no render-blocking stylesheet and no layout
// shift on swap (next/font adds size-adjusted fallbacks). The CSS keeps its family names and
// reads these variables first, e.g. `var(--font-inter, 'Inter')`.
// Bodoni Moda was in the old Google Fonts link but no style uses it, so it is no longer loaded.
import { Archivo_Black, Inter, Playfair_Display } from 'next/font/google';

export const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

export const playfair = Playfair_Display({
  subsets: ['latin'],
  display: 'swap',
  style: ['normal', 'italic'],
  variable: '--font-playfair',
});

export const archivoBlack = Archivo_Black({
  subsets: ['latin'],
  display: 'swap',
  weight: '400',
  variable: '--font-archivo-black',
  preload: false,
});

export const fontVariables = [inter.variable, playfair.variable, archivoBlack.variable].join(' ');
