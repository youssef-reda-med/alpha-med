/* Lecture player: resume position, autosave, mark complete. */
(function () {
  'use strict';
  const root = document.querySelector('.player');
  if (!root) return;
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';
  const lectureId = Number(root.dataset.lecture);
  const video = document.getElementById('player');
  const startAt = Number(root.dataset.start || 0);
  let lastSaved = -1;
  let completed = root.dataset.completed === '1';

  function save(position, markComplete) {
    const body = JSON.stringify({ lectureId, position: Math.round(position || 0), completed: Boolean(markComplete) });
    fetch('/api/progress', {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
      body,
    }).catch(() => {});
  }

  function markComplete() {
    if (completed) return;
    completed = true;
    save(video ? video.currentTime : 0, true);
    const button = document.querySelector('[data-complete]');
    if (button) {
      button.dataset.done = '1';
      button.classList.remove('btn-outline'); button.classList.add('btn-primary');
      const label = button.querySelector('span');
      if (label) label.textContent = button.dataset.doneLabel || label.textContent;
    }
  }

  if (video) {
    if (startAt > 2) {
      const seek = () => { if (video.duration > startAt) video.currentTime = startAt; };
      if (video.readyState >= 1) seek(); else video.addEventListener('loadedmetadata', seek, { once: true });
    }
    video.addEventListener('timeupdate', () => {
      const t = Math.floor(video.currentTime);
      if (t > 0 && t % 10 === 0 && t !== lastSaved) { lastSaved = t; save(video.currentTime, false); }
      if (video.duration && video.currentTime / video.duration > 0.95) markComplete();
    });
    video.addEventListener('pause', () => save(video.currentTime, false));
    video.addEventListener('ended', () => markComplete());
    window.addEventListener('pagehide', () => save(video.currentTime, false));
  }

  const completeButton = document.querySelector('[data-complete]');
  if (completeButton) {
    completeButton.addEventListener('click', () => {
      if (completed) return;
      markComplete();
      const label = completeButton.querySelector('span');
      if (label) label.textContent = completeButton.dataset.completedLabel || label.textContent;
    });
  }
})();
