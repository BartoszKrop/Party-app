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
    list: '<rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="m3.500 7 8.500 6 8.500-6"/>',
    piotrus: '<rect x="4.500" y="2.500" width="15" height="19" rx="2.500"/><path d="m12 7.500 1.400 2.900 3.100.4-2.300 2.200.6 3.200-2.800-1.600-2.800 1.600.6-3.200-2.300-2.200 3.100-.4Z"/>',
    // przyciski
    tysiac: '<path d="M5 4h14v16H5zM5 9h14M12 9v11M5 14.500h14"/>',
    home: '<path d="M3.500 11 12 4l8.500 7M6 9.500V20h12V9.500"/>',
    book: '<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2ZM12 6v14"/>',
    bell: '<path d="M6 16V10.500a6 6 0 0 1 12 0V16l1.500 2h-15ZM10 21h4"/>',
    mute: '<path d="M6 16V10.500a6 6 0 0 1 9-5.200M18 10.500V16l1.500 2h-15L6 16M10 21h4M3 3l18 18"/>',
    exit: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
    people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>',
    clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    skip: '<path d="M5 5l9 7-9 7zM19 5v14"/>',
    check: '<path d="m4.500 12.500 5 5 10-11"/>',
    cross: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="M7 11v9H4v-9zM7 11l4-8c3 0 3 3 2 6h6a2 2 0 0 1 2 2.400l-1.500 7A2 2 0 0 1 17.500 20H7"/>',
    down: '<path d="M7 13V4H4v9zM7 13l4 8c3 0 3-3 2-6h6a2 2 0 0 0 2-2.400l-1.500-7A2 2 0 0 0 17.500 4H7"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    pencil: '<path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19z"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01"/>',
    horn: '<path d="M4 10v4h3l9 5V5l-9 5zM19 9a4 4 0 0 1 0 6"/>',
    eye: '<path d="M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    grip: '<path d="M5 9h14M5 15h14"/>',
    tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  };
  const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || ''}</svg>`;

  const AV = ['🦊', '🐻', '🐼', '🐸', '🐵', '🦁', '🐯', '🐨', '🐷', '🐙', '🦄', '🐲', '🦉', '🐧', '🦖', '🐳', '👻', '🤖', '👽', '🤠', '🥷', '🧙', '🍕', '🌵'];
  // Te same numery co dawne emoji, ale własne buźki: wyglądają tak samo na każdym telefonie.
  const K = '#1d1a2b';
  const c = (x, y, r, f, s) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${s ? ` stroke="${K}" stroke-width="2"` : ''}/>`;
  const p = (d, f, s) => `<path d="${d}" fill="${f || 'none'}"${s === 0 ? '' : ` stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`}/>`;
  const eyes = (y, dx) => c(20 - (dx || 6), y || 21, 2.2, K) + c(20 + (dx || 6), y || 21, 2.2, K);
  const smile = (y) => p(`M15 ${y || 27}q5 4 10 0`);
  const head = (f) => c(20, 22, 14, f, 1);
  const FACES = [
    p('M6 6l10 6-9 8z', '#f28c38') + p('M34 6l-10 6 9 8z', '#f28c38') + head('#f28c38') + p('M8 25q12 4 12 12q0-8 12-12q-4 13-12 12q-8 1-12-12z', '#fff', 0) + eyes(20) + c(20, 29, 2.5, K),
    c(9, 11, 5.5, '#a8693d', 1) + c(31, 11, 5.5, '#a8693d', 1) + head('#a8693d') + c(20, 27, 7, '#e8c39e') + eyes(19) + c(20, 24, 2.5, K) + smile(28),
    c(9, 11, 5.5, K) + c(31, 11, 5.5, K) + head('#fff') + c(14, 20, 5, K) + c(26, 20, 5, K) + c(14, 20, 1.8, '#fff') + c(26, 20, 1.8, '#fff') + c(20, 27, 2.5, K) + smile(29),
    c(11, 11, 6.5, '#6cc04a', 1) + c(29, 11, 6.5, '#6cc04a', 1) + c(20, 24, 14, '#6cc04a', 1) + c(11, 11, 3.5, '#fff') + c(29, 11, 3.5, '#fff') + c(11, 11, 1.8, K) + c(29, 11, 1.8, K) + p('M11 27q9 8 18 0'),
    c(7, 21, 5, '#8a5a3b', 1) + c(33, 21, 5, '#8a5a3b', 1) + head('#8a5a3b') + p('M10 21q0-9 10-4q10-5 10 4q3 12-10 13q-13-1-10-13z', '#f0cfa8', 0) + eyes(21, 4.5) + smile(27),
    c(20, 21, 18, '#c4621f', 1) + c(20, 22, 12, '#ffc94d', 1) + eyes(20, 4.5) + p('M17 25h6l-3 3z', K) + smile(29),
    c(9, 11, 5, '#f7a23b', 1) + c(31, 11, 5, '#f7a23b', 1) + head('#f7a23b') + p('M20 8v7M13 10l3 5M27 10l-3 5M6 22h6M34 22h-6') + eyes(21) + c(20, 26, 2.3, K) + smile(28),
    c(7, 14, 7, '#aab0bd', 1) + c(33, 14, 7, '#aab0bd', 1) + head('#aab0bd') + eyes(20, 7) + `<ellipse cx="20" cy="26" rx="4" ry="5.5" fill="${K}"/>`,
    p('M7 7l10 4-8 9z', '#ff9db1') + p('M33 7l-10 4 8 9z', '#ff9db1') + head('#ff9db1') + eyes(19) + `<ellipse cx="20" cy="27" rx="7" ry="5" fill="#ff7d99" stroke="${K}" stroke-width="2"/>` + c(17.5, 27, 1.3, K) + c(22.5, 27, 1.3, K),
    p('M7 27q-4 8 1 9t4-6q1 8 5 7t2-7q2 8 6 7t1-8q1 8 6 7t-1-9', '#e2607f') + c(20, 19, 14, '#e2607f', 1) + eyes(18) + smile(23),
    p('M20 1l4 11h-8z', '#ffd166') + p('M8 9l8 4-7 7z', '#fff') + p('M32 9l-8 4 7 7z', '#fff') + head('#fff') + p('M9 14q9 6 15-2q-2 9 8 10', '#f07be0') + eyes(23) + smile(29),
    p('M9 14l-3-11 9 7zM31 14l3-11-9 7z', '#ffd166') + head('#3fae74') + p('M20 4l3 5h-6z', '#ffd166') + eyes(19) + c(16, 27, 1.5, K) + c(24, 27, 1.5, K) + smile(31),
    p('M7 6l8 5h10l8-5v22q-4 10-13 10t-13-10z', '#8b6b4e') + c(14, 19, 6, '#fff', 1) + c(26, 19, 6, '#fff', 1) + c(14, 19, 2.5, K) + c(26, 19, 2.5, K) + p('M17 25h6l-3 5z', '#ffb03a'),
    c(20, 21, 15, '#2c3350', 1) + p('M20 13q10-6 10 9t-10 13q-10 2-10-13t10-9z', '#fff', 0) + eyes(21, 4.5) + p('M16 25h8l-4 4z', '#ffb03a'),
    p('M6 30q-3-24 14-24q16 0 17 16v5q0 8-9 8H14q-8 0-8-5z', '#7fbf5f') + c(16, 15, 2.6, K) + p('M13 27h24') + p('M17 27l2 4 2-4 2 4 2-4 2 4 2-4', '#fff'),
    p('M3 22q2-13 17-13t15 14q4-2 3-8q3 9-3 14q-4 8-16 8q-15-1-16-15z', '#5aa8e8') + p('M20 9q-5-6-8-3M20 9q4-7 8-4') + eyes(21, 7) + p('M11 29q9 5 18 0'),
    p('M7 37V19a13 13 0 0 1 26 0v18l-4.5-4-4 4-4.500-4-4.500 4-4-4z', '#f4f6ff') + eyes(19, 5) + `<ellipse cx="20" cy="27" rx="3" ry="4" fill="${K}"/>`,
    p('M20 9V3') + c(20, 3, 2.5, '#ff5470', 1) + p('M3 19h5v10H3zM32 19h5v10h-5z', '#8fa0b8') + `<rect x="8" y="9" width="24" height="26" rx="6" fill="#c3cede" stroke="${K}" stroke-width="2"/>` + c(15, 20, 3.5, '#2ec4d6', 1) + c(25, 20, 3.5, '#2ec4d6', 1) + p('M14 29h12M17 27v4M20 27v4M23 27v4'),
    p('M20 4c12 0 17 8 15 16s-9 17-15 17S7 28 5 20 8 4 20 4z', '#9be36d') + `<ellipse cx="13.500" cy="20" rx="4.500" ry="7" transform="rotate(-35 13.500 20)" fill="${K}"/><ellipse cx="26.500" cy="20" rx="4.500" ry="7" transform="rotate(35 26.500 20)" fill="${K}"/>` + p('M17 31h6'),
    c(20, 24, 12, '#f0c49a', 1) + eyes(23, 4.5) + smile(29) + p('M11 14q1-11 9-9q8-2 9 9z', '#a8693d') + p('M2 13q4 6 18 4q14 2 18-4q-6 3-18 1q-12 2-18-1z', '#a8693d'),
    head('#33364d') + p('M8 17h24q2 8-4 8H12q-6 0-4-8z', '#f0c49a') + eyes(21) + p('M32 12l7-4M33 15l6 3'),
    c(20, 25, 11, '#f0c49a', 1) + p('M10 27q10 16 20 0q-10 4-20 0z', '#fff') + eyes(23, 4.5) + p('M20 1l10 16H10z', '#6c4bd8') + p('M5 18h30') + c(20, 11, 2, '#ffd166'),
    p('M3 9q17-9 34 0L20 39z', '#ffc94d') + p('M3 9q17-9 34 0', 'none') + c(14, 14, 3, '#d8452f') + c(27, 13, 3, '#d8452f') + c(20, 30, 2.5, '#d8452f') + eyes(20, 4.5) + smile(24),
    p('M14 37V11a6 6 0 0 1 12 0v26z', '#4fae66') + p('M14 27H9a3 3 0 0 1-3-3v-7M26 23h5a3 3 0 0 0 3-3v-6') + eyes(17, 3) + p('M17 22q3 2 6 0') + p('M10 37h20', '#c4763f'),
  ];
  const face = (i) => `<svg viewBox="0 0 40 40" aria-hidden="true">${FACES[i] || FACES[0]}</svg>`;
  const COL = ['#ff8a9b', '#ffb063', '#ffd976', '#6fe0a8', '#63d6e4', '#8fb0ff', '#bba6ff', '#f7a0ea'];
  const avatar = (p, cls) => `<span class="av ${cls || ''}" style="background:${COL[(p && p.col) || 0]}">${face((p && p.av) || 0)}</span>`;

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
  // osobne dźwięki: werdykt, sukces, pudło, zamachowiec, werble
  const good = () => { tones([[659, 0, 0.1], [988, 0.09, 0.22]]); buzz(50); };
  const bad = () => { tones([[247, 0, 0.14], [196, 0.13, 0.26]]); buzz([40, 40, 40]); };
  const doom = () => { tones([[147, 0, 0.5], [110, 0.3, 0.8]]); buzz([250, 100, 350]); };
  const drum = () => { for (let i = 0; i < 22; i++) tones([[i % 2 ? 98 : 110, i * 0.085, 0.07]]); };
  const verdict = () => { tones([[392, 0, 0.18], [523, 0.16, 0.18], [784, 0.32, 0.5]]); buzz(160); };
  // noc: świerszcze w tle i wycie na początek
  let crickets = null;
  function night(on) {
    if (!on || !soundOn) { clearInterval(crickets); crickets = null; return; }
    if (crickets) return;
    const chirp = () => tones([[4200, 0, 0.025], [4200, 0.06, 0.025], [4200, 0.12, 0.025]]);
    crickets = setInterval(chirp, 900);
  }
  function howl() {
    if (!soundOn || !audio || audio.state !== 'running') return;
    const o = audio.createOscillator(); const g = audio.createGain(); const t = audio.currentTime;
    o.type = 'sine';
    o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.5);
    o.frequency.setValueAtTime(620, t + 1.2); o.frequency.exponentialRampToValueAtTime(330, t + 2.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 2.4);
  }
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

  window.UI = { good, bad, doom, drum, verdict, night, howl, face, icon, avatar, AV, COL, mine, setMine, myTurn, finale, ding, blip, buzzer, toggleSound, soundOn: () => soundOn, wake, confetti, qr };
})();
