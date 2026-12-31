'use strict';

/**
 * ── ONE PLACE TO CHANGE THE BRAND ────────────────────────────────────────────
 * Name, tagline, logo and palette live here. The layout injects the palette as
 * CSS variables at render time, so editing the hex values below re-skins the
 * whole app (light and dark) without touching the stylesheet.
 */
const brand = {
  key: 'alphamed',
  name: { en: 'Alpha Med', ar: 'الفا ميد' },
  short: { en: 'Alpha', ar: 'ألفا' },
  tagline: {
    en: 'Medical courses from the doctors who teach them',
    ar: 'كورسات الطب من الدكاترة اللي بيشرحوها',
  },
  description: {
    en: 'Alpha Med is a medical learning platform: watch lectures, read the handouts, sit quizzes and keep your progress — online or offline.',
    ar: 'الفا ميد منصة تعلّم طبي: شاهد المحاضرات، اقرأ الملازم، حل الكويزات، وتابع تقدمك — أونلاين أو أوفلاين.',
  },
  domain: 'alphamed.app',
  palette: {
    brand: '#0d6e6a',        // primary, light theme
    brandStrong: '#0a4f4d',  // pressed states, headings on tinted surfaces
    brandSoft: '#e6f4f2',    // tinted surfaces, chips
    accent: '#dd9a2b',       // highlights, price, pending cues
    accentSoft: '#fbf1df',
    danger: '#c33c35',
    success: '#1c8a5c',
    darkBrand: '#3ec8b8',    // primary, dark theme
    darkBrandSoft: '#0f2f2d',
    darkAccent: '#f0b558',
  },

  /** Logo mark: an "A" whose crossbar is an ECG trace — alpha, and medicine. */
  logo(size = 32, opts = {}) {
    const id = opts.id || 'am-grad';
    const from = opts.from || brand.palette.brand;
    const to = opts.to || brand.palette.brandStrong;
    return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 512 512" role="img" aria-label="${brand.name.en}" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>
  </linearGradient></defs>
  <rect width="512" height="512" rx="118" fill="url(#${id})"/>
  <path d="M262 132 156 386" stroke="#fff" stroke-width="34" stroke-linecap="round" fill="none"/>
  <path d="M262 132 368 386" stroke="#fff" stroke-width="34" stroke-linecap="round" fill="none"/>
  <path d="M166 300h46l24-54 30 98 22-44h52" stroke="#fff" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>`;
  },
};

module.exports = brand;
