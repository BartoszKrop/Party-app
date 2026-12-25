'use strict';
// Ikony, awatary, dźwięk, wibracja, niegasnący ekran, konfetti, kod QR.
(function () {
  const P = {
    // ikony gier są w games.js, tu tylko przyciski
    home: '<path d="M3.500 11 12 4l8.500 7M6 9.500V20h12V9.500"/>',
    book: '<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2ZM12 6v14"/>',
    bell: '<path d="M6 16V10.500a6 6 0 0 1 12 0V16l1.500 2h-15ZM10 21h4"/>',
    mute: '<path d="M6 16V10.500a6 6 0 0 1 9-5.200M18 10.500V16l1.500 2h-15L6 16M10 21h4M3 3l18 18"/>',
    exit: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
    people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>',
    clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  };
  const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || (window.Games.GAMES[k] || {}).icon || ''}</svg>`;

  const AV = ['🦊', '🐻', '🐼', '🐸', '🐵', '🦁', '🐯', '🐨', '🐷', '🐙', '🦄', '🐲', '🦉', '🐧', '🦖', '🐳', '👻', '🤖', '👽', '🤠', '🥷', '🧙', '🍕', '🌵'];
  const COL = ['#ff6b81', '#ff9f43', '#ffd166', '#38d996', '#2ec4d6', '#5b8cff', '#9b7bff', '#f07be0'];
  const avatar = (p, cls) => `<span class="av ${cls || ''}" style="background:${COL[(p && p.col) || 0]}">${AV[(p && p.av) || 0]}</span>`;

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };
  // własny awatar: losowy przy pierwszym wejściu, potem zapamiętany
  const mine = { av: Math.floor(Math.random() * AV.length), col: Math.floor(Math.random() * COL.length) };
  for (const k of ['av', 'col']) {
    const v = ls.get('pa_' + k);
    if (v !== null && v !== '' && Number(v) >= 0 && Number(v) < (k === 'av' ? AV : COL).length) mine[k] = Number(v);
    else ls.set('pa_' + k, mine[k]);
  }
  const setMine = (k, v) => { mine[k] = v; ls.set('pa_' + k, v); };

  // ---------- dźwięk i wibracja ----------
  let audio = null;
  let soundOn = ls.get('pa_sound') !== '0';
  // przeglądarki pozwalają na dźwięk dopiero po pierwszym dotknięciu
  document.addEventListener('pointerup', () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!audio && AC) audio = new AC();
      if (audio && audio.state !== 'running') audio.resume().catch(() => {});
    } catch (e) { /* ignore */ }
  });
  function tones(list) {
    if (!soundOn || !audio || audio.state !== 'running') return;
    list.forEach(([f, at, len]) => {
      const o = audio.createOscillator(); const g = audio.createGain();
      const t = audio.currentTime + at;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + len + 0.02);
    });
  }
  const buzz = (p) => { try { if (soundOn && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ } };
  const myTurn = () => { tones([[660, 0, 0.14], [880, 0.12, 0.22]]); buzz([60, 50, 90]); };
  const finale = () => { tones([[523, 0, 0.16], [659, 0.13, 0.16], [784, 0.26, 0.16], [1047, 0.39, 0.4]]); buzz(200); };
  const ding = (ok) => { tones(ok ? [[784, 0, 0.1], [1175, 0.08, 0.18]] : [[330, 0, 0.16]]); buzz(ok ? 60 : 25); };
  const blip = (hi) => { tones([[hi ? 988 : 494, 0, hi ? 0.3 : 0.09]]); buzz(hi ? 80 : 20); };
  const buzzer = () => { tones([[220, 0, 0.25], [196, 0.22, 0.5]]); buzz([200, 80, 200]); };
  const toggleSound = () => { soundOn = !soundOn; ls.set('pa_sound', soundOn ? '1' : '0'); if (soundOn) myTurn(); };

  // ---------- niegasnący ekran ----------
  let want = false; let lock = null;
  async function wake(on) {
    want = on;
    try {
      if (on && !lock && navigator.wakeLock && document.visibilityState === 'visible') {
        lock = 'czekam';
        lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { lock = null; });
        if (!want) wake(false);
      } else if (!on && lock && lock.release) { const l = lock; lock = null; await l.release(); }
    } catch (e) { lock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (want && document.visibilityState === 'visible') wake(true); });

  function confetti() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div');
    box.className = 'confetti';
    box.innerHTML = Array.from({ length: 44 }, () => `<i style="left:${Math.random() * 100}%;background:${COL[Math.floor(Math.random() * COL.length)]};animation-delay:${Math.random() * 0.7}s;animation-duration:${1.8 + Math.random() * 1.400}s"></i>`).join('');
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4200);
  }

  const qrCache = {};
  function qr(text) {
    if (!qrCache[text]) {
      try {
        const q = window.qrcode(0, 'M'); q.addData(text); q.make();
        const n = q.getModuleCount(); let d = '';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
        qrCache[text] = `<svg class="qr" viewBox="-3 -3 ${n + 6} ${n + 6}" role="img" aria-label="Kod QR do pokoju" shape-rendering="crispEdges"><rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path d="${d}" fill="#14121f"/></svg>`;
      } catch (e) { qrCache[text] = ' '; }
    }
    return qrCache[text];
  }

  window.UI = { icon, avatar, AV, COL, mine, setMine, myTurn, finale, ding, blip, buzzer, toggleSound, soundOn: () => soundOn, wake, confetti, qr };
})();
