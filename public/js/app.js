/* Alpha Med — small progressive enhancements. No framework, no build step. */
(function () {
  'use strict';
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';

  /* service worker: app shell + offline lectures */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  /* toasts fade out */
  document.querySelectorAll('.toast').forEach((toast) => {
    setTimeout(() => { toast.style.transition = 'opacity .4s, transform .4s'; toast.style.opacity = '0'; toast.style.transform = 'translateY(6px)'; }, 4200);
    setTimeout(() => toast.remove(), 4800);
  });

  /* destructive forms ask first */
  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (!window.confirm(form.dataset.confirm)) event.preventDefault();
    });
  });

  /* role picker on sign-up keeps its selected state */
  document.querySelectorAll('.role-opt input, .model-opt input').forEach((input) => {
    input.addEventListener('change', () => {
      const group = input.closest('.role-pick, .model-pick');
      if (!group) return;
      group.querySelectorAll('.role-opt, .model-opt').forEach((el) => el.classList.remove('is-on'));
      input.closest('.role-opt, .model-opt')?.classList.add('is-on');
    });
  });

  /* save a lecture for offline use */
  const MEDIA_CACHE = 'alphamed-media-v1';
  async function cacheLecture(id) {
    if (!('caches' in window)) return false;
    const cache = await caches.open(MEDIA_CACHE);
    const urls = [`/download/${id}`, `/media/video/${id}`, `/media/pdf/${id}`];
    let ok = false;
    for (const url of urls) {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (res.ok) { await cache.put(url, res.clone()); ok = true; }
      } catch (_) { /* one of the three will not exist for a given lecture */ }
    }
    return ok;
  }

  document.querySelectorAll('[data-offline]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.offline;
      const label = button.querySelector('[data-offline-label]');
      const original = label ? label.textContent : '';
      if (label) label.textContent = '…';
      const ok = await cacheLecture(id);
      if (label) label.textContent = ok ? (button.dataset.doneLabel || original) : original;
      button.classList.toggle('is-cached', ok);
    });
  });

  /* offline page: list what is on this device */
  const list = document.getElementById('offline-list');
  if (list && 'caches' in window) {
    caches.open(MEDIA_CACHE).then(async (cache) => {
      const keys = await cache.keys();
      if (!keys.length) return;
      list.innerHTML = '';
      const seen = new Set();
      keys.forEach((request) => {
        const match = request.url.match(/\/media\/(video|pdf)\/(\d+)$/);
        if (!match || seen.has(match[2])) return;
        seen.add(match[2]);
        const row = document.createElement('div');
        row.className = 'offline-item';
        row.innerHTML = `<strong>${match[1] === 'pdf' ? 'Handout' : 'Lecture'} #${match[2]}</strong>
          <a class="btn btn-ghost btn-sm" href="${request.url}">Open</a>
          <button class="btn btn-ghost btn-sm">Remove</button>`;
        row.querySelector('button').addEventListener('click', async () => {
          await cache.delete(`/download/${match[2]}`); await cache.delete(`/media/video/${match[2]}`); await cache.delete(`/media/pdf/${match[2]}`);
          row.remove();
        });
        list.appendChild(row);
      });
    });
  }
})();
