'use strict';
// Ikony, awatary, dźwięk, wibracja, niegasnący ekran, konfetti, kod QR.
(function () {
  const P = {
    // gry
    pytania: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/><path d="M8.6 8.8a2 2 0 1 1 2.7 1.9c-.6.2-.8.6-.8 1.1M10.5 14v.01"/>',
    slowa: '<path d="M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/><path d="M7.500 8.500h9M7.500 12h5"/>',
    wilkolak: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500Z"/><path d="M17 3v4M15 5h4"/>',
    czarne: '<path d="M8 11h8v10H8z"/><path d="M12 11V9"/><path d="M12 9c-1.800 0-2.500-1.200-2.500-2.300C9.500 5 12 2.500 12 2.500S14.500 5 14.500 6.700C14.500 7.800 13.800 9 12 9Z"/><path d="M5 21h14"/>',
    kalambury: '<path d="M4 5c5 2 11 2 16 0v7c0 5-4 8-8 9-4-1-8-4-8-9Z"/><path d="M7.500 10.500c.8-.8 2-.8 2.800 0M13.700 10.500c.8-.8 2-.8 2.800 0M8.500 14.500c2 2 5 2 7 0"/>',
    ranking: '<path d="M4 21v-7h5v7M9.500 21V4h5v17M15 21V10h5v11M2.500 21h19"/>',
    stol: '<path d="M12 2.500 20 5.500v6c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10v-6Z"/><path d="M12 7v9M8.500 10.500h7"/>',
    agenci: '<path d="M7 10 8.500 4h7L17 10M2.500 10h19"/><circle cx="7.500" cy="16.500" r="3.500"/><circle cx="16.500" cy="16.500" r="3.500"/><path d="M11 16c.6-.6 1.400-.6 2 0"/>',
    fala: '<path d="M2.500 18a9.500 9.500 0 0 1 19 0Z"/><path d="m12 18 4.500-6"/><path d="M12 5.500V3M4.500 9 3 7.500M19.500 9 21 7.500"/>',
    milion: '<circle cx="12" cy="12" r="9"/><path d="M8.500 16V8.500l3.500 4 3.500-4V16"/>',
    zdanie: '<rect x="3" y="4" width="11" height="15" rx="2"/><path d="M17 6.500l2.300.6a2 2 0 0 1 1.400 2.400l-2.300 9a2 2 0 0 1-2.400 1.400"/><path d="M6 8.500h5M6 14.500h1.500M9.500 14.500H11"/>',
    czolko: '<rect x="4" y="2.500" width="16" height="8" rx="2"/><path d="M8.500 6.500h7"/><path d="M6 13.500a6 7.500 0 0 0 12 0"/><path d="M9.500 14v.01M14.500 14v.01M10 17.300c1.200.9 2.800.9 4 0"/>',
    nuta: '<path d="M9 18V5.500l11-2.500v12.500"/><path d="M9 9.500 20 7"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="15.500" r="3"/>',
    panstwa: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.800 6 3.800 9s-.8 6-3.800 9c-3-3-3.800-6-3.800-9S9 6 12 3Z"/>',
    kontakt: '<circle cx="8.500" cy="12" r="5.500"/><circle cx="15.500" cy="12" r="5.500"/>',
    makao: '<rect x="4.500" y="2.500" width="15" height="19" rx="2.500"/><path d="M12 7s-4 3-4 5.300c0 2 2.600 2.500 4 .7 1.400 1.800 4 1.300 4-.7C16 10 12 7 12 7ZM12 13v3.500M10.500 16.500h3"/>',
    pan: '<path d="M3 7.500 7.500 12 12 4.500 16.500 12 21 7.500 19 18H5Z"/><path d="M5 21h14"/>',
    kent: '<path d="M2.500 12S6 6 12 6s9.500 6 9.500 6"/><path d="M5 14.500 3.500 17M9.500 16.500 9 19.500M14.500 16.500l.5 3M19 14.500l1.500 2.500M2.500 12S6 17 12 17s9.500-5 9.500-5"/>',
    oszust: '<rect x="3" y="5" width="11" height="16" rx="2" transform="rotate(-8 8.500 13)"/><path d="M12 3.500 19 4.500a2 2 0 0 1 1.700 2.200L19 18.500a2 2 0 0 1-2 1.700"/><path d="M8.500 9.500v4.500M8.700 17v.01"/>',
    duren: '<path d="M5 16C3.500 11 3.500 8 3 5c3 .5 5 2.500 6 5 .5-3 1.500-5 3-7 1.500 2 2.500 4 3 7 1-2.500 3-4.500 6-5-.5 3-.5 6-2 11Z"/><path d="M5 20.500h14"/>',
    piotrus: '<rect x="4.500" y="2.500" width="15" height="19" rx="2.500"/><path d="m12 7.500 1.400 2.900 3.100.4-2.300 2.200.6 3.200-2.800-1.600-2.800 1.600.6-3.200-2.300-2.200 3.100-.4Z"/>',
    // przyciski
    home: '<path d="M3.500 11 12 4l8.500 7M6 9.500V20h12V9.500"/>',
    book: '<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2ZM12 6v14"/>',
    bell: '<path d="M6 16V10.500a6 6 0 0 1 12 0V16l1.500 2h-15ZM10 21h4"/>',
    mute: '<path d="M6 16V10.500a6 6 0 0 1 9-5.200M18 10.500V16l1.500 2h-15L6 16M10 21h4M3 3l18 18"/>',
    exit: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
    people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>',
    clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  };
  const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || ''}</svg>`;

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
