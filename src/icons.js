'use strict';
/** Small inline icon set (stroke icons, 24px grid) — no icon font, no network. */
const paths = {
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
  download: '<path d="M12 4v11m0 0l4-4m-4 4l-4-4M5 19h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  book: '<path d="M5 5.5A2.5 2.5 0 017.5 3H19v15H7.5A2.5 2.5 0 005 20.5z"/><path d="M5 20.5A2.5 2.5 0 017.5 18H19"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><path d="M16 5.2a3.2 3.2 0 010 6.1M17.5 14.4c1.9.6 3 2.2 3 4.6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  file: '<path d="M6 3.5h7l5 5V21H6z"/><path d="M13 3.5V9h5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4M12.5 16V8M17 16v-6"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10.5h17"/><circle cx="16.5" cy="14.5" r="1.2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M4.2 7.5l2.2 1.3M17.6 15.2l2.2 1.3M4.2 16.5l2.2-1.3M17.6 8.8l2.2-1.3"/>',
  checkCircle: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.5 2.5 4.5-5"/>',
  arrowRight: '<path d="M5 12h13m0 0l-5-5m5 5l-5 5"/>',
  arrowLeft: '<path d="M19 12H6m0 0l5-5m-5 5l5 5"/>',
  star: '<path d="M12 4.5l2.3 4.9 5.2.7-3.8 3.7.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 10l5.2-.7z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.5 12h-2M21.5 12h-2M6.2 6.2L4.8 4.8M19.2 19.2l-1.4-1.4M6.2 17.8l-1.4 1.4M19.2 4.8l-1.4 1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4a8.2 8.2 0 1010.5 10.5z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M6.5 7l1 13h9l1-13"/>',
  logout: '<path d="M15 8V5.5A1.5 1.5 0 0013.5 4H6.5A1.5 1.5 0 005 5.5v13A1.5 1.5 0 006.5 20h7a1.5 1.5 0 001.5-1.5V16"/><path d="M10 12h10m0 0l-3-3m3 3l-3 3"/>',
  edit: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  layers: '<path d="M12 3.5l8 4.5-8 4.5-8-4.5z"/><path d="M4 12.5l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  home: '<path d="M4 11l8-7 8 7"/><path d="M6.5 9.5V20h11V9.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  wifi: '<path d="M4 9.5a12 12 0 0116 0M7 13a8 8 0 0110 0M10 16.3a3.5 3.5 0 014 0"/><circle cx="12" cy="19" r="1"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  checkSmall: '<path d="M4 12l5 5L20 6"/>',
  medal: '<circle cx="12" cy="15" r="5.5"/><path d="M8.5 10L6 3h4l2 4 2-4h4l-2.5 7"/>',
};
function icon(name, size = 20, cls = '') {
  const body = paths[name] || paths.info;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
module.exports = { icon, paths };
