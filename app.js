/* Pupitre — logique de l'interface */
(function () {
  'use strict';

  /* ---------- Outils ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* stockage indisponible */ }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch (e) { /* stockage indisponible */ }
    }
  };
  const fmt = (n, d = 1) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function seeded(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function toast(message, warn) {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (warn ? ' is-warn' : '');
    el.textContent = message;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 320); }, 2600);
    while (box.children.length > 3) box.firstElementChild.remove();
  }

  /* ---------- Données ---------- */
  const SUBJECTS = {
    math: { name: 'Mathématiques', short: 'Maths', color: '#b6abff' },
    fr: { name: 'Français', short: 'Français', color: '#ffb59e' },
    en: { name: 'Anglais', short: 'Anglais', color: '#9fd6ff' },
    ar: { name: 'Arabe', short: 'Arabe', color: '#8fe3c3' },
    svt: { name: 'Sciences de la vie', short: 'SVT', color: '#c8f560' },
    phy: { name: 'Physique-Chimie', short: 'Physique', color: '#ffd76e' },
    hg: { name: 'Histoire-Géo', short: 'Hist-Géo', color: '#f6abd6' },
    eps: { name: 'Éducation physique', short: 'EPS', color: '#ffcf9f' },
    art: { name: 'Arts plastiques', short: 'Arts', color: '#d8c6ff' }
  };
  const TEACHERS = { math: 'Mme Karoui', fr: 'M. Lemaire', en: 'Mme Sfaxi', ar: 'M. Gharbi', svt: 'Mme Dorval', phy: 'Mme Karoui', hg: 'Mme Aubin', eps: 'M. Trabelsi', art: 'Mme Nasri' };
  const ROOMS = { math: '204', fr: '112', en: '118', ar: '206', svt: 'Labo 2', phy: 'Labo 1', hg: '110', eps: 'Gymnase', art: 'Atelier' };
  /* matières ajoutées par les utilisateurs : liste commune à tous les comptes */
  const BUILTIN = Object.keys(SUBJECTS);
  const CATALOG_KEY = 'pupitre-matieres';
  function loadCatalog() {
    Object.keys(SUBJECTS).forEach((k) => { if (!BUILTIN.includes(k)) delete SUBJECTS[k]; });
    const list = store.get(CATALOG_KEY, []);
    (Array.isArray(list) ? list : []).forEach((c) => {
      if (c && c.key && c.name && !BUILTIN.includes(c.key)) SUBJECTS[c.key] = { name: c.name, short: c.short || c.name, color: c.color || '#d8c6ff', by: c.by || '', custom: true };
    });
  }
  function subjectExists(name) {
    const n = norm(name.trim());
    return n === norm('Pause déjeuner') || Object.keys(SUBJECTS).some((k) => norm(SUBJECTS[k].name) === n || norm(SUBJECTS[k].short) === n);
  }
  function addSubject(name, short, color, by) {
    const list = store.get(CATALOG_KEY, []);
    const safe = Array.isArray(list) ? list : [];
    const key = 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
    safe.push({ key, name, short: short || name, color, by, at: new Date().toISOString() });
    store.set(CATALOG_KEY, safe);
    loadCatalog();
    return key;
  }
  loadCatalog();
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const DAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  const NDAYS = DAYS.length;
  const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16]; // créneaux d'une heure, de 8 h à 17 h
  const PAUSE = { name: 'Pause déjeuner', short: 'Pause déjeuner', color: '#ece6d6' };
  const PALETTE = ['#b6abff', '#ffb59e', '#9fd6ff', '#8fe3c3', '#c8f560', '#ffd76e', '#f6abd6', '#ffcf9f', '#d8c6ff', '#4b3bff', '#e0472a', '#15131f'];
  const hh = (h) => String(h).padStart(2, '0') + ':00';

  const BASE_3B = [
    ['math', 0, 8], ['math', 0, 9], ['fr', 0, 10], ['en', 0, 11], ['hg', 0, 13], ['svt', 0, 14], ['art', 0, 15],
    ['phy', 1, 8], ['fr', 1, 9], ['ar', 1, 10], ['math', 1, 11], ['eps', 1, 13], ['eps', 1, 14],
    ['en', 2, 8], ['math', 2, 9], ['fr', 2, 10], ['hg', 2, 11],
    ['svt', 3, 8], ['ar', 3, 9], ['phy', 3, 10], ['fr', 3, 11], ['math', 3, 13], ['en', 3, 14],
    ['ar', 4, 8], ['hg', 4, 9], ['fr', 4, 10], ['phy', 4, 11], ['math', 4, 13], ['svt', 4, 14],
    ['art', 5, 8], ['en', 5, 9], ['math', 5, 10]
  ];
  function withPauses(cls, list) {
    for (let d = 0; d < 5; d++) list.push({ id: cls + 'p' + d, s: 'pause', d, h: 12 });
    return list;
  }
  function buildDefault(cls) {
    if (cls === '3B') return withPauses(cls, BASE_3B.map(([s, d, h], i) => ({ id: cls + i, s, d, h })));
    const rnd = seeded(cls === '4A' ? 41 : 53);
    const slots = [];
    for (let d = 0; d < NDAYS; d++) for (const h of HOURS) if (h !== 12 && !((d === 2 || d === 5) && h > 12)) slots.push([d, h]);
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    const plan = ['math', 'math', 'math', 'math', 'fr', 'fr', 'fr', 'fr', 'en', 'en', 'en', 'ar', 'ar', 'ar', 'svt', 'svt', 'phy', 'phy', 'hg', 'hg', 'hg', 'eps', 'eps', 'art', 'art'];
    return withPauses(cls, plan.map((s, i) => ({ id: cls + i, s, d: slots[i][0], h: slots[i][1] })));
  }
  /* nom, couleur, note et sous-titre d'un créneau (matière connue, pause ou matière libre) */
  function info(l) {
    const base = l.s === 'pause' ? PAUSE : SUBJECTS[l.s] || { name: 'Matière', short: 'Matière', color: '#d8c6ff' };
    const known = !!TEACHERS[l.s];
    return {
      name: l.name || base.name,
      short: l.name || base.short,
      color: l.color || base.color,
      note: l.note || '',
      sub: known ? TEACHERS[l.s] + ' · ' + ROOMS[l.s] : '',
      pause: l.s === 'pause'
    };
  }
  function inkFor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#15131f';
    const n = parseInt(m[1], 16);
    const lum = (c) => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
    const L = .2126 * lum(n >> 16 & 255) + .7152 * lum(n >> 8 & 255) + .0722 * lum(n & 255);
    return L > .22 ? '#15131f' : '#ffffff';
  }

  /* ---------- Élèves, classes, évaluations et présences ---------- */
  const CLASSES = { '3B': '3e B', '4A': '4e A', '5C': '5e C' };
  const CLASS_IDS = Object.keys(CLASSES);
  const GRADE_SUBJ = ['math', 'fr', 'en', 'ar', 'svt', 'phy', 'hg'];
  const AV_COLORS = ['#b6abff', '#ffb59e', '#9fd6ff', '#8fe3c3', '#c8f560', '#ffd76e', '#f6abd6', '#ffcf9f'];
  const NAMES = {
    '3B': [['Yasmine', 'Adam', 'Lina', 'Youssef', 'Inès', 'Rayan', 'Salma', 'Elias', 'Nour', 'Sami', 'Maya', 'Aziz', 'Clara', 'Omar', 'Léa', 'Hédi', 'Sarra', 'Malek', 'Jade', 'Iyed', 'Amira', 'Nathan', 'Farah', 'Karim'],
      ['Belhadj', 'Morel', 'Chaouch', 'Vidal', 'Mansour', 'Garnier', 'Zitouni', 'Roussel', 'Bouaziz', 'Lefort', 'Hamdi', 'Perrin', 'Kefi', 'Marchal', 'Saidi', 'Colin', 'Ayari', 'Fabre', 'Dridi', 'Laurent', 'Mejri', 'Benoit', 'Toumi', 'Royer']],
    '4A': [['Ilyes', 'Chiraz', 'Hugo', 'Mariem', 'Anas', 'Emma', 'Bilel', 'Rania', 'Lucas', 'Asma', 'Firas', 'Zoé', 'Tasnim', 'Yanis', 'Olfa', 'Noah', 'Dorra', 'Selim', 'Camille', 'Ghada'],
      ['Sassi', 'Girard', 'Jaziri', 'Rolland', 'Ferjani', 'Lambert', 'Hammami', 'Masson', 'Chebbi', 'Guérin', 'Ouni', 'Faure', 'Rekik', 'Henry', 'Baccar', 'Mercier', 'Khelifi', 'Blanc', 'Jlassi', 'Fontaine']],
    '5C': [['Mehdi', 'Alice', 'Wassim', 'Adam', 'Syrine', 'Louis', 'Rim', 'Ayoub', 'Chloé', 'Hamza', 'Eya', 'Paul', 'Molka', 'Tom', 'Nada', 'Skander', 'Manon', 'Aya', 'Jules', 'Ons'],
      ['Brahmi', 'Perret', 'Gharsalli', 'Belhadj', 'Kammoun', 'Martin', 'Mahjoub', 'Riahi', 'Dupuis', 'Chaabane', 'Labidi', 'Roux', 'Ammar', 'Leclerc', 'Hajji', 'Mestiri', 'Robin', 'Zouari', 'Bonnet', 'Ghanmi']]
  };
  const PREFIX = { '3B': 's', '4A': 'a', '5C': 'c' };
  function buildRoster() {
    const rnd = seeded(2026);
    const lv3 = [17.2, 11.4, 14.6, 8.4, 15.8, 12.1, 13.3, 10.2, 16.4, 9.1, 12.8, 14.1, 11.9, 7.6, 15.1, 13.7, 12.4, 10.8, 16.9, 9.6, 14.4, 11.2, 13.9, 12.6];
    const out = [];
    CLASS_IDS.forEach((c) => {
      const [f, l] = NAMES[c];
      f.forEach((first, i) => out.push({ id: PREFIX[c] + i, first, last: l[i], cls: c, level: c === '3B' ? lv3[i] : 8 + rnd() * 9, color: AV_COLORS[i % AV_COLORS.length] }));
    });
    return out;
  }
  const ROSTER = buildRoster();
  const byId = (id) => ROSTER.find((s) => s.id === id);
  const classOf = (c) => ROSTER.filter((s) => s.cls === c);
  const fullName = (st) => st.first + ' ' + st.last;
  const initials = (st) => st.first[0] + st.last[0];
  function addDays(n) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function schoolDay(n) { let iso = addDays(n); if (new Date(iso + 'T00:00:00').getDay() === 0) iso = addDays(n > 0 ? n + 1 : n - 1); return iso; }
  const fmtDate = (iso, opts) => new Date(iso + 'T00:00:00').toLocaleDateString('fr-FR', opts || { weekday: 'short', day: 'numeric', month: 'short' });

  const LESSONS = {
    math: ['Nombres relatifs ; Fractions et priorités opératoires', 'Calcul littéral ; Équations du premier degré'],
    fr: ['Le récit ; Les temps du passé', 'La description ; Le portrait'],
    en: ['Present perfect ; Vocabulary : school', 'Past simple ; Writing an e-mail'],
    ar: ['Le texte narratif ; La phrase verbale', 'Le texte descriptif ; L\'adjectif'],
    svt: ['La cellule ; Utiliser le microscope', 'La nutrition des plantes'],
    phy: ['États de la matière ; Masse et volume', 'Le circuit électrique simple'],
    hg: ['La Méditerranée antique ; Lire une carte', 'Les grandes découvertes']
  };
  const BIAS = { math: -1.6, fr: .2, en: 1.5, ar: .9, svt: .6, phy: -1, hg: -.3 };
  const roundG = (v) => Math.max(1, Math.min(20, Math.round(v * 2) / 2));
  function autoComment(v, r) {
    if (v >= 16) return r < .6 ? 'Excellent travail, raisonnement clair et bien rédigé.' : '';
    if (v < 8) return 'Des lacunes importantes : revoir le cours et refaire les exercices corrigés.';
    if (v < 10) return r < .7 ? 'Résultat insuffisant : reprendre les exercices de la fiche de révision.' : '';
    return r < .25 ? 'Bon travail, attention aux erreurs d\'inattention.' : '';
  }
  function sampleFile(s) {
    const txt = 'Collège Les Oliviers — Sujet de l\'an dernier\nMatière : ' + SUBJECTS[s].name + '\n\nExercice 1 (6 points)\n…\nExercice 2 (8 points)\n…\nExercice 3 (6 points)\n…\n';
    return { name: 'Sujet-2025-' + SUBJECTS[s].short.replace(/[^\w-]/g, '') + '.txt', url: 'data:text/plain;charset=utf-8,' + encodeURIComponent(txt) };
  }
  const UPCOMING = [
    ['math', 2, '08:00', 'Devoir de contrôle n°2', 'Théorème de Thalès ; Identités remarquables ; Exercices 12 à 18 p. 74', 'Calculatrice autorisée. Apporter règle, compas et équerre.', true],
    ['fr', 5, '10:00', 'Devoir de contrôle n°2', 'Le portrait ; Les figures de style (comparaison, métaphore)', 'Prévoir une copie double.', false],
    ['svt', 8, '14:00', 'Devoir de contrôle n°2', 'La respiration ; Les échanges gazeux', '', true],
    ['en', 11, '08:00', 'Test : vocabulary', 'Unit 4 : the city ; There is / there are', '', false]
  ];
  function seedEvals() {
    const rnd = seeded(77);
    const out = [];
    CLASS_IDS.forEach((c) => {
      const studs = classOf(c);
      GRADE_SUBJ.forEach((s, si) => {
        [['Devoir de contrôle n°1', -40 + si, 'Devoir de contrôle'], ['Devoir de synthèse n°1', -12 + (si % 3), 'Devoir de synthèse']].forEach(([title, off, type], k) => {
          const results = {};
          studs.forEach((st) => {
            if (rnd() < .04) { results[st.id] = { status: 'absent', comment: 'Absent : épreuve de rattrapage à prévoir.' }; return; }
            const v = roundG(st.level + BIAS[s] + (rnd() - .5) * 5.6 + k * .4);
            results[st.id] = { status: 'present', value: v, comment: autoComment(v, rnd()) };
          });
          out.push({ id: 'e' + c + s + k, cls: c, s, type, title, date: schoolDay(off), time: ['08:00', '10:00', '14:00'][si % 3], lessons: LESSONS[s][k], note: '', file: null, results, by: TEACHERS[s] });
        });
      });
      UPCOMING.forEach(([s, off, time, title, lessons, note, withFile]) => out.push({ id: 'u' + c + s, cls: c, s, type: 'Devoir de contrôle', title, date: schoolDay(off), time, lessons, note, file: withFile ? sampleFile(s) : null, results: {}, by: TEACHERS[s] }));
      const pend = {};
      studs.forEach((st, i) => { pend[st.id] = { status: i === 5 ? 'absent' : 'present' }; });
      out.push({ id: 'w' + c, cls: c, s: 'phy', type: 'Test', title: 'Test : circuits électriques', date: schoolDay(-1), time: '10:00', lessons: 'Loi des nœuds ; Loi des mailles', note: '', file: null, results: pend, by: TEACHERS.phy });
    });
    return out;
  }
  function seedAppels() {
    const rnd = seeded(91);
    const out = [];
    const days = [];
    for (let k = 1; days.length < 6; k++) { const iso = addDays(-k); if (new Date(iso + 'T00:00:00').getDay() !== 0) days.push(iso); }
    days.reverse().forEach((iso, di) => {
      CLASS_IDS.forEach((c, ci) => {
        [['08:00', GRADE_SUBJ[(di + ci) % 7]], ['10:00', GRADE_SUBJ[(di + ci + 3) % 7]]].forEach(([time, s]) => {
          const marks = {};
          classOf(c).forEach((st) => { const r = rnd(); if (r < .035) marks[st.id] = 'a'; else if (r < .06) marks[st.id] = 'l'; });
          out.push({ id: 'r' + iso + c + time, cls: c, s, date: iso, time, by: TEACHERS[s], marks, at: iso + 'T' + time });
        });
      });
    });
    const y = out.filter((r) => r.cls === '3B');
    if (y.length > 3) { y[1].marks.s0 = 'a'; y[3].marks.s0 = 'l'; }
    const a = out.filter((r) => r.cls === '5C');
    if (a.length > 2) a[2].marks.c3 = 'a';
    return out;
  }
  let evals = store.get('pupitre-evals', null) || seedEvals();
  let appels = store.get('pupitre-appels', null) || seedAppels();
  const saveEvals = () => store.set('pupitre-evals', evals);
  const saveAppels = () => store.set('pupitre-appels', appels);
  const todayISO = () => addDays(0);
  const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const mean = (a) => a.length ? a.reduce((t, v) => t + v, 0) / a.length : null;
  function subjectsOfClass(c) { return Array.from(new Set(GRADE_SUBJ.concat(evals.filter((e) => e.cls === c).map((e) => e.s)))).filter((s) => SUBJECTS[s]); }
  function subjAvg(sid, s) {
    const st = byId(sid);
    return mean(evals.filter((e) => e.cls === st.cls && e.s === s).map((e) => e.results[sid]).filter((r) => r && typeof r.value === 'number').map((r) => r.value));
  }
  function genAvg(sid) {
    const st = byId(sid);
    return mean(subjectsOfClass(st.cls).map((s) => subjAvg(sid, s)).filter((v) => v !== null));
  }
  function rankOf(sid) {
    const st = byId(sid);
    const ranked = classOf(st.cls).map((x) => [x.id, genAvg(x.id)]).filter((x) => x[1] !== null).sort((a, b) => b[1] - a[1]);
    return [ranked.findIndex((x) => x[0] === sid) + 1, ranked.length];
  }
  function examPassed(e) { return e.date < todayISO() || (e.date === todayISO() && e.time <= nowHM()); }
  function examStatus(e, sid) {
    if (!examPassed(e)) return 'upcoming';
    const r = e.results[sid];
    if (r && r.status === 'absent') return 'absent';
    if (r && typeof r.value === 'number') return 'graded';
    return 'pending';
  }
  const STATUS_LABEL = { upcoming: 'À venir', pending: 'Passé · en attente de correction', absent: 'Absent', graded: 'Corrigé' };
  function attendanceOf(sid) {
    const st = byId(sid);
    const recs = appels.filter((r) => r.cls === st.cls).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const a = recs.filter((r) => r.marks[sid] === 'a').length, l = recs.filter((r) => r.marks[sid] === 'l').length;
    return { recs, total: recs.length, a, l, p: recs.length - a - l, rate: recs.length ? Math.round((recs.length - a) / recs.length * 100) : 100 };
  }
  function avgClass(a) { return a === null ? '' : a < 10 ? 'avg--low' : a >= 15 ? 'avg--high' : 'avg--mid'; }
  const fmtAvg = (v, d = 2) => v === null || v === undefined ? '—' : fmt(v, d);

  /* ---------- Thème ---------- */
  const themeBtn = $('#themeToggle');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    themeBtn.setAttribute('aria-pressed', String(t === 'dark'));
    themeBtn.setAttribute('aria-label', t === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre');
    $('meta[name="theme-color"]').setAttribute('content', t === 'dark' ? '#0f0e17' : '#4b3bff');
  }
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    store.set('pupitre-theme', next);
  });

  /* ---------- Navigation ---------- */
  const menuBtn = $('#menuBtn');
  const nav = $('#nav');
  function closeMenu() { nav.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.setAttribute('aria-label', 'Ouvrir le menu'); }
  menuBtn.addEventListener('click', () => {
    const open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
  });
  $$('a', nav).forEach((a) => a.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { closeMenu(); menuBtn.focus(); } });
  const topbar = $('#topbar');
  const onScroll = () => topbar.classList.toggle('is-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if ('IntersectionObserver' in window) {
    const links = $$('a', nav);
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) links.forEach((l) => l.classList.toggle('is-current', l.getAttribute('href') === '#' + en.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach((s) => spy.observe(s));
  }

  /* ---------- Apparitions et compteurs ---------- */
  function animateCount(el) {
    const target = parseFloat(el.dataset.target);
    const dec = parseInt(el.dataset.decimals || '0', 10);
    if (reduceMotion) { el.textContent = fmt(target, dec); return; }
    const start = performance.now();
    const dur = 1500;
    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(target * e, dec);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const revealTargets = $$('.section__head, .planner, .chart-card, .table-card, .roll__board, .roll__summary, .board, .ins__copy, .form');
  revealTargets.forEach((el) => el.classList.add('reveal'));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { threshold: .08 });
    revealTargets.forEach((el) => io.observe(el));
    const cio = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { animateCount(en.target); cio.unobserve(en.target); } });
    }, { threshold: .4 });
    $$('.count').forEach((c) => cio.observe(c));
  } else {
    revealTargets.forEach((el) => el.classList.add('is-in'));
    $$('.count').forEach(animateCount);
  }

  /* ---------- Modale ---------- */
  const modal = $('#modal');
  const modalBody = $('#modalBody');
  let lastFocus = null;
  function openModal(html, labelId) {
    lastFocus = document.activeElement;
    modalBody.innerHTML = html;
    $('.modal__dialog', modal).setAttribute('aria-labelledby', labelId || 'modalTitle');
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const first = $('input, select, textarea, button:not(.modal__close)', modalBody) || $('.modal__close', modal);
    setTimeout(() => first.focus(), 30);
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    modalBody.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (modal.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
    if (e.key === 'Tab') {
      const f = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', $('.modal__dialog', modal)).filter((el) => !el.disabled && el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- Aujourd'hui ---------- */
  function renderToday() {
    const now = new Date();
    let d = now.getDay() - 1;
    if (d < 0) d = 0;
    const lessons = getPlan('3B').filter((l) => l.d === d).sort((a, b) => a.h - b.h);
    const h = now.getHours();
    let current = lessons.findIndex((l) => l.h === h);
    if (current < 0) current = lessons.findIndex((l) => l.h > h);
    $('#todayTitle').textContent = DAYS[d] + ' · 3e B';
    $('#todayList').innerHTML = lessons.slice(0, 6).map((l, i) => {
      const s = info(l);
      return '<li class="today__item' + (i === current ? ' is-now' : '') + '" style="animation-delay:' + (i * 90) + 'ms">' +
        '<time>' + hh(l.h) + '</time>' +
        '<span class="today__bar" style="background:' + s.color + '"></span>' +
        '<span><strong>' + esc(s.name) + '</strong><small>' + esc(s.note || s.sub || '—') + '</small></span>' +
        (i === current ? '<span class="pill">' + (lessons[i].h === h ? 'En cours' : 'Suivant') + '</span>' : '<span></span>') +
        '</li>';
    }).join('') || '<li class="today__item" style="animation-delay:0ms"><time>—</time><span></span><span><strong>Aucun cours</strong><small>Journée libre</small></span><span></span></li>';
  }

  /* ---------- Emploi du temps ---------- */
  const grid = $('#grid');
  let currentClass = '3B';
  let selectedId = null;
  const plans = {};
  const planKey = (cls) => 'pupitre-edt-' + cls;
  function getPlan(cls) {
    if (!plans[cls]) plans[cls] = store.get(planKey(cls), null) || buildDefault(cls);
    return plans[cls];
  }
  function savePlan() { store.set(planKey(currentClass), plans[currentClass]); }
  function lessonAt(d, h) { return getPlan(currentClass).find((l) => l.d === d && l.h === h); }
  const classLabel = () => currentClass.replace(/(\d)/, '$1e ');

  function renderGrid() {
    const html = ['<div class="grid__corner"></div>'];
    DAYS.forEach((d, i) => html.push('<div class="grid__day" data-day="' + i + '">' + d + '</div>'));
    HOURS.forEach((h) => {
      html.push('<div class="grid__time"><span>' + hh(h) + '</span><small>' + hh(h + 1) + '</small></div>');
      for (let d = 0; d < NDAYS; d++) {
        const l = lessonAt(d, h);
        html.push('<div class="slot" data-day="' + d + '" data-d="' + d + '" data-h="' + h + '">' + (l ? lessonHTML(l) : emptyHTML(d, h)) + '</div>');
      }
    });
    grid.innerHTML = html.join('');
    renderLoad();
    updateHint();
  }
  function lessonHTML(l) {
    const s = info(l);
    const label = s.name + ', ' + DAYS[l.d] + ' de ' + l.h + ' h à ' + (l.h + 1) + ' h' + (s.note ? ', note : ' + s.note : s.sub ? ', ' + s.sub : '');
    return '<button type="button" class="lesson' + (s.pause ? ' lesson--pause' : '') + (l.id === selectedId ? ' is-selected' : '') + '" data-id="' + l.id + '" style="--c:' + s.color + ';--ink:' + inkFor(s.color) + '" aria-pressed="' + (l.id === selectedId) + '" aria-label="' + esc(label) + '"' + (s.note ? ' title="' + esc(s.note) + '"' : '') + '>' +
      '<strong>' + esc(s.short) + '</strong><small>' + (s.note ? '<span class="lesson__note" aria-hidden="true">✎</span>' + esc(s.note) : esc(s.sub)) + '</small></button>';
  }
  function emptyHTML(d, h) {
    return '<button type="button" class="slot__btn" data-empty aria-label="Créneau libre, ' + DAYS[d] + ' de ' + h + ' h à ' + (h + 1) + ' h : ajouter"></button>';
  }
  function renderLoad() {
    const groups = {};
    const order = [];
    getPlan(currentClass).forEach((l) => {
      if (l.s === 'pause') return;
      const s = info(l);
      const k = SUBJECTS[l.s] && !l.name ? l.s : 'n:' + s.name;
      if (!groups[k]) { groups[k] = { name: s.name, color: s.color, n: 0, key: SUBJECTS[l.s] && !l.name ? l.s : '' }; order.push(k); }
      groups[k].n++;
    });
    const keys = order.sort((a, b) => groups[b].n - groups[a].n);
    const max = Math.max(1, ...keys.map((k) => groups[k].n));
    $('#loadList').innerHTML = keys.map((k) => { const g = groups[k]; return '<li' + (g.key ? ' data-subject="' + g.key + '"' : '') + '><span>' + esc(g.name) + '</span><span>' + g.n + ' h</span><span class="load__track"><span class="load__fill" style="--c:' + g.color + '" data-w="' + (g.n / max * 100) + '"></span></span></li>'; }).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.load__fill').forEach((f) => { f.style.width = f.dataset.w + '%'; })));
    $('#loadTotal').textContent = keys.reduce((t, k) => t + groups[k].n, 0);
  }
  function updateHint() {
    const hint = $('#plannerHint');
    const l = getPlan(currentClass).find((x) => x.id === selectedId);
    hint.classList.toggle('is-on', !!l);
    hint.textContent = l ? info(l).short + ' sélectionné : touchez un créneau pour le déplacer' : 'Aucun créneau sélectionné';
    $('#plannerEdit').hidden = !l;
    $('#plannerDelete').hidden = !l;
    $$('.slot', grid).forEach((s) => s.classList.toggle('is-target', !!l && !s.querySelector('.lesson')));
  }
  function moveLesson(id, d, h) {
    const plan = getPlan(currentClass);
    const l = plan.find((x) => x.id === id);
    if (!l || (l.d === d && l.h === h)) return false;
    const other = plan.find((x) => x.d === d && x.h === h);
    const from = { d: l.d, h: l.h };
    l.d = d; l.h = h;
    if (other) { other.d = from.d; other.h = from.h; }
    savePlan();
    selectedId = null;
    renderGrid();
    if (currentClass === '3B') renderToday();
    const moved = $('.lesson[data-id="' + id + '"]', grid);
    if (moved) { moved.classList.add('is-dropped'); }
    if (other) {
      const o = $('.lesson[data-id="' + other.id + '"]', grid);
      if (o) o.classList.add('is-dropped');
      toast(info(l).short + ' et ' + info(other).short + ' échangés');
    } else {
      toast(info(l).short + ' déplacé au ' + DAYS[d].toLowerCase() + ' à ' + h + ' h');
    }
    return true;
  }
  function selectLesson(id) {
    selectedId = selectedId === id ? null : id;
    $$('.lesson', grid).forEach((b) => { const on = b.dataset.id === selectedId; b.classList.toggle('is-selected', on); b.setAttribute('aria-pressed', String(on)); });
    updateHint();
  }
  function deleteLesson(id) {
    const plan = getPlan(currentClass);
    const l = plan.find((x) => x.id === id);
    if (!l) return;
    plans[currentClass] = plan.filter((x) => x.id !== id);
    savePlan();
    selectedId = null;
    renderGrid();
    if (currentClass === '3B') renderToday();
    toast(info(l).short + ' retiré du ' + DAYS[l.d].toLowerCase());
  }

  grid.addEventListener('click', (e) => {
    if (dragState && dragState.moved) return;
    const lesson = e.target.closest('.lesson');
    const slot = e.target.closest('.slot');
    if (!slot) return;
    const d = +slot.dataset.d, h = +slot.dataset.h;
    if (lesson) {
      if (selectedId && selectedId !== lesson.dataset.id) { moveLesson(selectedId, d, h); return; }
      selectLesson(lesson.dataset.id);
      return;
    }
    if (selectedId) { moveLesson(selectedId, d, h); return; }
    openEditor(null, d, h);
  });
  grid.addEventListener('dblclick', (e) => {
    const lesson = e.target.closest('.lesson');
    if (!lesson) return;
    selectedId = lesson.dataset.id;
    openEditor(lesson.dataset.id);
  });
  grid.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && selectedId) { selectedId = null; renderGrid(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && e.target.closest('.lesson')) { e.preventDefault(); deleteLesson(selectedId); }
  });
  $('#plannerEdit').addEventListener('click', () => { if (selectedId) openEditor(selectedId); });
  $('#plannerDelete').addEventListener('click', () => { if (selectedId) deleteLesson(selectedId); });

  /* glisser-déposer à la souris (le toucher utilise la sélection) */
  let dragState = null;
  grid.addEventListener('pointerdown', (e) => {
    const lesson = e.target.closest('.lesson');
    if (!lesson || e.pointerType === 'touch' || e.button !== 0) return;
    dragState = { id: lesson.dataset.id, el: lesson, x: e.clientX, y: e.clientY, moved: false, ghost: null, over: null };
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    if (!dragState.moved) {
      if (Math.hypot(e.clientX - dragState.x, e.clientY - dragState.y) < 6) return;
      dragState.moved = true;
      const r = dragState.el.getBoundingClientRect();
      const g = document.createElement('div');
      g.className = 'ghost';
      g.style.background = dragState.el.style.getPropertyValue('--c');
      g.style.color = dragState.el.style.getPropertyValue('--ink');
      g.style.width = r.width + 'px';
      g.style.height = r.height + 'px';
      g.innerHTML = dragState.el.innerHTML;
      document.body.appendChild(g);
      dragState.ghost = g;
      dragState.dx = e.clientX - r.left;
      dragState.dy = e.clientY - r.top;
      dragState.el.classList.add('is-dragging');
      document.body.style.cursor = 'grabbing';
    }
    dragState.ghost.style.left = (e.clientX - dragState.dx) + 'px';
    dragState.ghost.style.top = (e.clientY - dragState.dy) + 'px';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const slot = under && under.closest('#grid .slot');
    if (dragState.over && dragState.over !== slot) dragState.over.classList.remove('is-over', 'is-swap');
    if (slot) { slot.classList.add(slot.querySelector('.lesson:not(.is-dragging)') ? 'is-swap' : 'is-over'); }
    dragState.over = slot;
  });
  window.addEventListener('pointerup', () => {
    if (!dragState) return;
    const st = dragState;
    if (st.moved) {
      st.ghost.remove();
      st.el.classList.remove('is-dragging');
      document.body.style.cursor = '';
      if (st.over) {
        st.over.classList.remove('is-over', 'is-swap');
        moveLesson(st.id, +st.over.dataset.d, +st.over.dataset.h);
      }
      setTimeout(() => { dragState = null; }, 0);
    } else {
      dragState = null;
    }
  });

  /* ajout et modification d'un créneau : matière (ou nouvelle matière partagée), pause, note et couleur */
  function subjectOptions(selected) {
    const builtin = BUILTIN.map((k) => '<option value="' + k + '"' + (selected === k ? ' selected' : '') + '>' + SUBJECTS[k].name + '</option>').join('');
    const added = Object.keys(SUBJECTS).filter((k) => SUBJECTS[k].custom);
    return '<optgroup label="Matières">' + builtin + '</optgroup>' +
      (added.length ? '<optgroup label="Ajoutées par les utilisateurs">' + added.map((k) => '<option value="' + k + '"' + (selected === k ? ' selected' : '') + '>' + esc(SUBJECTS[k].name) + (SUBJECTS[k].by ? ' — ' + esc(SUBJECTS[k].by) : '') + '</option>').join('') + '</optgroup>' : '');
  }
  function openEditor(id, d0, h0) {
    const l = id ? getPlan(currentClass).find((x) => x.id === id) : null;
    const d = l ? l.d : d0, h = l ? l.h : h0;
    const opts = subjectOptions(l ? l.s : '') +
      '<optgroup label="Autres">' +
      '<option value="pause"' + (l && l.s === 'pause' ? ' selected' : '') + '>Pause déjeuner</option>' +
      (l && l.s === 'custom' ? '<option value="custom" selected>' + esc(l.name || 'Matière libre') + '</option>' : '') +
      '<option value="__new">+ Nouvelle matière…</option></optgroup>';
    const start = l ? info(l) : null;
    let color = start ? start.color : '';
    let colorTouched = !!(l && l.color);
    openModal(
      '<h2 id="modalTitle">' + (l ? 'Modifier le créneau' : 'Ajouter un créneau') + '</h2><p class="muted">' + DAYS[d] + ' · ' + hh(h) + ' – ' + hh(h + 1) + ' · classe ' + classLabel() + '</p>' +
      '<form class="form editor" id="lessonForm" novalidate>' +
      '<div class="editor__preview" aria-hidden="true"><div class="lesson lesson--preview" id="edPreview"><strong></strong><small></small></div></div>' +
      '<div class="form__row"><div class="field"><label for="edSubject">Matière</label><select id="edSubject"><option value="">Choisir…</option>' + opts + '</select><p class="field__err" id="edSubjectErr"></p></div>' +
      '<div class="field"><label for="edName">Nom affiché <span class="opt">(facultatif)</span></label><input id="edName" type="text" maxlength="30" autocomplete="off" value="' + (l && l.name && l.s !== 'custom' ? esc(l.name) : '') + '"><p class="field__err" id="edNameErr"></p></div></div>' +
      '<div class="newsub" id="edNew" hidden><p class="newsub__title">Nouvelle matière <span>partagée avec tous les utilisateurs</span></p>' +
      '<div class="form__row"><div class="field"><label for="edNewName">Nom de la matière</label><input id="edNewName" type="text" maxlength="30" autocomplete="off" placeholder="Ex. : Robotique"><p class="field__err" id="edNewNameErr"></p></div>' +
      '<div class="field"><label for="edNewShort">Abréviation <span class="opt">(facultatif)</span></label><input id="edNewShort" type="text" maxlength="12" autocomplete="off" placeholder="Ex. : Robot"><p class="field__err" id="edNewShortErr"></p></div></div></div>' +
      '<div class="field"><label for="edNote">Note ou description <span class="opt">(facultatif)</span></label><textarea id="edNote" rows="2" maxlength="120" placeholder="Ex. : apporter la calculatrice, contrôle chapitre 4…">' + (l && l.note ? esc(l.note) : '') + '</textarea><p class="field__hint"><span id="edNoteCount">0</span>/120</p></div>' +
      '<fieldset class="field colors"><legend>Couleur</legend><div class="swatches" role="radiogroup" aria-label="Couleur du créneau">' +
      PALETTE.map((c, i) => '<button type="button" class="swatch" role="radio" aria-checked="false" data-color="' + c + '" style="--sw:' + c + '" aria-label="Couleur ' + (i + 1) + '"></button>').join('') +
      '<label class="swatch swatch--custom" title="Couleur personnalisée"><span class="sr-only">Couleur personnalisée</span><input type="color" id="edColor" value="' + (color || '#b6abff') + '"></label></div></fieldset>' +
      '<div class="editor__actions">' + (l ? '<button type="button" class="btn btn--danger" id="edDelete">Supprimer</button>' : '') +
      '<button class="btn btn--primary" type="submit">' + (l ? 'Enregistrer' : 'Ajouter au planning') + '</button></div></form>'
    );
    const subj = $('#edSubject'), name = $('#edName'), note = $('#edNote'), picker = $('#edColor');
    const newName = $('#edNewName'), newShort = $('#edNewShort');
    const baseFor = (v) => {
      if (v === 'pause') return PAUSE;
      if (v === '__new') return { name: newName.value.trim() || 'Nouvelle matière', short: newShort.value.trim() || newName.value.trim() || 'Nouvelle matière', color: null };
      if (v === 'custom' && l) return { name: l.name || 'Matière libre', short: l.name || 'Matière libre', color: l.color || PALETTE[8] };
      return SUBJECTS[v] || null;
    };
    function paint() {
      const v = subj.value;
      const b = baseFor(v);
      if (!colorTouched && b && b.color) color = b.color;
      if (!color) color = PALETTE[8];
      $('#edNew').hidden = v !== '__new';
      const pv = $('#edPreview');
      pv.classList.toggle('lesson--pause', v === 'pause');
      pv.style.setProperty('--c', color);
      pv.style.setProperty('--ink', inkFor(color));
      $('strong', pv).textContent = name.value.trim() || (b ? b.short : 'Choisissez une matière');
      $('small', pv).textContent = note.value.trim() ? '✎ ' + note.value.trim() : (TEACHERS[v] ? TEACHERS[v] + ' · ' + ROOMS[v] : '');
      $$('.swatch[data-color]').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.color.toLowerCase() === color.toLowerCase())));
      $('.swatch--custom').classList.toggle('is-on', !PALETTE.some((c) => c.toLowerCase() === color.toLowerCase()));
      $('.swatch--custom').style.setProperty('--sw', color);
      picker.value = /^#[0-9a-f]{6}$/i.test(color) ? color : '#b6abff';
      name.placeholder = b && v !== '__new' ? b.name : '';
      $('#edNoteCount').textContent = note.value.length;
    }
    subj.addEventListener('change', () => { paint(); if (subj.value === '__new') newName.focus(); });
    [name, note, newName, newShort].forEach((el) => el.addEventListener('input', paint));
    $('.swatches').addEventListener('click', (e) => {
      const s = e.target.closest('.swatch[data-color]');
      if (!s) return;
      color = s.dataset.color; colorTouched = true; paint();
    });
    $('.swatches').addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key) || !e.target.matches('.swatch[data-color]')) return;
      e.preventDefault();
      const all = $$('.swatch[data-color]');
      const i = all.indexOf(e.target);
      const n = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
      n.focus(); n.click();
    });
    picker.addEventListener('input', () => { color = picker.value; colorTouched = true; paint(); });
    paint();
    if (l) $('#edDelete').addEventListener('click', () => { closeModal(); deleteLesson(l.id); });
    $('#lessonForm').addEventListener('submit', (e) => {
      e.preventDefault();
      let v = subj.value;
      const nm = name.value.trim(), nt = note.value.trim(), nn = newName.value.trim(), ns = newShort.value.trim();
      const errs = {
        edSubject: !v ? 'Choisissez une matière, une pause ou « Nouvelle matière ».' : '',
        edNewName: v !== '__new' ? '' : nn.length < 2 ? 'Donnez un nom à la nouvelle matière (2 caractères minimum).' : subjectExists(nn) ? 'Cette matière existe déjà dans la liste.' : '',
        edNewShort: v === '__new' && ns && ns.length < 2 ? 'Abréviation trop courte.' : ''
      };
      let ok = true;
      Object.keys(errs).forEach((k) => {
        $('#' + k + 'Err').textContent = errs[k];
        $('#' + k).closest('.field').classList.toggle('is-invalid', !!errs[k]);
        $('#' + k).setAttribute('aria-invalid', String(!!errs[k]));
        if (errs[k]) ok = false;
      });
      if (!ok) { const f = $('#lessonForm [aria-invalid="true"]'); if (f) f.focus(); return; }
      let created = '';
      if (v === '__new') {
        v = addSubject(nn, ns || nn, color, currentUser ? currentUser.name : '');
        created = nn;
      }
      const entry = l || { id: currentClass + 'n' + Date.now(), d, h };
      entry.s = v;
      if (v !== 'custom') { if (nm) entry.name = nm; else delete entry.name; }
      if (nt) entry.note = nt; else delete entry.note;
      const b = v === 'pause' ? PAUSE : SUBJECTS[v] || null;
      if (!b || color.toLowerCase() !== b.color.toLowerCase()) entry.color = color; else delete entry.color;
      if (!l) getPlan(currentClass).push(entry);
      savePlan();
      selectedId = null;
      closeModal();
      renderGrid();
      if (currentClass === '3B') renderToday();
      if (created) renderBoard();
      const moved = $('.lesson[data-id="' + entry.id + '"]', grid);
      if (moved) moved.classList.add('is-dropped');
      toast(created ? 'Matière « ' + created + ' » ajoutée à la liste de tous les utilisateurs' : info(entry).short + (l ? ' modifié' : ' ajouté le ' + DAYS[d].toLowerCase() + ' à ' + h + ' h'));
    });
  }

  $$('.seg__btn').forEach((b) => b.addEventListener('click', () => {
    $$('.seg__btn').forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-checked', String(x === b)); });
    currentClass = b.dataset.class;
    selectedId = null;
    renderGrid();
  }));
  $('#plannerReset').addEventListener('click', () => {
    plans[currentClass] = buildDefault(currentClass);
    store.remove(planKey(currentClass));
    selectedId = null;
    renderGrid();
    if (currentClass === '3B') renderToday();
    toast('Emploi du temps réinitialisé');
  });
  $$('.days__btn').forEach((b) => b.addEventListener('click', () => {
    $$('.days__btn').forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-selected', String(x === b)); });
    grid.dataset.showDay = b.dataset.day;
  }));

  /* ---------- Rôles, notifications et bilans ---------- */
  const ACCOUNTS = 'pupitre-comptes';
  const accounts = () => { const a = store.get(ACCOUNTS, []); return Array.isArray(a) ? a : []; };
  let currentUser = null;
  const role = () => (currentUser ? currentUser.role : '');
  const isTeacher = () => role() === 'Enseignant';
  const isStudent = () => role() === 'Élève';
  const isParent = () => role() === 'Parent';
  const isStaff = () => role() === 'Direction' || role() === 'Vie scolaire';
  function myKids() {
    if (isStudent()) return currentUser.studentId ? [currentUser.studentId] : [];
    if (isParent()) return (currentUser.children || []).filter((id) => byId(id));
    return [];
  }
  let kidSel = null;
  const currentKid = () => { const k = myKids(); if (!k.includes(kidSel)) kidSel = k[0] || null; return kidSel; };
  /* un professeur est responsable d'une ou deux matières */
  const subjectsOf = (acc) => (acc.subjects && acc.subjects.length ? acc.subjects : acc.subject ? [acc.subject] : []).filter((s) => SUBJECTS[s]);
  const teacherSubjects = () => (currentUser ? subjectsOf(currentUser) : []);
  let teacherSubj = null;
  const teacherSubject = () => { const l = teacherSubjects(); if (!l.includes(teacherSubj)) teacherSubj = l[0] || 'math'; return teacherSubj; };
  function subjSeg() {
    const l = teacherSubjects();
    if (l.length < 2) return '';
    return '<div class="seg seg--subj" role="radiogroup" aria-label="Matière">' + l.map((s) => '<button type="button" class="seg__btn' + (s === teacherSubject() ? ' is-active' : '') + '" role="radio" aria-checked="' + (s === teacherSubject()) + '" data-tsubj="' + s + '"><span class="dot-c" style="background:' + SUBJECTS[s].color + '"></span>' + esc(SUBJECTS[s].name) + '</button>').join('') + '</div>';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tsubj]');
    if (!b) return;
    teacherSubj = b.dataset.tsubj;
    roll = {};
    query = '';
    renderRoleViews();
    const sec = b.closest('section');
    const nb = sec && $('[data-tsubj="' + teacherSubj + '"]', sec);
    if (nb) nb.focus();
  });
  let staffClass = '3B';
  let teacherClass = '3B';

  const NOTIFS = 'pupitre-notifs';
  const notifs = () => { const n = store.get(NOTIFS, []); return Array.isArray(n) ? n : []; };
  function notify(list) {
    if (!list.length) return;
    const all = notifs().concat(list.map((n, i) => Object.assign({ id: 'n' + Date.now().toString(36) + i, at: new Date().toISOString(), read: false }, n)));
    store.set(NOTIFS, all.slice(-400));
    renderBell();
  }
  const isActive = (a) => !a.status || a.status === 'active';
  const parentsOf = (sid) => accounts().filter((a) => isActive(a) && a.role === 'Parent' && (a.children || []).includes(sid));
  const studentAccounts = (sid) => accounts().filter((a) => isActive(a) && a.role === 'Élève' && a.studentId === sid);
  const staffAccounts = () => accounts().filter((a) => isActive(a) && (a.role === 'Direction' || a.role === 'Vie scolaire'));

  /* cloche des notifications */
  const bellBtn = $('#bellBtn'), bellPanel = $('#bellPanel');
  function myNotifs() { return currentUser ? notifs().filter((n) => n.to === currentUser.email).reverse() : []; }
  function renderBell() {
    if (!currentUser) return;
    const list = myNotifs();
    const unread = list.filter((n) => !n.read).length;
    const badge = $('#bellCount');
    badge.textContent = unread > 99 ? '99+' : unread;
    badge.hidden = !unread;
    bellBtn.setAttribute('aria-label', 'Notifications' + (unread ? ', ' + unread + ' non lue' + (unread > 1 ? 's' : '') : ''));
    $('#bellList').innerHTML = list.length ? list.slice(0, 30).map((n) =>
      '<li><button type="button" class="notif' + (n.read ? '' : ' is-unread') + '" data-notif="' + n.id + '"><span class="notif__kind notif__kind--' + n.kind + '" aria-hidden="true"></span><span><strong>' + esc(n.title) + '</strong><small>' + esc(n.body) + '</small><time>' + new Date(n.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</time></span></button></li>').join('')
      : '<li class="notif__empty">Aucune notification pour le moment.</li>';
  }
  function closeBell() { bellPanel.hidden = true; bellBtn.setAttribute('aria-expanded', 'false'); }
  bellBtn.addEventListener('click', () => {
    const open = bellPanel.hidden;
    bellPanel.hidden = !open;
    bellBtn.setAttribute('aria-expanded', String(open));
    if (open) renderBell();
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#bellMenu')) closeBell(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !bellPanel.hidden) { closeBell(); bellBtn.focus(); } });
  $('#bellReadAll').addEventListener('click', () => {
    store.set(NOTIFS, notifs().map((n) => (currentUser && n.to === currentUser.email ? Object.assign(n, { read: true }) : n)));
    renderBell();
  });
  $('#bellList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-notif]');
    if (!b) return;
    const all = notifs();
    const n = all.find((x) => x.id === b.dataset.notif);
    if (!n) return;
    n.read = true;
    store.set(NOTIFS, all);
    renderBell();
    closeBell();
    if (n.sid && byId(n.sid) && (n.kind === 'bilan' || isStudent() || isParent())) { if (isParent()) { kidSel = n.sid; renderRoleViews(); } if (n.kind === 'bilan') { openBilan(n.sid); return; } }
    const target = { appel: '#appel', note: '#notes', examen: '#devoirs', bilan: '#notes' }[n.kind];
    if (target) $(target).scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  /* bilan complet d'un élève (imprimable) */
  function openBilan(sid) {
    const st = byId(sid);
    const g = genAvg(sid);
    const [rank, n] = rankOf(sid);
    const att = attendanceOf(sid);
    const rows = subjectsOfClass(st.cls).map((s) => {
      const list = evals.filter((e) => e.cls === st.cls && e.s === s && e.results[sid] && typeof e.results[sid].value === 'number').sort((a, b) => a.date.localeCompare(b.date));
      const av = subjAvg(sid, s);
      const last = list[list.length - 1];
      return '<tr><th scope="row"><span class="dot-c" style="background:' + SUBJECTS[s].color + '"></span>' + esc(SUBJECTS[s].name) + '</th><td>' + list.length + '</td><td>' + (last ? fmt(last.results[sid].value, 1) : '—') + '</td><td><span class="avg ' + avgClass(av) + '">' + fmtAvg(av) + '</span></td></tr>';
    }).join('');
    const upcoming = evals.filter((e) => e.cls === st.cls && !examPassed(e)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 4);
    const remarks = evals.filter((e) => e.cls === st.cls && e.results[sid] && e.results[sid].comment).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
    const appr = g === null ? 'Pas encore de note ce trimestre.' : g >= 15 ? 'Excellent trimestre, travail régulier et rigoureux. Félicitations.' : g >= 12 ? 'Bon trimestre : continuez sur cette lancée.' : g >= 10 ? 'Résultats justes : un travail plus régulier permettra de progresser.' : 'Trimestre difficile : un accompagnement personnalisé est proposé.';
    openModal(
      '<div class="bilan" id="bilan">' +
      '<div class="profile__head"><span class="avatar" style="background:' + st.color + '">' + initials(st) + '</span><div><p class="kicker">Bilan complet · Trimestre 1</p><h2 id="modalTitle">' + esc(fullName(st)) + '</h2><p>' + CLASSES[st.cls] + ' · Collège Les Oliviers</p></div></div>' +
      '<div class="stats stats--4">' +
      '<div class="stat"><p>Moyenne générale</p><strong>' + fmtAvg(g) + '</strong></div>' +
      '<div class="stat"><p>Rang</p><strong>' + (rank || '—') + '<small>/' + n + '</small></strong></div>' +
      '<div class="stat"><p>Présence</p><strong>' + att.rate + '<small>%</small></strong></div>' +
      '<div class="stat"><p>Absences · retards</p><strong>' + att.a + ' · ' + att.l + '</strong></div></div>' +
      '<h3 class="bilan__h">Moyennes par matière</h3>' +
      '<div class="table-wrap"><table class="grades bilan__table"><thead><tr><th scope="col">Matière</th><th scope="col">Évaluations</th><th scope="col">Dernière note</th><th scope="col">Moyenne</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<h3 class="bilan__h">Prochains examens</h3>' +
      (upcoming.length ? '<ul class="mini-list">' + upcoming.map((e) => '<li><span class="tag" style="--c:' + SUBJECTS[e.s].color + '">' + esc(SUBJECTS[e.s].short) + '</span> ' + esc(e.title) + ' · ' + fmtDate(e.date) + ' à ' + e.time + '</li>').join('') + '</ul>' : '<p class="muted">Aucun examen programmé.</p>') +
      '<h3 class="bilan__h">Dernières remarques des professeurs</h3>' +
      (remarks.length ? '<ul class="mini-list">' + remarks.map((e) => '<li><strong>' + esc(SUBJECTS[e.s].short) + '</strong> · ' + esc(e.title) + ' : « ' + esc(e.results[sid].comment) + ' »</li>').join('') + '</ul>' : '<p class="muted">Aucune remarque.</p>') +
      '<p class="note-box"><strong>Appréciation générale :</strong> ' + appr + '</p>' +
      '<div class="editor__actions"><button type="button" class="btn btn--ghost" id="bilanPrint">Imprimer / PDF</button><button type="button" class="btn btn--primary" data-close>Fermer</button></div>' +
      '</div>'
    );
    $('#bilanPrint').addEventListener('click', () => { document.documentElement.classList.add('printing'); window.print(); setTimeout(() => document.documentElement.classList.remove('printing'), 500); });
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-bilan]'); if (b) openBilan(b.dataset.bilan); });

  /* onglets élèves pour les parents */
  function kidTabs() {
    const kids = myKids();
    if (!isParent() || kids.length < 2) return '';
    return '<div class="kids" role="tablist" aria-label="Mes enfants">' + kids.map((id) => { const s = byId(id); const on = id === currentKid(); return '<button type="button" role="tab" class="kid' + (on ? ' is-active' : '') + '" aria-selected="' + on + '" data-kid="' + id + '"><span class="avatar" style="background:' + s.color + '">' + initials(s) + '</span>' + esc(s.first) + ' <small>' + CLASSES[s.cls] + '</small></button>'; }).join('') + '</div>';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kid]');
    if (!b) return;
    const sec = b.closest('section');
    kidSel = b.dataset.kid;
    renderRoleViews();
    const t = sec && $('[data-kid="' + kidSel + '"]', sec);
    if (t) t.focus();
  });
  function classSeg(current, attr) {
    return '<div class="seg" role="radiogroup" aria-label="Classe">' + CLASS_IDS.map((c) => '<button type="button" class="seg__btn' + (c === current ? ' is-active' : '') + '" role="radio" aria-checked="' + (c === current) + '" ' + attr + '="' + c + '">' + CLASSES[c] + '</button>').join('') + '</div>';
  }
  function noKids() {
    return '<div class="card empty-card"><p><strong>Aucun élève n\'est lié à ce compte.</strong></p><p class="muted">Créez un compte en choisissant votre profil et l\'élève concerné.</p></div>';
  }
  function setHead(sec, title, lead) {
    $('#' + sec + 'Title').innerHTML = title;
    $('#' + sec + 'Lead').textContent = lead;
  }
  function animateBars(root) {
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.bar__col[data-h]', root).forEach((c) => { c.style.height = 'calc((100% - 50px) * ' + (c.dataset.h / 100) + ')'; })));
  }
  function barsHTML(items) {
    return items.map(([label, v, color, extra]) => '<div class="bar"' + (extra || '') + '><span class="bar__val">' + (v === null ? '—' : typeof v === 'number' && v % 1 ? fmt(v, 1) : v) + '</span><span class="bar__col" style="--c:' + color + '" data-h="' + ((v || 0) / (items.max || 20) * 100).toFixed(1) + '"></span><span class="bar__lab">' + esc(label) + '</span></div>').join('');
  }
  function histoHTML(avgs) {
    const buckets = [['< 8', 0, 8, 'var(--bad)'], ['8 – 10', 8, 10, 'var(--amber)'], ['10 – 13', 10, 13, 'var(--indigo)'], ['13 – 16', 13, 16, 'var(--indigo)'], ['≥ 16', 16, 21, 'var(--lime)']];
    const counts = buckets.map(([, lo, hi]) => avgs.filter((a) => a !== null && a >= lo && a < hi).length);
    const items = buckets.map(([l, , , c], i) => [l, counts[i], c]);
    items.max = Math.max(1, ...counts);
    return barsHTML(items);
  }

  /* ---------- Carnet de notes ---------- */
  const notesView = $('#notesView');
  let query = '';
  let gradeFilter = 'all';
  let sortKey = 'name';
  let sortDir = 1;
  function highlight(text) {
    if (!query) return esc(text);
    const i = norm(text).indexOf(norm(query));
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + query.length)) + '</mark>' + esc(text.slice(i + query.length));
  }
  function radarSVG(st, subs) {
    const cx = 150, cy = 150, r = 100, n = subs.length;
    const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v]; };
    let s = '<svg class="radar" viewBox="0 0 300 300" role="img" aria-label="Profil de ' + esc(fullName(st)) + ' par matière">';
    [.25, .5, .75, 1].forEach((k) => { s += '<polygon class="grid-poly" points="' + subs.map((_, i) => pt(i, k).join(',')).join(' ') + '"/>'; });
    subs.forEach((sub, i) => {
      const [x, y] = pt(i, 1);
      s += '<line class="axis" x1="' + cx + '" y1="' + cy + '" x2="' + x + '" y2="' + y + '"/>';
      const [tx, ty] = pt(i, 1.2);
      s += '<text x="' + tx.toFixed(1) + '" y="' + (ty + 4).toFixed(1) + '" text-anchor="middle">' + esc(SUBJECTS[sub].short) + '</text>';
    });
    s += '<polygon class="shape" points="' + subs.map((sub, i) => pt(i, (subjAvg(st.id, sub) || 0) / 20).map((v) => v.toFixed(1)).join(',')).join(' ') + '"/>';
    return s + '</svg>';
  }
  function gradeCell(r) {
    if (!r) return '<span class="chip-st chip-st--pending">—</span>';
    if (r.status === 'absent') return '<span class="chip-st chip-st--absent">Absent</span>';
    if (typeof r.value === 'number') return '<span class="grade-val' + (r.value < 10 ? ' is-low' : r.value >= 16 ? ' is-high' : '') + '">' + fmt(r.value, 1) + '<small>/20</small></span>';
    return '<span class="chip-st chip-st--pending">En attente</span>';
  }
  function renderStudentNotes() {
    const sid = currentKid();
    if (!sid) { notesView.innerHTML = noKids(); return; }
    const st = byId(sid);
    const subs = subjectsOfClass(st.cls);
    const g = genAvg(sid);
    const [rank, n] = rankOf(sid);
    const att = attendanceOf(sid);
    const nEval = evals.filter((e) => e.cls === st.cls && e.results[sid] && typeof e.results[sid].value === 'number').length;
    notesView.innerHTML = kidTabs() +
      '<div class="card report__head">' +
      '<div class="report__id"><span class="avatar avatar--lg" style="background:' + st.color + '">' + initials(st) + '</span><div><h3>' + esc(fullName(st)) + '</h3><p class="muted">' + CLASSES[st.cls] + ' · Trimestre 1</p></div></div>' +
      '<div class="report__stats">' +
      '<div><p>Moyenne générale</p><strong class="report__big" id="myAvg">' + fmtAvg(g) + '</strong></div>' +
      '<div><p>Rang</p><strong>' + (rank || '—') + '<small>/' + n + '</small></strong></div>' +
      '<div><p>Notes</p><strong>' + nEval + '</strong></div>' +
      '<div><p>Absences</p><strong>' + att.a + '</strong></div></div>' +
      '<button type="button" class="btn btn--primary" data-bilan="' + sid + '">Voir le bilan complet</button></div>' +
      '<div class="report__grid">' +
      '<article class="card chart-card"><h3>Profil par matière</h3>' + radarSVG(st, subs) + '</article>' +
      '<div class="subjects">' + subs.map((s) => {
        const list = evals.filter((e) => e.cls === st.cls && e.s === s && examPassed(e)).sort((a, b) => b.date.localeCompare(a.date));
        if (!list.length) return '';
        const av = subjAvg(sid, s);
        return '<article class="card subj" data-subject="' + s + '"><header><span class="tag" style="--c:' + SUBJECTS[s].color + '">' + esc(SUBJECTS[s].short) + '</span><h4>' + esc(SUBJECTS[s].name) + '</h4><span class="avg ' + avgClass(av) + '">' + fmtAvg(av) + '</span></header><ul>' +
          list.map((e) => { const r = e.results[sid]; return '<li><div class="subj__row"><span><strong>' + esc(e.title) + '</strong><small>' + fmtDate(e.date) + '</small></span>' + gradeCell(r) + '</div>' + (r && r.comment ? '<p class="subj__remark">« ' + esc(r.comment) + ' » <small>— ' + esc(e.by || '') + '</small></p>' : '') + '</li>'; }).join('') + '</ul></article>';
      }).join('') + '</div></div>';
  }

  /* vue enseignant : ses élèves appelés dans une seule liste, notes saisies par évaluation */
  const GROUPS = 'pupitre-groupes';
  const groupKey = (c) => teacherSubject() + ':' + c;
  function myGroup(c) { const g = (store.get(GROUPS, {})[currentUser.email]) || {}; return (g[groupKey(c)] || (teacherSubject() === teacherSubjects()[0] ? g[c] : null) || []).filter((id) => byId(id)); }
  function setGroup(c, ids, subj) { const g = store.get(GROUPS, {}); g[currentUser.email] = g[currentUser.email] || {}; g[currentUser.email][(subj || teacherSubject()) + ':' + c] = ids; store.set(GROUPS, g); }
  function renderTeacherNotes() {
    const s = teacherSubject();
    const c = teacherClass;
    const group = myGroup(c).map(byId).sort((a, b) => a.last.localeCompare(b.last, 'fr'));
    const evs = evals.filter((e) => e.cls === c && e.s === s).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const passed = evs.filter(examPassed);
    const avgs = group.map((st) => subjAvg(st.id, s));
    const classAvg = mean(avgs.filter((v) => v !== null));
    notesView.innerHTML =
      '<div class="toolbar"><div class="toolbar__left">' + subjSeg() + classSeg(c, 'data-tclass') + '</div>' +
      '<div class="toolbar__right"><span class="muted" id="groupCount">' + group.length + ' élève' + (group.length > 1 ? 's' : '') + ' dans ma liste</span>' +
      '<button type="button" class="btn btn--ghost btn--small" id="callStudents">Appeler des élèves</button>' +
      '<button type="button" class="btn btn--primary btn--small" id="newEvalNotes">+ Nouvelle évaluation</button></div></div>' +
      (group.length ? '<div class="notes__charts">' +
        '<article class="card chart-card"><div class="chart-card__head"><h3>' + esc(SUBJECTS[s].name) + ' · ' + CLASSES[c] + '</h3><p class="muted" id="classAvg">Moyenne de ma liste : ' + fmtAvg(classAvg) + ' / 20</p></div><div class="bars" id="evalBars">' + (() => { const items = passed.map((e) => [e.title.replace('Devoir de ', '').replace('Test : ', ''), mean(group.map((st) => e.results[st.id]).filter((r) => r && typeof r.value === 'number').map((r) => r.value)), SUBJECTS[s].color]); items.max = 20; return barsHTML(items); })() + '</div></article>' +
        '<article class="card chart-card"><div class="chart-card__head"><h3>Répartition des moyennes</h3><p class="muted">Élèves de ma liste</p></div><div class="histo" id="histo">' + histoHTML(avgs) + '</div></article></div>' +
        '<div class="card table-card"><div class="table-tools"><label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">Rechercher un élève</span><input type="search" id="studentSearch" placeholder="Rechercher un élève…  ( / )" autocomplete="off" value="' + esc(query) + '"></label><p class="muted table-count">Touchez une note pour la saisir · « abs » pour une absence</p></div>' +
        '<div class="table-wrap" tabindex="0" aria-label="Notes de ma liste, défilable"><table class="grades" id="grades"><caption class="sr-only">Notes de ' + esc(SUBJECTS[s].name) + ', ' + CLASSES[c] + '</caption><thead><tr><th scope="col">Élève</th>' +
        passed.map((e) => '<th scope="col" title="' + esc(e.title) + '">' + esc(e.title.replace('Devoir de ', '').replace('Test : ', '')) + '<small class="th-date">' + fmtDate(e.date, { day: 'numeric', month: 'short' }) + '</small></th>').join('') +
        '<th scope="col">Moyenne</th><th scope="col"><span class="sr-only">Retirer</span></th></tr></thead><tbody id="gradesBody">' +
        group.filter((st) => !query || norm(fullName(st)).includes(norm(query))).map((st) => {
          const av = subjAvg(st.id, s);
          return '<tr data-student="' + st.id + '"><td><button type="button" class="student" data-bilan="' + st.id + '"><span class="avatar" style="background:' + st.color + '">' + initials(st) + '</span><span>' + highlight(fullName(st)) + '</span></button></td>' +
            passed.map((e) => { const r = e.results[st.id]; const txt = r && r.status === 'absent' ? 'abs' : r && typeof r.value === 'number' ? fmt(r.value, 1) : '—'; return '<td><button type="button" class="grade' + (r && typeof r.value === 'number' ? (r.value < 10 ? ' is-low' : r.value >= 16 ? ' is-high' : '') : '') + '" data-eval="' + e.id + '" aria-label="Note de ' + esc(fullName(st)) + ', ' + esc(e.title) + ' : ' + txt + ', modifier">' + txt + '</button></td>'; }).join('') +
            '<td><span class="avg ' + avgClass(av) + '">' + fmtAvg(av) + '</span></td>' +
            '<td><button type="button" class="icon-btn icon-btn--sm" data-unlist="' + st.id + '" aria-label="Retirer ' + esc(fullName(st)) + ' de ma liste"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></td></tr>';
        }).join('') + '</tbody></table></div></div>'
        : '<div class="card empty-card"><p><strong>Aucun élève dans votre liste pour la ' + CLASSES[c] + '.</strong></p><p class="muted">Appelez les élèves de la classe pour les réunir ici et saisir leurs notes.</p><button type="button" class="btn btn--primary" data-call-empty>Appeler des élèves</button></div>');
    animateBars(notesView);
  }
  function openCallModal() {
    const c = teacherClass;
    const inGroup = new Set(myGroup(c));
    openModal('<h2 id="modalTitle">Appeler des élèves</h2><p class="muted">' + CLASSES[c] + ' · ils seront réunis dans votre liste de ' + esc(SUBJECTS[teacherSubject()].name) + '.</p>' +
      '<form class="form" id="callForm"><label class="check check--all"><input type="checkbox" id="callAll"> <span><strong>Toute la classe</strong></span></label>' +
      '<div class="call-list">' + classOf(c).sort((a, b) => a.last.localeCompare(b.last, 'fr')).map((st) => '<label class="call-item"><input type="checkbox" name="call" value="' + st.id + '"' + (inGroup.has(st.id) ? ' checked' : '') + '><span class="avatar" style="background:' + st.color + '">' + initials(st) + '</span><span>' + esc(fullName(st)) + '</span></label>').join('') + '</div>' +
      '<button class="btn btn--primary btn--block" type="submit">Enregistrer ma liste</button></form>');
    const boxes = $$('input[name="call"]');
    const all = $('#callAll');
    const sync = () => { all.checked = boxes.every((b) => b.checked); };
    sync();
    all.addEventListener('change', () => boxes.forEach((b) => { b.checked = all.checked; }));
    boxes.forEach((b) => b.addEventListener('change', sync));
    $('#callForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const ids = boxes.filter((b) => b.checked).map((b) => b.value);
      setGroup(c, ids);
      closeModal();
      renderTeacherNotes();
      toast(ids.length + ' élève' + (ids.length > 1 ? 's' : '') + ' dans votre liste de ' + CLASSES[c]);
    });
  }
  function startGradeEdit(btn) {
    const sid = btn.closest('tr').dataset.student;
    const e = evals.find((x) => x.id === btn.dataset.eval);
    const st = byId(sid);
    const r = e.results[sid];
    const input = document.createElement('input');
    input.className = 'grade-input';
    input.type = 'text';
    input.inputMode = 'decimal';
    input.value = r && r.status === 'absent' ? 'abs' : r && typeof r.value === 'number' ? fmt(r.value, 1) : '';
    input.setAttribute('aria-label', 'Note de ' + fullName(st) + ', ' + e.title + ', sur 20 (abs pour absent)');
    btn.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const refocus = () => { const nb = $('tr[data-student="' + sid + '"] [data-eval="' + e.id + '"]'); if (nb) { nb.focus(); return nb; } return null; };
    const finish = (commit) => {
      if (done) return;
      if (commit) {
        const raw = input.value.trim().toLowerCase().replace(',', '.');
        let next;
        if (raw === 'abs' || raw === 'a') next = { status: 'absent', comment: (r && r.comment) || '' };
        else if (raw === '' || raw === '—') next = null;
        else {
          const v = Number(raw);
          if (!isFinite(v) || v < 0 || v > 20 || Math.round(v * 100) !== v * 100) {
            input.classList.add('is-invalid');
            input.setAttribute('aria-invalid', 'true');
            toast('Note invalide : entrez un nombre entre 0 et 20, ou « abs »', true);
            input.focus();
            return;
          }
          next = { status: 'present', value: v, comment: (r && r.comment) || '' };
        }
        done = true;
        const before = JSON.stringify(r || null);
        if (next) e.results[sid] = next; else delete e.results[sid];
        saveEvals();
        renderTeacherNotes();
        const nb = refocus();
        if (nb) nb.classList.add('is-flash');
        if (before !== JSON.stringify(next)) {
          if (next && typeof next.value === 'number') publishGrade(e, sid);
          toast('Note enregistrée : ' + st.first + ', ' + (next ? (next.status === 'absent' ? 'absent' : fmt(next.value, 1) + '/20') : 'effacée'));
        }
      } else { done = true; renderTeacherNotes(); refocus(); }
    };
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(false); }
    });
    input.addEventListener('blur', () => { if (!done && !input.classList.contains('is-invalid')) finish(true); else if (!done) finish(false); });
  }
  function publishGrade(e, sid) {
    const st = byId(sid);
    const r = e.results[sid];
    const body = SUBJECTS[e.s].name + ' · ' + e.title + ' : ' + fmt(r.value, 1) + '/20' + (r.comment ? ' — « ' + r.comment + ' »' : '');
    notify(studentAccounts(sid).map((a) => ({ to: a.email, kind: 'note', sid, title: 'Nouvelle note publiée', body }))
      .concat(parentsOf(sid).map((a) => ({ to: a.email, kind: 'note', sid, title: 'Nouvelle note pour ' + st.first, body }))));
  }

  /* vue direction : toutes les moyennes d'une classe */
  function staffRows() {
    let list = classOf(staffClass).filter((st) => !query || norm(fullName(st)).includes(norm(query)));
    if (gradeFilter === 'top') list = list.filter((st) => (genAvg(st.id) || 0) >= 15);
    if (gradeFilter === 'help') list = list.filter((st) => genAvg(st.id) !== null && genAvg(st.id) < 10);
    list.sort((a, b) => {
      if (sortKey === 'name') return (a.last + a.first).localeCompare(b.last + b.first, 'fr') * sortDir;
      const va = sortKey === 'avg' ? genAvg(a.id) : subjAvg(a.id, sortKey), vb = sortKey === 'avg' ? genAvg(b.id) : subjAvg(b.id, sortKey);
      return ((va === null ? -1 : va) - (vb === null ? -1 : vb)) * sortDir;
    });
    return list;
  }
  function renderStaffNotes() {
    const c = staffClass;
    const subs = subjectsOfClass(c).filter((s) => evals.some((e) => e.cls === c && e.s === s && Object.values(e.results).some((r) => typeof r.value === 'number')));
    const studs = classOf(c);
    const list = staffRows();
    const cols = [['name', 'Élève']].concat(subs.map((s) => [s, SUBJECTS[s].short]), [['avg', 'Moyenne']]);
    const subjectAvgs = subs.map((s) => [SUBJECTS[s].short, mean(studs.map((st) => subjAvg(st.id, s)).filter((v) => v !== null)), SUBJECTS[s].color, ' data-subject="' + s + '"']);
    subjectAvgs.max = 20;
    const classAvg = mean(studs.map((st) => genAvg(st.id)).filter((v) => v !== null));
    notesView.innerHTML =
      '<div class="toolbar">' + classSeg(c, 'data-sclass') + '<div class="toolbar__right"><button type="button" class="btn btn--primary btn--small" id="sendBilans">Envoyer les bilans</button></div></div>' +
      '<div class="notes__charts"><article class="card chart-card"><div class="chart-card__head"><h3>Moyenne par matière</h3><p class="muted" id="classAvg">' + CLASSES[c] + ' : ' + fmtAvg(classAvg) + ' / 20</p></div><div class="bars" id="subjectBars" role="img" aria-label="Moyenne de la classe par matière">' + barsHTML(subjectAvgs) + '</div></article>' +
      '<article class="card chart-card"><div class="chart-card__head"><h3>Répartition des moyennes</h3><p class="muted">Nombre d\'élèves par tranche</p></div><div class="histo" id="histo" role="img" aria-label="Répartition des moyennes">' + histoHTML(studs.map((st) => genAvg(st.id))) + '</div></article></div>' +
      '<div class="card table-card"><div class="table-tools"><label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">Rechercher un élève</span><input type="search" id="studentSearch" placeholder="Rechercher un élève…  ( / )" autocomplete="off" value="' + esc(query) + '"></label>' +
      '<div class="chips" role="group" aria-label="Filtrer les élèves">' + [['all', 'Tous'], ['top', 'Excellence ≥ 15'], ['help', 'À accompagner < 10']].map(([k, l]) => '<button type="button" class="chip' + (gradeFilter === k ? ' is-active' : '') + '" data-filter="' + k + '" aria-pressed="' + (gradeFilter === k) + '">' + l + '</button>').join('') + '</div>' +
      '<p class="muted table-count" id="studentCount" aria-live="polite">' + list.length + ' élève' + (list.length > 1 ? 's' : '') + ' sur ' + studs.length + '</p></div>' +
      (list.length ? '<div class="table-wrap" tabindex="0" aria-label="Tableau des moyennes, défilable"><table class="grades" id="grades"><caption class="sr-only">Moyennes de la ' + CLASSES[c] + '</caption><thead><tr>' +
        cols.map(([k, l]) => '<th scope="col" aria-sort="' + (sortKey === k ? (sortDir === 1 ? 'ascending' : 'descending') : 'none') + '"><button type="button" data-sort="' + k + '">' + esc(l) + '</button></th>').join('') + '</tr></thead><tbody id="gradesBody">' +
        list.map((st) => { const g = genAvg(st.id); return '<tr data-student="' + st.id + '"><td><button type="button" class="student" data-bilan="' + st.id + '"><span class="avatar" style="background:' + st.color + '">' + initials(st) + '</span><span>' + highlight(fullName(st)) + '</span></button></td>' + subs.map((s) => { const v = subjAvg(st.id, s); return '<td><span class="grade-val' + (v === null ? '' : v < 10 ? ' is-low' : v >= 16 ? ' is-high' : '') + '">' + fmtAvg(v, 1) + '</span></td>'; }).join('') + '<td><span class="avg ' + avgClass(g) + '">' + fmtAvg(g) + '</span></td></tr>'; }).join('') +
        '</tbody></table></div>'
        : '<div class="empty" id="gradesEmpty"><p>Aucun élève ne correspond à cette recherche.</p><button type="button" class="btn btn--small btn--ghost" id="gradesReset">Effacer les filtres</button></div>') + '</div>';
    animateBars(notesView);
  }
  function renderNotes() {
    if (!currentUser) return;
    if (isTeacher()) { setHead('notes', 'Vos élèves, <em>vos notes</em>, au même endroit.', 'Appelez vos élèves dans une seule liste, saisissez les notes de chaque évaluation : les moyennes et les bilans se calculent seuls.'); renderTeacherNotes(); }
    else if (isStaff()) { setHead('notes', 'Toutes les moyennes, <em>en direct</em>.', 'Moyennes par matière et générales de chaque classe. Touchez un élève pour ouvrir son bilan complet.'); renderStaffNotes(); }
    else if (isParent()) { setHead('notes', 'Les notes de vos enfants, <em>sans attendre</em>.', 'Chaque note publiée par un professeur apparaît ici avec sa remarque. Le bilan complet est disponible à tout moment.'); renderStudentNotes(); }
    else { setHead('notes', 'Mes notes, <em>toutes</em> au même endroit.', 'Vos notes, vos moyennes et les remarques de vos professeurs. Vous seul voyez ces résultats.'); renderStudentNotes(); }
  }
  notesView.addEventListener('click', (e) => {
    const t = e.target;
    const tc = t.closest('[data-tclass]'); if (tc) { teacherClass = tc.dataset.tclass; query = ''; renderTeacherNotes(); return; }
    const sc = t.closest('[data-sclass]'); if (sc) { staffClass = sc.dataset.sclass; query = ''; renderStaffNotes(); return; }
    if (t.closest('#callStudents') || t.closest('[data-call-empty]')) { openCallModal(); return; }
    if (t.closest('#newEvalNotes')) { openExamEditor(null, teacherClass); return; }
    const un = t.closest('[data-unlist]');
    if (un) { const st = byId(un.dataset.unlist); setGroup(teacherClass, myGroup(teacherClass).filter((id) => id !== st.id)); renderTeacherNotes(); toast(st.first + ' retiré de votre liste'); return; }
    const gb = t.closest('[data-eval]'); if (gb) { startGradeEdit(gb); return; }
    const so = t.closest('[data-sort]');
    if (so) { const k = so.dataset.sort; if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = k === 'name' ? 1 : -1; } renderStaffNotes(); const nb = $('[data-sort="' + k + '"]'); if (nb) nb.focus(); return; }
    const fi = t.closest('[data-filter]'); if (fi) { gradeFilter = fi.dataset.filter; renderStaffNotes(); return; }
    if (t.closest('#gradesReset')) { query = ''; gradeFilter = 'all'; renderStaffNotes(); $('#studentSearch').focus(); return; }
    if (t.closest('#sendBilans')) {
      const list = [];
      ROSTER.forEach((st) => {
        studentAccounts(st.id).forEach((a) => list.push({ to: a.email, kind: 'bilan', sid: st.id, title: 'Votre bilan du trimestre est disponible', body: 'Moyenne générale : ' + fmtAvg(genAvg(st.id)) + ' · ' + attendanceOf(st.id).a + ' absence(s)' }));
        parentsOf(st.id).forEach((a) => list.push({ to: a.email, kind: 'bilan', sid: st.id, title: 'Bilan de ' + st.first + ' disponible', body: 'Moyenne générale : ' + fmtAvg(genAvg(st.id)) + ' · ' + attendanceOf(st.id).a + ' absence(s)' }));
      });
      notify(list);
      toast(list.length ? 'Bilans envoyés : ' + list.length + ' élève(s) et parent(s) prévenus' : 'Aucun élève ni parent inscrit pour le moment');
    }
  });
  notesView.addEventListener('input', (e) => {
    if (e.target.id !== 'studentSearch') return;
    query = e.target.value.trim();
    const pos = e.target.selectionStart;
    if (isTeacher()) renderTeacherNotes(); else renderStaffNotes();
    const s = $('#studentSearch'); s.focus(); s.setSelectionRange(pos, pos);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || !modal.hidden || document.documentElement.classList.contains('locked')) return;
    const t = e.target;
    if (t.matches('input, textarea, select') || t.isContentEditable) return;
    const s = $('#studentSearch');
    if (!s) return;
    e.preventDefault();
    s.focus();
  });

  /* ---------- Appel ---------- */
  const STATE_LABEL = { p: 'Présent', a: 'Absent', l: 'En retard' };
  const NEXT = { p: 'a', a: 'l', l: 'p' };
  const rollView = $('#rollView');
  let roll = {};
  let rollLocked = false;
  let rollRecordId = null;
  function resetRoll() {
    roll = {};
    classOf(teacherClass).forEach((st) => { roll[st.id] = 'p'; });
    const existing = appels.find((r) => r.cls === teacherClass && r.s === teacherSubject() && r.date === todayISO() && r.byEmail === currentUser.email);
    rollRecordId = existing ? existing.id : null;
    rollLocked = !!existing;
    if (existing) Object.keys(existing.marks).forEach((k) => { roll[k] = existing.marks[k]; });
  }
  function renderTeacherRoll() {
    const c = teacherClass, s = teacherSubject();
    if (!Object.keys(roll).length || !classOf(c).every((st) => roll[st.id])) resetRoll();
    const rec = appels.find((r) => r.id === rollRecordId);
    rollView.innerHTML = '<div class="toolbar"><div class="toolbar__left">' + subjSeg() + classSeg(c, 'data-rclass') + '</div></div>' +
      '<div class="roll"><div class="card roll__board"><div class="roll__bar"><p class="roll__course"><strong>' + esc(SUBJECTS[s].name) + '</strong> · ' + CLASSES[c] + ' · ' + new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + '</p>' +
      '<div class="roll__actions"><button type="button" class="btn btn--small btn--ghost" id="rollAll">Tous présents</button><button type="button" class="btn btn--small btn--primary" id="rollSubmit">' + (rollLocked ? 'Modifier l\'appel' : 'Valider et envoyer') + '</button></div></div>' +
      '<ul class="roll__grid' + (rollLocked ? ' is-locked' : '') + '" id="rollGrid">' + classOf(c).slice().sort((a, b) => a.last.localeCompare(b.last, 'fr')).map((st) =>
        '<li><button type="button" class="pupil" data-pupil="' + st.id + '" data-state="' + roll[st.id] + '" aria-label="' + esc(fullName(st)) + ' : ' + STATE_LABEL[roll[st.id]] + '"><span class="avatar" style="background:' + st.color + '">' + initials(st) + '</span><span><span class="pupil__name">' + esc(fullName(st)) + '</span><span class="pupil__state">' + STATE_LABEL[roll[st.id]] + '</span></span></button></li>').join('') + '</ul></div>' +
      '<aside class="card roll__summary" aria-labelledby="rollSumTitle"><h3 id="rollSumTitle">Bilan de la séance</h3><div class="donut" id="rollDonut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="donut__bg" cx="60" cy="60" r="48"/><circle class="donut__seg donut__seg--p" cx="60" cy="60" r="48"/><circle class="donut__seg donut__seg--l" cx="60" cy="60" r="48"/><circle class="donut__seg donut__seg--a" cx="60" cy="60" r="48"/></svg><p class="donut__center"><strong id="rollRate">100</strong><span>% présents</span></p></div>' +
      '<ul class="legend"><li><span class="sw sw--p"></span> Présents <strong id="cntP">0</strong></li><li><span class="sw sw--l"></span> En retard <strong id="cntL">0</strong></li><li><span class="sw sw--a"></span> Absents <strong id="cntA">0</strong></li></ul>' +
      '<p class="roll__status' + (rollLocked ? ' is-done' : '') + '" id="rollStatus" aria-live="polite">' + (rollLocked && rec ? 'Envoyé à ' + rec.sentTo + ' · ' + rec.at.slice(11, 16) : 'Appel non validé') + '</p>' +
      '<p class="roll__hint muted">À la validation, la direction reçoit toute la classe et chaque parent reçoit la présence de son enfant.</p></aside></div>';
    updateRollSummary();
  }
  function updateRollSummary() {
    const vals = Object.values(roll);
    const p = vals.filter((v) => v === 'p').length, l = vals.filter((v) => v === 'l').length, a = vals.filter((v) => v === 'a').length;
    $('#cntP').textContent = p; $('#cntL').textContent = l; $('#cntA').textContent = a;
    $('#rollRate').textContent = Math.round((p + l) / vals.length * 100);
    const C = 2 * Math.PI * 48;
    let offset = 0;
    [['p', p], ['l', l], ['a', a]].forEach(([k, n]) => {
      const len = n / vals.length * C;
      const el = $('.donut__seg--' + k);
      el.style.strokeDasharray = len + ' ' + (C - len);
      el.style.strokeDashoffset = String(-offset);
      offset += len;
    });
  }
  function submitRoll() {
    const c = teacherClass, s = teacherSubject();
    const marks = {};
    Object.keys(roll).forEach((k) => { if (roll[k] !== 'p') marks[k] = roll[k]; });
    const iso = todayISO(), time = nowHM();
    let rec = appels.find((r) => r.id === rollRecordId);
    const isUpdate = !!rec;
    if (!rec) { rec = { id: 'r' + Date.now().toString(36), cls: c, s, date: iso, time, by: currentUser.name, byEmail: currentUser.email }; appels.push(rec); }
    rec.marks = marks;
    rec.at = iso + 'T' + time;
    const list = [];
    const parentsNotified = new Set();
    classOf(c).forEach((st) => {
      const state = STATE_LABEL[roll[st.id]];
      parentsOf(st.id).forEach((a) => { parentsNotified.add(a.email); list.push({ to: a.email, kind: 'appel', sid: st.id, title: st.first + ' : ' + state.toLowerCase() + (isUpdate ? ' (appel modifié)' : ''), body: SUBJECTS[s].name + ' · ' + CLASSES[c] + ' · ' + fmtDate(iso) + ' à ' + time }); });
      studentAccounts(st.id).forEach((a) => list.push({ to: a.email, kind: 'appel', sid: st.id, title: 'Présence enregistrée : ' + state.toLowerCase(), body: SUBJECTS[s].name + ' · ' + fmtDate(iso) + ' à ' + time }));
    });
    const a = Object.values(marks).filter((v) => v === 'a').length, l = Object.values(marks).filter((v) => v === 'l').length;
    const absentNames = classOf(c).filter((st) => marks[st.id] === 'a').map((st) => st.first + ' ' + st.last);
    staffAccounts().forEach((acc) => list.push({ to: acc.email, kind: 'appel', title: 'Appel ' + CLASSES[c] + ' · ' + SUBJECTS[s].short + ' : ' + a + ' absent' + (a > 1 ? 's' : '') + ', ' + l + ' retard' + (l > 1 ? 's' : ''), body: (absentNames.length ? 'Absents : ' + absentNames.join(', ') : 'Classe complète') + ' — ' + currentUser.name }));
    rec.sentTo = 'la direction et ' + parentsNotified.size + ' parent' + (parentsNotified.size > 1 ? 's' : '');
    saveAppels();
    notify(list);
    rollRecordId = rec.id;
    rollLocked = true;
    renderTeacherRoll();
    toast('Appel envoyé à ' + rec.sentTo);
  }
  function renderStaffRoll() {
    const c = staffClass;
    const recs = appels.filter((r) => r.cls === c).sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time));
    const studs = classOf(c);
    const totalSeats = recs.length * studs.length;
    const a = recs.reduce((t, r) => t + Object.values(r.marks).filter((v) => v === 'a').length, 0);
    const l = recs.reduce((t, r) => t + Object.values(r.marks).filter((v) => v === 'l').length, 0);
    const most = studs.map((st) => [st, recs.filter((r) => r.marks[st.id] === 'a').length, recs.filter((r) => r.marks[st.id] === 'l').length]).filter((x) => x[1] + x[2] > 0).sort((x, y) => y[1] - x[1] || y[2] - x[2]).slice(0, 5);
    rollView.innerHTML = '<div class="toolbar">' + classSeg(c, 'data-srclass') + '</div>' +
      '<div class="kpi-row"><div class="card mini-kpi"><p>Séances</p><strong id="stSessions">' + recs.length + '</strong></div><div class="card mini-kpi"><p>Taux de présence</p><strong>' + (totalSeats ? Math.round((totalSeats - a) / totalSeats * 1000) / 10 : 100).toLocaleString('fr-FR') + '<small>%</small></strong></div><div class="card mini-kpi"><p>Absences</p><strong id="stAbs">' + a + '</strong></div><div class="card mini-kpi"><p>Retards</p><strong>' + l + '</strong></div></div>' +
      '<div class="roll"><div class="card roll__board"><h3 class="card__h">Toutes les séances</h3><ul class="sessions" id="sessions">' + recs.slice(0, 14).map((r) => {
        const abs = studs.filter((st) => r.marks[st.id] === 'a'), late = studs.filter((st) => r.marks[st.id] === 'l');
        return '<li class="session" data-session="' + r.id + '"><div class="session__when"><strong>' + fmtDate(r.date) + '</strong><small>' + r.time + '</small></div><div class="session__what"><span class="tag" style="--c:' + SUBJECTS[r.s].color + '">' + esc(SUBJECTS[r.s].short) + '</span><small>' + esc(r.by || '') + '</small></div><div class="session__who">' +
          (abs.length || late.length ? abs.map((st) => '<span class="chip-st chip-st--absent">' + esc(fullName(st)) + '</span>').join('') + late.map((st) => '<span class="chip-st chip-st--late">' + esc(fullName(st)) + ' · retard</span>').join('') : '<span class="chip-st chip-st--ok">Classe complète</span>') + '</div></li>';
      }).join('') + '</ul></div>' +
      '<aside class="card roll__summary"><h3>Élèves les plus absents</h3>' + (most.length ? '<ol class="rank-list">' + most.map(([st, na, nl]) => '<li><button type="button" class="student" data-bilan="' + st.id + '"><span class="avatar" style="background:' + st.color + '">' + initials(st) + '</span><span>' + esc(fullName(st)) + '</span></button><span class="muted">' + na + ' abs. · ' + nl + ' ret.</span></li>').join('') + '</ol>' : '<p class="muted">Aucune absence.</p>') + '</aside></div>';
  }
  function renderFamilyRoll() {
    const sid = currentKid();
    if (!sid) { rollView.innerHTML = noKids(); return; }
    const st = byId(sid);
    const att = attendanceOf(sid);
    rollView.innerHTML = kidTabs() +
      '<div class="kpi-row"><div class="card mini-kpi"><p>Taux de présence</p><strong id="famRate">' + att.rate + '<small>%</small></strong></div><div class="card mini-kpi"><p>Présent</p><strong>' + att.p + '</strong></div><div class="card mini-kpi"><p>Absences</p><strong id="famAbs">' + att.a + '</strong></div><div class="card mini-kpi"><p>Retards</p><strong>' + att.l + '</strong></div></div>' +
      '<div class="card roll__board"><div class="roll__bar"><h3 class="card__h">Présence de ' + esc(st.first) + ', cours par cours</h3><button type="button" class="btn btn--primary btn--small" data-bilan="' + sid + '">Bilan complet</button></div><ul class="sessions" id="famSessions">' +
      att.recs.slice(0, 14).map((r) => { const m = r.marks[sid] || 'p'; return '<li class="session"><div class="session__when"><strong>' + fmtDate(r.date) + '</strong><small>' + r.time + '</small></div><div class="session__what"><span class="tag" style="--c:' + SUBJECTS[r.s].color + '">' + esc(SUBJECTS[r.s].short) + '</span><small>' + esc(r.by || '') + '</small></div><div class="session__who"><span class="chip-st chip-st--' + { p: 'ok', a: 'absent', l: 'late' }[m] + '">' + STATE_LABEL[m] + '</span></div></li>'; }).join('') + '</ul></div>';
  }
  function renderRollView() {
    if (!currentUser) return;
    if (isTeacher()) { setHead('appel', 'L\'appel en <em>dix secondes</em>, pas en dix minutes.', 'Touchez un élève pour passer de présent à absent puis en retard. À la validation, la direction et chaque parent sont prévenus.'); renderTeacherRoll(); }
    else if (isStaff()) { setHead('appel', 'Toutes les présences, <em>en temps réel</em>.', 'Chaque appel validé par un professeur arrive ici : absences, retards et élèves à suivre, classe par classe.'); renderStaffRoll(); }
    else if (isParent()) { setHead('appel', 'La présence de vos enfants, <em>à chaque cours</em>.', 'Vous recevez une notification dès que le professeur valide l\'appel. Vous ne voyez que vos enfants.'); renderFamilyRoll(); }
    else { setHead('appel', 'Ma présence, <em>cours par cours</em>.', 'Toutes vos présences, absences et retards du trimestre.'); renderFamilyRoll(); }
  }
  rollView.addEventListener('click', (e) => {
    const t = e.target;
    const rc = t.closest('[data-rclass]'); if (rc) { teacherClass = rc.dataset.rclass; roll = {}; renderTeacherRoll(); return; }
    const sc = t.closest('[data-srclass]'); if (sc) { staffClass = sc.dataset.srclass; renderStaffRoll(); return; }
    const b = t.closest('[data-pupil]');
    if (b) {
      if (rollLocked) { toast('Appel validé : touchez « Modifier l\'appel » pour le changer', true); return; }
      const id = b.dataset.pupil;
      roll[id] = NEXT[roll[id]];
      b.dataset.state = roll[id];
      $('.pupil__state', b).textContent = STATE_LABEL[roll[id]];
      b.setAttribute('aria-label', fullName(byId(id)) + ' : ' + STATE_LABEL[roll[id]]);
      b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop');
      updateRollSummary();
      return;
    }
    if (t.closest('#rollAll')) {
      if (rollLocked) { toast('Appel validé : touchez « Modifier l\'appel » pour le changer', true); return; }
      Object.keys(roll).forEach((k) => { roll[k] = 'p'; });
      renderTeacherRoll();
      toast('Tous les élèves sont marqués présents');
      return;
    }
    if (t.closest('#rollSubmit')) {
      if (rollLocked) { rollLocked = false; renderTeacherRoll(); $('#rollStatus').textContent = 'Appel en cours de modification'; $('#rollSubmit').focus(); return; }
      submitRoll();
      $('#rollSubmit').focus();
    }
  });

  /* ---------- Devoirs ---------- */
  const COLS = { todo: 'À faire', doing: 'En cours', done: 'Rendu' };
  const PROGRESS = { todo: 0, doing: 55, done: 100 };
  function defaultTasks() {
    return [
      { id: 't1', s: 'math', title: 'Exercices 12 à 18 : théorème de Thalès', due: addDays(1), col: 'todo' },
      { id: 't2', s: 'fr', title: 'Rédaction : portrait d\'un personnage', due: addDays(4), col: 'todo' },
      { id: 't3', s: 'svt', title: 'Schéma légendé de la cellule', due: addDays(2), col: 'doing' },
      { id: 't4', s: 'en', title: 'Vocabulary quiz : the city', due: addDays(3), col: 'todo' },
      { id: 't5', s: 'hg', title: 'Fiche de révision : la Méditerranée', due: addDays(6), col: 'doing' },
      { id: 't6', s: 'phy', title: 'Compte rendu du TP circuits', due: addDays(-1), col: 'done' },
      { id: 't7', s: 'ar', title: 'Lecture et résumé du chapitre 3', due: addDays(5), col: 'todo' },
      { id: 't8', s: 'math', title: 'Devoir maison n°3 : fonctions', due: addDays(-2), col: 'done' }
    ];
  }
  let tasks = store.get('pupitre-devoirs', null) || defaultTasks();
  let hwFilter = 'all';
  const saveTasks = () => store.set('pupitre-devoirs', tasks);
  function dueLabel(iso) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const d = new Date(iso + 'T00:00:00');
    const diff = Math.round((d - today) / 86400000);
    if (diff === 0) return ['Aujourd\'hui', true];
    if (diff === 1) return ['Demain', true];
    if (diff < 0) return ['Le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), false];
    return [d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }), false];
  }
  function renderFilters() {
    const used = Array.from(new Set(tasks.map((t) => t.s)));
    if (hwFilter !== 'all' && !used.includes(hwFilter)) hwFilter = 'all';
    $('#hwFilters').innerHTML = '<button type="button" class="chip' + (hwFilter === 'all' ? ' is-active' : '') + '" data-hw="all" aria-pressed="' + (hwFilter === 'all') + '">Toutes</button>' +
      used.map((s) => '<button type="button" class="chip' + (hwFilter === s ? ' is-active' : '') + '" data-hw="' + s + '" aria-pressed="' + (hwFilter === s) + '">' + SUBJECTS[s].short + '</button>').join('');
  }
  function renderBoard(newId) {
    renderFilters();
    Object.keys(COLS).forEach((c) => {
      const list = $('[data-list="' + c + '"]');
      const items = tasks.filter((t) => t.col === c && (hwFilter === 'all' || t.s === hwFilter));
      list.innerHTML = items.length ? items.map((t) => {
        const [label, soon] = dueLabel(t.due);
        const others = Object.keys(COLS).filter((k) => k !== c);
        return '<li class="task' + (t.id === newId ? ' is-new' : '') + '" data-task="' + t.id + '">' +
          '<div class="task__top"><span class="tag" style="--c:' + SUBJECTS[t.s].color + '">' + SUBJECTS[t.s].short + '</span>' +
          '<button type="button" class="move-btn" data-move="' + t.id + '" aria-haspopup="true" aria-expanded="false" aria-label="Déplacer « ' + esc(t.title) + ' »">Déplacer</button></div>' +
          '<p class="task__title">' + esc(t.title) + '</p>' +
          '<div class="task__meta"><span class="task__due' + (soon && c !== 'done' ? ' is-soon' : '') + '">' + label + '</span><span>' + (TEACHERS[t.s] || '') + '</span></div>' +
          '<div class="task__progress"><span style="width:' + PROGRESS[c] + '%"></span></div>' +
          '<div class="move-menu" role="menu" hidden>' + others.map((k) => '<button type="button" role="menuitem" data-to="' + k + '">→ ' + COLS[k] + '</button>').join('') + '</div>' +
          '</li>';
      }).join('') : '<li class="col__empty">Aucun devoir ici</li>';
      $('[data-count="' + c + '"]').textContent = items.length;
    });
  }
  function moveTask(id, col, beforeId) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    const changed = t.col !== col;
    tasks = tasks.filter((x) => x.id !== id);
    t.col = col;
    const idx = beforeId ? tasks.findIndex((x) => x.id === beforeId) : -1;
    if (idx >= 0) tasks.splice(idx, 0, t); else tasks.push(t);
    saveTasks();
    renderBoard(id);
    if (changed) toast('« ' + t.title + ' » → ' + COLS[col]);
  }
  const board = $('#board');
  function closeMenus(except) {
    $$('.move-menu', board).forEach((m) => { if (m !== except) { m.hidden = true; const b = m.closest('.task').querySelector('.move-btn'); if (b) b.setAttribute('aria-expanded', 'false'); } });
  }
  board.addEventListener('click', (e) => {
    const mv = e.target.closest('[data-move]');
    if (mv) {
      const menu = mv.closest('.task').querySelector('.move-menu');
      const open = menu.hidden;
      closeMenus(menu);
      menu.hidden = !open;
      mv.setAttribute('aria-expanded', String(open));
      if (open) menu.querySelector('button').focus();
      return;
    }
    const to = e.target.closest('[data-to]');
    if (to) { const id = to.closest('.task').dataset.task; moveTask(id, to.dataset.to); const b = $('[data-move="' + id + '"]'); if (b) b.focus(); }
  });
  board.addEventListener('keydown', (e) => {
    const menu = e.target.closest('.move-menu');
    if (!menu) return;
    const items = $$('button', menu);
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); menu.hidden = true; const b = menu.closest('.task').querySelector('.move-btn'); b.setAttribute('aria-expanded', 'false'); b.focus(); }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.task')) closeMenus(null); });
  $('#hwFilters').addEventListener('click', (e) => {
    const c = e.target.closest('[data-hw]');
    if (!c) return;
    hwFilter = c.dataset.hw;
    renderBoard();
  });

  let taskDrag = null;
  board.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.task');
    if (!card || e.pointerType === 'touch' || e.button !== 0 || e.target.closest('button')) return;
    taskDrag = { id: card.dataset.task, el: card, x: e.clientX, y: e.clientY, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!taskDrag) return;
    if (!taskDrag.moved) {
      if (Math.hypot(e.clientX - taskDrag.x, e.clientY - taskDrag.y) < 6) return;
      taskDrag.moved = true;
      const r = taskDrag.el.getBoundingClientRect();
      const g = taskDrag.el.cloneNode(true);
      g.classList.add('ghost');
      g.style.width = r.width + 'px';
      g.style.background = getComputedStyle(taskDrag.el).backgroundColor;
      document.body.appendChild(g);
      taskDrag.ghost = g;
      taskDrag.dx = e.clientX - r.left;
      taskDrag.dy = e.clientY - r.top;
      taskDrag.el.classList.add('is-dragging');
      document.body.style.cursor = 'grabbing';
    }
    taskDrag.ghost.style.left = (e.clientX - taskDrag.dx) + 'px';
    taskDrag.ghost.style.top = (e.clientY - taskDrag.dy) + 'px';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const col = under && under.closest('#board .col');
    $$('.col', board).forEach((c) => c.classList.toggle('is-over', c === col));
    taskDrag.col = col;
    const card = under && under.closest('.task:not(.is-dragging)');
    taskDrag.before = card && card.closest('.col') === col ? card.dataset.task : null;
  });
  window.addEventListener('pointerup', () => {
    if (!taskDrag) return;
    const st = taskDrag;
    taskDrag = null;
    if (!st.moved) return;
    st.ghost.remove();
    st.el.classList.remove('is-dragging');
    document.body.style.cursor = '';
    $$('.col', board).forEach((c) => c.classList.remove('is-over'));
    if (st.col) moveTask(st.id, st.col.dataset.col, st.before);
  });

  $('#hwAddBtn').addEventListener('click', () => {
    const opts = Object.keys(SUBJECTS).map((k) => '<option value="' + k + '">' + SUBJECTS[k].name + '</option>').join('');
    openModal(
      '<h2 id="modalTitle">Nouveau devoir</h2><p class="muted">Il apparaîtra dans la colonne « À faire ».</p>' +
      '<form class="form" id="hwForm" novalidate>' +
      '<div class="field"><label for="hwTitle">Intitulé</label><input id="hwTitle" type="text" maxlength="80" autocomplete="off"><p class="field__err" id="hwTitleErr"></p></div>' +
      '<div class="form__row"><div class="field"><label for="hwSubject">Matière</label><select id="hwSubject"><option value="">Choisir…</option>' + opts + '</select><p class="field__err" id="hwSubjectErr"></p></div>' +
      '<div class="field"><label for="hwDue">À rendre le</label><input id="hwDue" type="date" min="' + addDays(0) + '"><p class="field__err" id="hwDueErr"></p></div></div>' +
      '<button class="btn btn--primary btn--block" type="submit">Ajouter le devoir</button></form>'
    );
    $('#hwForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('#hwTitle').value.trim(), s = $('#hwSubject').value, due = $('#hwDue').value;
      const errs = {
        hwTitle: title.length < 4 ? 'Au moins 4 caractères.' : '',
        hwSubject: !s ? 'Choisissez une matière.' : '',
        hwDue: !due ? 'Choisissez une date.' : due < addDays(0) ? 'La date ne peut pas être passée.' : ''
      };
      let ok = true;
      Object.keys(errs).forEach((k) => {
        $('#' + k + 'Err').textContent = errs[k];
        $('#' + k).closest('.field').classList.toggle('is-invalid', !!errs[k]);
        $('#' + k).setAttribute('aria-invalid', String(!!errs[k]));
        if (errs[k]) ok = false;
      });
      if (!ok) { const f = $('#hwForm [aria-invalid="true"]'); if (f) f.focus(); return; }
      const id = 't' + Date.now();
      tasks.unshift({ id, s, title, due, col: 'todo' });
      hwFilter = 'all';
      saveTasks();
      closeModal();
      renderBoard(id);
      toast('Devoir ajouté : ' + title);
    });
  });

  /* ---------- Examens : programmation, résultats, suivi ---------- */
  const examsView = $('#examsView');
  let examFilter = 'all';
  let examClassFilter = 'all';
  let podiumClass = '3B';
  function countdown(e) {
    const d = Math.round((new Date(e.date + 'T00:00:00') - new Date(todayISO() + 'T00:00:00')) / 86400000);
    if (d === 0) return 'Aujourd\'hui à ' + e.time;
    if (d === 1) return 'Demain à ' + e.time;
    if (d > 1) return 'Dans ' + d + ' jours · ' + e.time;
    return fmtDate(e.date) + ' · ' + e.time;
  }
  function fileLink(e) { return e.file ? '<a class="file-link" href="' + e.file.url + '" download="' + esc(e.file.name) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14"/></svg>' + esc(e.file.name) + '</a>' : ''; }
  function studentExamCard(e, sid) {
    const stt = examStatus(e, sid);
    const r = e.results[sid];
    return '<article class="card exam exam--' + stt + '" data-exam="' + e.id + '" data-status="' + stt + '">' +
      '<header class="exam__head"><span class="tag" style="--c:' + SUBJECTS[e.s].color + '">' + esc(SUBJECTS[e.s].short) + '</span><span class="chip-st chip-st--' + stt + '">' + STATUS_LABEL[stt] + '</span></header>' +
      '<h4 class="exam__title">' + esc(e.title) + '</h4><p class="exam__when">' + (stt === 'upcoming' ? '<strong>' + countdown(e) + '</strong>' : fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + e.time) + ' · ' + esc(e.by || '') + '</p>' +
      (stt === 'graded' ? '<div class="exam__result"><span class="exam__grade' + (r.value < 10 ? ' is-low' : r.value >= 16 ? ' is-high' : '') + '">' + fmt(r.value, 1) + '<small>/20</small></span>' + (r.comment ? '<p class="exam__remark"><strong>Remarque après correction :</strong> ' + esc(r.comment) + '</p>' : '<p class="muted exam__remark">Pas de remarque du professeur.</p>') + '</div>' : '') +
      (stt === 'absent' ? '<p class="exam__remark exam__remark--bad">' + esc((r && r.comment) || 'Absence enregistrée par le professeur.') + '</p>' : '') +
      '<dl class="exam__info"><div><dt>Cours au programme</dt><dd>' + esc(e.lessons) + '</dd></div>' +
      (e.note ? '<div><dt>Remarque du professeur</dt><dd>' + esc(e.note) + '</dd></div>' : '') +
      (e.file ? '<div><dt>Ancien sujet</dt><dd>' + fileLink(e) + '</dd></div>' : '') + '</dl></article>';
  }
  function renderStudentExams() {
    const sid = currentKid();
    if (!sid) { examsView.innerHTML = noKids(); return; }
    const st = byId(sid);
    const all = evals.filter((e) => e.cls === st.cls).sort((a, b) => {
      const sa = examStatus(a, sid) === 'upcoming', sb = examStatus(b, sid) === 'upcoming';
      if (sa !== sb) return sa ? -1 : 1;
      return sa ? (a.date + a.time).localeCompare(b.date + b.time) : (b.date + b.time).localeCompare(a.date + a.time);
    });
    const counts = { all: all.length };
    all.forEach((e) => { const k = examStatus(e, sid); counts[k] = (counts[k] || 0) + 1; });
    const list = all.filter((e) => examFilter === 'all' || examStatus(e, sid) === examFilter);
    examsView.innerHTML = kidTabs() +
      '<div class="chips exam-filters" role="group" aria-label="Filtrer les examens">' + [['all', 'Tous'], ['upcoming', 'À venir'], ['pending', 'En attente'], ['graded', 'Corrigés'], ['absent', 'Absences']].map(([k, l]) => '<button type="button" class="chip' + (examFilter === k ? ' is-active' : '') + '" data-xf="' + k + '" aria-pressed="' + (examFilter === k) + '">' + l + ' <span class="chip__n">' + (counts[k] || 0) + '</span></button>').join('') + '</div>' +
      (list.length ? '<div class="exams" id="examList">' + list.map((e) => studentExamCard(e, sid)).join('') + '</div>' : '<div class="card empty-card"><p>Aucun examen dans cette catégorie.</p></div>');
  }
  function renderTeacherExams() {
    const s = teacherSubject();
    const list = evals.filter((e) => e.s === s && (examClassFilter === 'all' || e.cls === examClassFilter)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    examsView.innerHTML = '<div class="toolbar"><div class="toolbar__left">' + subjSeg() + '<div class="chips" role="group" aria-label="Filtrer par classe">' + [['all', 'Toutes les classes']].concat(CLASS_IDS.map((c) => [c, CLASSES[c]])).map(([k, l]) => '<button type="button" class="chip' + (examClassFilter === k ? ' is-active' : '') + '" data-xc="' + k + '" aria-pressed="' + (examClassFilter === k) + '">' + l + '</button>').join('') + '</div></div>' +
      '<div class="toolbar__right"><button type="button" class="btn btn--primary btn--small" id="newExam">+ Programmer un examen</button></div></div>' +
      '<div class="exams" id="examList">' + list.map((e) => {
        const studs = classOf(e.cls);
        const graded = studs.filter((st) => e.results[st.id] && typeof e.results[st.id].value === 'number').length;
        const abs = studs.filter((st) => e.results[st.id] && e.results[st.id].status === 'absent').length;
        const passed = examPassed(e);
        const stt = !passed ? 'upcoming' : graded + abs >= studs.length ? 'graded' : 'pending';
        return '<article class="card exam exam--' + stt + '" data-exam="' + e.id + '"><header class="exam__head"><span class="tag" style="--c:' + SUBJECTS[e.s].color + '">' + CLASSES[e.cls] + '</span><span class="chip-st chip-st--' + stt + '">' + (stt === 'upcoming' ? 'À venir' : stt === 'graded' ? 'Corrigé' : 'À corriger') + '</span></header>' +
          '<h4 class="exam__title">' + esc(e.title) + '</h4><p class="exam__when">' + (passed ? fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + e.time : '<strong>' + countdown(e) + '</strong>') + '</p>' +
          (passed ? '<div class="progress-line"><span style="width:' + Math.round((graded + abs) / studs.length * 100) + '%"></span></div><p class="muted exam__count">' + graded + ' note' + (graded > 1 ? 's' : '') + ' · ' + abs + ' absent' + (abs > 1 ? 's' : '') + ' · ' + studs.length + ' élèves</p>' : '') +
          '<dl class="exam__info"><div><dt>Cours au programme</dt><dd>' + esc(e.lessons) + '</dd></div>' + (e.note ? '<div><dt>Remarque</dt><dd>' + esc(e.note) + '</dd></div>' : '') + (e.file ? '<div><dt>Ancien sujet</dt><dd>' + fileLink(e) + '</dd></div>' : '') + '</dl>' +
          '<div class="exam__actions"><button type="button" class="btn btn--ghost btn--small" data-xedit="' + e.id + '">Modifier</button>' + (passed ? '<button type="button" class="btn btn--primary btn--small" data-xres="' + e.id + '">Saisir les résultats</button>' : '') + '</div></article>';
      }).join('') + '</div>';
  }
  function renderStaffExams() {
    const up = evals.filter((e) => !examPassed(e)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 8);
    const c = podiumClass;
    const subs = subjectsOfClass(c).filter((s) => classOf(c).some((st) => subjAvg(st.id, s) !== null));
    examsView.innerHTML = '<div class="staff-exams"><article class="card"><h3 class="card__h">Prochains examens</h3><ul class="sessions" id="upcomingAll">' + up.map((e) => '<li class="session"><div class="session__when"><strong>' + fmtDate(e.date) + '</strong><small>' + e.time + '</small></div><div class="session__what"><span class="tag" style="--c:' + SUBJECTS[e.s].color + '">' + esc(SUBJECTS[e.s].short) + '</span><small>' + CLASSES[e.cls] + '</small></div><div class="session__who"><span>' + esc(e.title) + '</span></div></li>').join('') + '</ul></article>' +
      '<article class="card podium-card"><div class="roll__bar"><h3 class="card__h">Les 3 meilleurs élèves par matière</h3>' + classSeg(c, 'data-pclass') + '</div><div class="podiums" id="podiums">' +
      subs.map((s) => {
        const top = classOf(c).map((st) => [st, subjAvg(st.id, s)]).filter((x) => x[1] !== null).sort((x, y) => y[1] - x[1]).slice(0, 3);
        return '<div class="podium" data-subject="' + s + '"><p class="podium__s"><span class="dot-c" style="background:' + SUBJECTS[s].color + '"></span>' + esc(SUBJECTS[s].name) + '</p><ol>' + top.map(([st, v], i) => '<li><span class="medal medal--' + (i + 1) + '" aria-hidden="true">' + (i + 1) + '</span><button type="button" class="student" data-bilan="' + st.id + '"><span>' + esc(fullName(st)) + '</span></button><span class="avg ' + avgClass(v) + '">' + fmt(v, 2) + '</span></li>').join('') + '</ol></div>';
      }).join('') + '</div></article></div>';
  }
  function renderExams() {
    if (!currentUser) return;
    $('#hwBlock').hidden = !isStudent();
    if (isTeacher()) { setHead('devoirs', 'Vos examens : <em>programmez, corrigez</em>, publiez.', 'Date, heure, cours au programme, ancien sujet et remarques : vos élèves et leurs parents sont prévenus à chaque étape.'); renderTeacherExams(); }
    else if (isStaff()) { setHead('devoirs', 'Calendrier des examens et <em>meilleurs élèves</em>.', 'Tous les examens programmés et, pour chaque classe, les trois meilleurs élèves de chaque matière.'); renderStaffExams(); }
    else if (isParent()) { setHead('devoirs', 'Les examens de vos enfants, <em>sans surprise</em>.', 'Dates, cours au programme, anciens sujets, présence à l\'examen, notes et remarques des professeurs.'); renderStudentExams(); }
    else { setHead('devoirs', 'Tout pour <em>réussir</em> vos examens.', 'Dates, cours au programme, anciens sujets, remarques de vos professeurs et notes après correction.'); renderStudentExams(); }
  }
  examsView.addEventListener('click', (e) => {
    const t = e.target;
    const f = t.closest('[data-xf]'); if (f) { examFilter = f.dataset.xf; renderStudentExams(); return; }
    const xc = t.closest('[data-xc]'); if (xc) { examClassFilter = xc.dataset.xc; renderTeacherExams(); return; }
    const pc = t.closest('[data-pclass]'); if (pc) { podiumClass = pc.dataset.pclass; renderStaffExams(); return; }
    if (t.closest('#newExam')) { openExamEditor(null, examClassFilter === 'all' ? teacherClass : examClassFilter); return; }
    const ed = t.closest('[data-xedit]'); if (ed) { openExamEditor(ed.dataset.xedit); return; }
    const rs = t.closest('[data-xres]'); if (rs) openResults(rs.dataset.xres);
  });

  const EXAM_TYPES = ['Devoir de contrôle', 'Devoir de synthèse', 'Test', 'Examen'];
  function openExamEditor(id, cls) {
    const ex = id ? evals.find((x) => x.id === id) : null;
    const s = ex ? ex.s : teacherSubject();
    let file = ex ? ex.file : null;
    const subs = teacherSubjects();
    openModal('<h2 id="modalTitle">' + (ex ? 'Modifier l\'examen' : 'Programmer un examen') + '</h2><p class="muted">Les élèves de la classe et leurs parents seront prévenus.</p>' +
      '<form class="form" id="examForm" novalidate>' +
      (!ex && subs.length > 1 ? '<div class="field"><label for="exSubject">Matière</label><select id="exSubject">' + subs.map((k) => '<option value="' + k + '"' + (k === s ? ' selected' : '') + '>' + esc(SUBJECTS[k].name) + '</option>').join('') + '</select></div>' : '<p class="exam__subj"><span class="tag" style="--c:' + SUBJECTS[s].color + '">' + esc(SUBJECTS[s].name) + '</span></p>') +
      '<div class="form__row"><div class="field"><label for="exClass">Classe</label><select id="exClass">' + CLASS_IDS.map((c) => '<option value="' + c + '"' + ((ex ? ex.cls : cls) === c ? ' selected' : '') + '>' + CLASSES[c] + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="exType">Type</label><select id="exType">' + EXAM_TYPES.map((t) => '<option' + (ex && ex.type === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div></div>' +
      '<div class="field"><label for="exTitle">Intitulé</label><input id="exTitle" type="text" maxlength="60" autocomplete="off" value="' + (ex ? esc(ex.title) : '') + '" placeholder="Ex. : Devoir de contrôle n°3"><p class="field__err" id="exTitleErr"></p></div>' +
      '<div class="form__row"><div class="field"><label for="exDate">Date</label><input id="exDate" type="date" value="' + (ex ? ex.date : '') + '"><p class="field__err" id="exDateErr"></p></div>' +
      '<div class="field"><label for="exTime">Heure</label><input id="exTime" type="time" min="08:00" max="17:00" value="' + (ex ? ex.time : '08:00') + '"><p class="field__err" id="exTimeErr"></p></div></div>' +
      '<div class="field"><label for="exLessons">Cours au programme</label><textarea id="exLessons" rows="2" maxlength="300" placeholder="Ex. : Chapitre 4 (Thalès) ; exercices 12 à 18 p. 74">' + (ex ? esc(ex.lessons) : '') + '</textarea><p class="field__err" id="exLessonsErr"></p></div>' +
      '<div class="field"><label for="exNote">Remarque pour les élèves <span class="opt">(facultatif)</span></label><textarea id="exNote" rows="2" maxlength="200" placeholder="Ex. : calculatrice autorisée">' + (ex ? esc(ex.note) : '') + '</textarea></div>' +
      '<div class="field"><label for="exFile">Ancien sujet <span class="opt">(facultatif, 2 Mo maximum)</span></label><input id="exFile" type="file" accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"><p class="field__hint" id="exFileName">' + (file ? 'Fichier actuel : ' + esc(file.name) : '') + '</p><p class="field__err" id="exFileErr"></p></div>' +
      '<div class="editor__actions">' + (ex ? '<button type="button" class="btn btn--danger" id="exDelete">Supprimer</button>' : '') + '<button class="btn btn--primary" type="submit">' + (ex ? 'Enregistrer' : 'Programmer et prévenir') + '</button></div></form>');
    $('#exFile').addEventListener('change', (ev) => {
      const fl = ev.target.files[0];
      $('#exFileErr').textContent = '';
      if (!fl) return;
      if (fl.size > 2 * 1024 * 1024) { $('#exFileErr').textContent = 'Fichier trop lourd (2 Mo maximum).'; ev.target.value = ''; return; }
      const rd = new FileReader();
      rd.onload = () => { file = { name: fl.name, url: rd.result }; $('#exFileName').textContent = 'Fichier ajouté : ' + fl.name; };
      rd.readAsDataURL(fl);
    });
    if (ex) $('#exDelete').addEventListener('click', () => { evals = evals.filter((x) => x.id !== ex.id); saveEvals(); closeModal(); renderRoleViews(); toast('Examen supprimé'); });
    $('#examForm').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const c = $('#exClass').value, type = $('#exType').value, title = $('#exTitle').value.trim(), date = $('#exDate').value, time = $('#exTime').value, lessons = $('#exLessons').value.trim(), note = $('#exNote').value.trim();
      const errs = {
        exTitle: title.length < 3 ? 'Donnez un intitulé (3 caractères minimum).' : '',
        exDate: !date ? 'Choisissez une date.' : !ex && date < todayISO() ? 'La date ne peut pas être passée.' : new Date(date + 'T00:00:00').getDay() === 0 ? 'Pas d\'examen le dimanche.' : '',
        exTime: !time ? 'Choisissez une heure.' : time < '08:00' || time > '17:00' ? 'Entre 08:00 et 17:00.' : '',
        exLessons: lessons.length < 3 ? 'Indiquez les cours au programme.' : ''
      };
      let ok = true;
      Object.keys(errs).forEach((k) => { $('#' + k + 'Err').textContent = errs[k]; $('#' + k).closest('.field').classList.toggle('is-invalid', !!errs[k]); $('#' + k).setAttribute('aria-invalid', String(!!errs[k])); if (errs[k]) ok = false; });
      if (!ok) { const fe = $('#examForm [aria-invalid="true"]'); if (fe) fe.focus(); return; }
      const sNew = $('#exSubject') ? $('#exSubject').value : s;
      const target = ex || { id: 'x' + Date.now().toString(36), s: sNew, results: {}, by: currentUser.name };
      Object.assign(target, { cls: c, type, title, date, time, lessons, note, file });
      if (!ex) evals.push(target);
      saveEvals();
      const body = SUBJECTS[target.s].name + ' · ' + fmtDate(date) + ' à ' + time + ' · Au programme : ' + lessons;
      const list = [];
      classOf(c).forEach((st) => {
        studentAccounts(st.id).forEach((a) => list.push({ to: a.email, kind: 'examen', sid: st.id, title: (ex ? 'Examen modifié : ' : 'Nouvel examen : ') + title, body }));
        parentsOf(st.id).forEach((a) => list.push({ to: a.email, kind: 'examen', sid: st.id, title: (ex ? 'Examen modifié pour ' : 'Nouvel examen pour ') + st.first + ' : ' + title, body }));
      });
      notify(list);
      closeModal();
      teacherSubj = target.s;
      renderRoleViews();
      toast((ex ? 'Examen modifié' : 'Examen programmé') + ' · ' + CLASSES[c] + ' prévenue');
    });
  }
  function openResults(id) {
    const ex = evals.find((x) => x.id === id);
    const studs = classOf(ex.cls).slice().sort((a, b) => a.last.localeCompare(b.last, 'fr'));
    openModal('<h2 id="modalTitle">Résultats · ' + esc(ex.title) + '</h2><p class="muted">' + esc(SUBJECTS[ex.s].name) + ' · ' + CLASSES[ex.cls] + ' · ' + fmtDate(ex.date) + '</p>' +
      '<form class="form" id="resForm" novalidate><div class="res-list">' + studs.map((st) => {
        const r = ex.results[st.id] || {};
        return '<div class="res" data-res="' + st.id + '"><span class="res__name"><span class="avatar" style="background:' + st.color + '">' + initials(st) + '</span>' + esc(fullName(st)) + '</span>' +
          '<label class="sr-only" for="rs_' + st.id + '">Présence de ' + esc(fullName(st)) + '</label><select id="rs_' + st.id + '" class="res__status"><option value="present"' + (r.status !== 'absent' ? ' selected' : '') + '>Présent</option><option value="absent"' + (r.status === 'absent' ? ' selected' : '') + '>Absent</option></select>' +
          '<label class="sr-only" for="rv_' + st.id + '">Note de ' + esc(fullName(st)) + ' sur 20</label><input id="rv_' + st.id + '" class="res__value" type="text" inputmode="decimal" placeholder="/20" value="' + (typeof r.value === 'number' ? fmt(r.value, 1) : '') + '"' + (r.status === 'absent' ? ' disabled' : '') + '>' +
          '<label class="sr-only" for="rc_' + st.id + '">Remarque pour ' + esc(fullName(st)) + '</label><input id="rc_' + st.id + '" class="res__comment" type="text" maxlength="160" placeholder="Remarque après correction" value="' + esc(r.comment || '') + '"></div>';
      }).join('') + '</div><p class="field__err" id="resErr"></p><button class="btn btn--primary btn--block" type="submit">Enregistrer et publier</button></form>');
    $$('.res__status').forEach((sel) => sel.addEventListener('change', () => { const v = sel.closest('.res').querySelector('.res__value'); v.disabled = sel.value === 'absent'; if (v.disabled) v.value = ''; }));
    $('#resForm').addEventListener('submit', (ev) => {
      ev.preventDefault();
      let bad = null;
      const next = {};
      $$('.res').forEach((row) => {
        const sid = row.dataset.res;
        const status = $('.res__status', row).value, raw = $('.res__value', row).value.trim().replace(',', '.'), comment = $('.res__comment', row).value.trim();
        const inp = $('.res__value', row);
        inp.removeAttribute('aria-invalid'); inp.classList.remove('is-invalid');
        if (status === 'absent') { next[sid] = { status, comment }; return; }
        if (raw === '') { next[sid] = comment ? { status: 'present', comment } : { status: 'present' }; return; }
        const v = Number(raw);
        if (!isFinite(v) || v < 0 || v > 20 || Math.round(v * 100) !== v * 100) { if (!bad) bad = inp; inp.setAttribute('aria-invalid', 'true'); inp.classList.add('is-invalid'); return; }
        next[sid] = { status: 'present', value: v, comment };
      });
      if (bad) { $('#resErr').textContent = 'Certaines notes sont invalides (entre 0 et 20).'; bad.focus(); return; }
      const published = Object.keys(next).filter((sid) => typeof next[sid].value === 'number' && JSON.stringify(next[sid]) !== JSON.stringify(ex.results[sid] || null));
      const absentNew = Object.keys(next).filter((sid) => next[sid].status === 'absent' && (!ex.results[sid] || ex.results[sid].status !== 'absent'));
      ex.results = next;
      saveEvals();
      published.forEach((sid) => publishGrade(ex, sid));
      notify(absentNew.flatMap((sid) => parentsOf(sid).map((a) => ({ to: a.email, kind: 'examen', sid, title: byId(sid).first + ' était absent à l\'examen', body: SUBJECTS[ex.s].name + ' · ' + ex.title + ' · ' + fmtDate(ex.date) }))));
      closeModal();
      renderRoleViews();
      toast(published.length + ' note' + (published.length > 1 ? 's' : '') + ' publiée' + (published.length > 1 ? 's' : ''));
    });
  }

  function renderRoleViews() {
    if (!currentUser) return;
    renderAccounts();
    renderNotes();
    renderRollView();
    renderExams();
    renderBell();
  }

  /* ---------- Inscription ---------- */
  const form = $('#insForm');
  const rules = {
    fStudent: (v) => v.trim().length < 3 ? 'Indiquez le nom et le prénom de l\'élève.' : /\d/.test(v) ? 'Le nom ne doit pas contenir de chiffres.' : '',
    fBirth: (v) => {
      if (!v) return 'Indiquez la date de naissance.';
      const b = new Date(v + 'T00:00:00'), n = new Date();
      let age = n.getFullYear() - b.getFullYear();
      if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) age--;
      return age < 10 || age > 17 ? 'L\'élève doit avoir entre 10 et 17 ans.' : '';
    },
    fLevel: (v) => !v ? 'Choisissez un niveau.' : '',
    fParent: (v) => v.trim().length < 3 ? 'Indiquez le nom du responsable.' : '',
    fEmail: (v) => !v.trim() ? 'Indiquez une adresse e-mail.' : !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim()) ? 'Adresse e-mail invalide.' : '',
    fPhone: (v) => { const d = v.replace(/[\s.-]/g, ''); return !d ? 'Indiquez un numéro.' : !/^[2-9]\d{7}$/.test(d) ? 'Le numéro doit compter 8 chiffres.' : ''; },
    fConsent: (v, el) => !el.checked ? 'Votre accord est nécessaire.' : ''
  };
  const errIds = { fStudent: 'eStudent', fBirth: 'eBirth', fLevel: 'eLevel', fParent: 'eParent', fEmail: 'eEmail', fPhone: 'ePhone', fConsent: 'eConsent' };
  function check(id) {
    const el = $('#' + id);
    const msg = rules[id](el.value, el);
    $('#' + errIds[id]).textContent = msg;
    el.setAttribute('aria-invalid', String(!!msg));
    const f = el.closest('.field');
    if (f) { f.classList.toggle('is-invalid', !!msg); f.classList.toggle('is-valid', !msg); }
    return !msg;
  }
  Object.keys(rules).forEach((id) => {
    const el = $('#' + id);
    el.addEventListener('blur', () => { if (el.value || el.type === 'checkbox') check(id); });
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => { if (el.getAttribute('aria-invalid') === 'true' || el.type === 'checkbox' || el.tagName === 'SELECT') check(id); });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const results = Object.keys(rules).map(check);
    if (results.includes(false)) {
      form.classList.remove('is-shake'); void form.offsetWidth; form.classList.add('is-shake');
      const first = $('[aria-invalid="true"]', form);
      if (first) first.focus();
      toast('Vérifiez les champs signalés', true);
      return;
    }
    const num = 'PUP-2026-' + String(Math.floor(1000 + Math.random() * 9000));
    const data = {
      'Dossier': num,
      'Élève': $('#fStudent').value.trim(),
      'Niveau': $('#fLevel').value,
      'Responsable': $('#fParent').value.trim(),
      'E-mail': $('#fEmail').value.trim(),
      'Téléphone': $('#fPhone').value.replace(/[\s.-]/g, '').replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')
    };
    openModal(
      '<div class="success-mark"><svg viewBox="0 0 32 32"><path d="M7 17l6 6 12-13"/></svg></div>' +
      '<h2 id="modalTitle">Demande envoyée</h2><p class="muted">La vie scolaire vous répondra sous 48 h. Conservez votre numéro de dossier.</p>' +
      '<ul class="recap">' + Object.keys(data).map((k) => '<li><span>' + k + '</span><strong>' + esc(data[k]) + '</strong></li>').join('') + '</ul>' +
      '<button type="button" class="btn btn--primary btn--block" data-close>Parfait</button>'
    );
    form.reset();
    $$('.field', form).forEach((f) => f.classList.remove('is-valid', 'is-invalid'));
    $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
  });

  /* ---------- Comptes : création, connexion, déconnexion ---------- */
  const SESSION = 'pupitre-session';
  const DEMO_PASSWORD = 'Pupitre2026';
  const DEMOS = {
    prof: { name: 'Mme Karoui', email: 'prof@pupitre.test', role: 'Enseignant', subjects: ['math', 'phy'] },
    eleve: { name: 'Yasmine Belhadj', email: 'eleve@pupitre.test', role: 'Élève', studentId: 's0' },
    parent: { name: 'Sonia Belhadj', email: 'parent@pupitre.test', role: 'Parent', children: ['s0', 'c3'] },
    direction: { name: 'M. Mabrouk', email: 'direction@pupitre.test', role: 'Direction' }
  };
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v);
  function toHex(buf) { return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join(''); }
  function newSalt() {
    const arr = new Uint8Array(12);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr); else arr.forEach((_, i) => { arr[i] = Math.floor(Math.random() * 256); });
    return toHex(arr.buffer);
  }
  async function hashPw(pw, salt) {
    const input = salt + ':' + pw;
    try {
      if (window.crypto && crypto.subtle) return 's' + toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input)));
    } catch (e) { /* repli ci-dessous */ }
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < input.length; i++) { h1 = Math.imul(h1 ^ input.charCodeAt(i), 16777619); h2 = Math.imul(h2 + input.charCodeAt(i), 2246822519); }
    return 'f' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }
  function readSession() {
    let v = null;
    try { v = localStorage.getItem(SESSION) || sessionStorage.getItem(SESSION); } catch (e) { v = null; }
    try { return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function writeSession(email, remember) {
    try {
      localStorage.removeItem(SESSION); sessionStorage.removeItem(SESSION);
      if (email) (remember ? localStorage : sessionStorage).setItem(SESSION, JSON.stringify(email));
    } catch (e) { /* stockage indisponible */ }
  }
  const userInitials = (n) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  function enter(acc) {
    currentUser = acc;
    document.documentElement.classList.remove('locked');
    $('#userAvatar').textContent = userInitials(acc.name);
    const words = acc.name.split(/\s+/);
    $('#userName').textContent = /^(M\.|Mme|Mlle|Dr)$/i.test(words[0]) && words[1] ? words[0] + ' ' + words[1] : words[0];
    $('#userFull').textContent = acc.name;
    $('#userRole').textContent = acc.role === 'Enseignant' && subjectsOf(acc).length ? 'Enseignant · ' + subjectsOf(acc).map((s) => SUBJECTS[s].name).join(', ')
      : acc.role === 'Parent' ? 'Parent de ' + (acc.children || []).map((id) => byId(id) ? byId(id).first : '').filter(Boolean).join(', ')
        : acc.role === 'Élève' && byId(acc.studentId) ? 'Élève · ' + CLASSES[byId(acc.studentId).cls] : acc.role;
    $('#userEmail').textContent = acc.email;
    $('#userBtn').setAttribute('aria-label', 'Mon compte : ' + acc.name);
    document.documentElement.dataset.role = { 'Enseignant': 'prof', 'Élève': 'eleve', 'Parent': 'parent', 'Direction': 'direction', 'Vie scolaire': 'direction' }[acc.role] || '';
    kidSel = null; roll = {}; query = ''; examFilter = 'all'; gradeFilter = 'all';
    teacherSubj = null;
    if (isTeacher() && !store.get(GROUPS, {})[acc.email] && acc.email === DEMOS.prof.email) { setGroup('3B', classOf('3B').map((s) => s.id), 'math'); setGroup('3B', classOf('3B').map((s) => s.id), 'phy'); }
    renderRoleViews();
    if (document.activeElement && document.activeElement.closest('#auth')) $('#main').focus({ preventScroll: true });
  }
  function lock() {
    currentUser = null;
    closeBell();
    $('#pendingPanel').hidden = true;
    $('.auth__tabs').hidden = false;
    $('#comptes').hidden = true;
    $('#navComptes').hidden = true;
    document.documentElement.classList.add('locked');
    closeModal();
    showAuthTab('login');
  }
  const userBtn = $('#userBtn'), userPanel = $('#userPanel');
  function closeUserPanel() { userPanel.hidden = true; userBtn.setAttribute('aria-expanded', 'false'); }
  userBtn.addEventListener('click', () => {
    const open = userPanel.hidden;
    userPanel.hidden = !open;
    userBtn.setAttribute('aria-expanded', String(open));
    if (open) $('#logoutBtn').focus();
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#userMenu')) closeUserPanel(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !userPanel.hidden) { closeUserPanel(); userBtn.focus(); } });
  $('#logoutBtn').addEventListener('click', () => {
    closeUserPanel();
    writeSession(null);
    lock();
    window.scrollTo(0, 0);
    toast('Vous êtes déconnecté');
  });

  function showAuthTab(which) {
    const login = which === 'login';
    $('#loginForm').hidden = !login;
    $('#signupForm').hidden = login;
    [['#tabLogin', login], ['#tabSignup', !login]].forEach(([sel, on]) => {
      const t = $(sel);
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
  }
  $('#tabLogin').addEventListener('click', () => showAuthTab('login'));
  $('#tabSignup').addEventListener('click', () => showAuthTab('signup'));
  $('.auth__tabs').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const next = e.target.id === 'tabLogin' ? 'signup' : 'login';
    showAuthTab(next);
    $(next === 'login' ? '#tabLogin' : '#tabSignup').focus();
  });
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => {
    showAuthTab(b.dataset.go);
    $(b.dataset.go === 'login' ? '#lgEmail' : '#suName').focus();
  }));
  $$('[data-toggle-pw]').forEach((b) => b.addEventListener('click', () => {
    const inp = $('#' + b.dataset.togglePw);
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    b.textContent = show ? 'Masquer' : 'Afficher';
    b.setAttribute('aria-pressed', String(show));
    b.setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  }));
  function setErr(id, msg) {
    const el = $('#' + id);
    $('#' + id + 'Err').textContent = msg;
    el.setAttribute('aria-invalid', String(!!msg));
    el.closest('.field').classList.toggle('is-invalid', !!msg);
    return !msg;
  }
  function shake() { const c = $('.auth__card'); c.classList.remove('is-shake'); void c.offsetWidth; c.classList.add('is-shake'); }
  function pwLevel(p) { let n = 0; if (p.length >= 8) n++; if (/[a-z]/i.test(p) && /\d/.test(p)) n++; if (p.length >= 12 || /[^a-z0-9]/i.test(p)) n++; return p ? Math.max(1, n) : 0; }
  $('#suPass').addEventListener('input', (e) => {
    const lv = pwLevel(e.target.value);
    $('#suPassMeter').dataset.level = lv;
    $('#suPassLabel').textContent = ['', 'Faible', 'Moyen', 'Solide'][lv];
  });

  $('#signupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nm = $('#suName').value.trim(), em = $('#suEmail').value.trim().toLowerCase(), role = $('#suRole').value, p1 = $('#suPass').value, p2 = $('#suPass2').value;
    const res = [
      setErr('suName', nm.length < 3 ? 'Indiquez votre nom et prénom.' : /\d/.test(nm) ? 'Le nom ne doit pas contenir de chiffres.' : ''),
      setErr('suEmail', !em ? 'Indiquez votre e-mail.' : !emailOk(em) ? 'Adresse e-mail invalide.' : accounts().some((x) => x.email === em) ? 'Un compte existe déjà avec cet e-mail.' : ''),
      setErr('suRole', !role ? 'Choisissez votre profil.' : ''),
      setErr('suPass', p1.length < 8 || !/[a-z]/i.test(p1) || !/\d/.test(p1) ? 'Au moins 8 caractères, dont une lettre et un chiffre.' : ''),
      setErr('suPass2', !p2 ? 'Confirmez le mot de passe.' : p1 !== p2 ? 'Les deux mots de passe sont différents.' : ''),
      checkExtra(role)
    ];
    if (res.includes(false)) { shake(); const f = $('#signupForm [aria-invalid="true"]'); if (f) f.focus(); return; }
    const salt = newSalt();
    const acc = Object.assign({ name: nm, email: em, role, requested: role, status: 'pending', salt, hash: await hashPw(p1, salt), created: new Date().toISOString() }, extraData(role));
    store.set(ACCOUNTS, accounts().concat(acc));
    notify(accounts().filter((x) => x.role === 'Direction' && isActive(x)).map((x) => ({ to: x.email, kind: 'examen', title: 'Nouveau compte en attente', body: nm + ' · profil demandé : ' + describeRole(acc) })));
    e.target.reset();
    signupState.kids = []; signupState.studentId = undefined; signupState.subjects = undefined;
    renderExtra();
    $('#suPassMeter').dataset.level = 0; $('#suPassLabel').textContent = '';
    showPending(acc);
  });

  async function login(em, pw, remember) {
    const acc = accounts().find((x) => x.email === em);
    if (!acc || acc.hash !== await hashPw(pw, acc.salt)) return null;
    if (!isActive(acc)) return acc;
    writeSession(em, remember);
    enter(acc);
    window.scrollTo(0, 0);
    return acc;
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const em = $('#lgEmail').value.trim().toLowerCase(), pw = $('#lgPass').value;
    const alert = $('#loginErr');
    alert.hidden = true;
    const ok = [
      setErr('lgEmail', !em ? 'Indiquez votre e-mail.' : !emailOk(em) ? 'Adresse e-mail invalide.' : ''),
      setErr('lgPass', !pw ? 'Indiquez votre mot de passe.' : '')
    ];
    if (ok.includes(false)) { shake(); return; }
    const acc = await login(em, pw, $('#lgRemember').checked);
    if (!acc) { alert.textContent = 'E-mail ou mot de passe incorrect.'; alert.hidden = false; shake(); $('#lgPass').select(); return; }
    e.target.reset();
    $('#lgRemember').checked = true;
    if (!isActive(acc)) { showPending(acc, acc.status === 'refused'); return; }
    $('#lgRemember').checked = true;
    toast('Bonjour ' + acc.name.split(/\s+/)[0] + ' !');
  });
  $$('[data-demo]').forEach((b) => b.addEventListener('click', async () => {
    const d = DEMOS[b.dataset.demo];
    const salt = newSalt();
    const hash = await hashPw(DEMO_PASSWORD, salt);
    if (!accounts().some((x) => x.email === d.email)) store.set(ACCOUNTS, accounts().concat(Object.assign({ salt, hash, created: new Date().toISOString() }, d)));
    await login(d.email, DEMO_PASSWORD, true);
    toast('Démonstration : ' + d.name + ' (' + d.role.toLowerCase() + ')');
  }));

  /* champs selon le profil (création de compte et attribution du rôle par la direction) */
  const signupState = { kids: [] };
  function linkedStudents(exceptEmail) { return new Set(accounts().filter((x) => x.role === 'Élève' && x.status !== 'refused' && x.email !== exceptEmail).map((x) => x.studentId)); }
  function studentOptions(c, exclude, selected) {
    return classOf(c).filter((st) => !exclude.has(st.id)).sort((x, y) => x.last.localeCompare(y.last, 'fr')).map((st) => '<option value="' + st.id + '"' + (st.id === selected ? ' selected' : '') + '>' + esc(fullName(st)) + '</option>').join('');
  }
  function linkFields(pfx, r, state, box, opts) {
    const o = opts || {};
    if (r === 'Enseignant') {
      const cur = state.subjects || [];
      const opt = (sel) => Object.keys(SUBJECTS).map((k) => '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + esc(SUBJECTS[k].name) + '</option>').join('');
      box.innerHTML = '<div class="form__row"><div class="field"><label for="' + pfx + 'Subject">Matière principale</label><select id="' + pfx + 'Subject" aria-describedby="' + pfx + 'SubjectErr"><option value="">Choisir…</option>' + opt(cur[0]) + '</select><p class="field__err" id="' + pfx + 'SubjectErr"></p></div>' +
        '<div class="field"><label for="' + pfx + 'Subject2">Deuxième matière <span class="opt">(facultatif)</span></label><select id="' + pfx + 'Subject2" aria-describedby="' + pfx + 'Subject2Err"><option value="">Aucune</option>' + opt(cur[1]) + '</select><p class="field__err" id="' + pfx + 'Subject2Err"></p></div></div>';
    } else if (r === 'Élève') {
      const st0 = byId(state.studentId);
      box.innerHTML = '<div class="form__row"><div class="field"><label for="' + pfx + 'Class">Classe</label><select id="' + pfx + 'Class">' + CLASS_IDS.map((c) => '<option value="' + c + '"' + (st0 && st0.cls === c ? ' selected' : '') + '>' + CLASSES[c] + '</option>').join('') + '</select></div>' +
        '<div class="field"><label for="' + pfx + 'Student">' + (o.self ? 'Je suis' : 'Élève') + '</label><select id="' + pfx + 'Student" aria-describedby="' + pfx + 'StudentErr"><option value="">Choisir…</option></select><p class="field__err" id="' + pfx + 'StudentErr"></p></div></div>';
      const fill = () => { $('#' + pfx + 'Student').innerHTML = '<option value="">Choisir…</option>' + studentOptions($('#' + pfx + 'Class').value, linkedStudents(o.exceptEmail), state.studentId); };
      $('#' + pfx + 'Class').addEventListener('change', fill);
      $('#' + pfx + 'Student', box).addEventListener('change', (ev) => { state.studentId = ev.target.value; });
      fill();
    } else if (r === 'Parent') {
      box.innerHTML = '<fieldset class="field kids-pick"><legend>' + (o.self ? 'Mes enfants scolarisés ici' : 'Enfants') + '</legend><div class="form__row form__row--kid"><div class="field"><label for="' + pfx + 'KidClass">Classe</label><select id="' + pfx + 'KidClass">' + CLASS_IDS.map((c) => '<option value="' + c + '">' + CLASSES[c] + '</option>').join('') + '</select></div>' +
        '<div class="field"><label for="' + pfx + 'Kid">Enfant</label><select id="' + pfx + 'Kid" aria-describedby="' + pfx + 'KidErr"><option value="">Choisir…</option></select></div><button type="button" class="btn btn--ghost btn--small" id="' + pfx + 'KidAdd">Ajouter</button></div>' +
        '<ul class="kid-chips" id="' + pfx + 'Kids" aria-live="polite">' + state.kids.filter(byId).map((id) => '<li><span>' + esc(fullName(byId(id))) + ' · ' + CLASSES[byId(id).cls] + '</span><button type="button" data-kid-rm="' + id + '" aria-label="Retirer ' + esc(fullName(byId(id))) + '">×</button></li>').join('') + '</ul><p class="field__err" id="' + pfx + 'KidErr"></p></fieldset>';
      const fill = () => { $('#' + pfx + 'Kid').innerHTML = '<option value="">Choisir…</option>' + studentOptions($('#' + pfx + 'KidClass').value, new Set(state.kids)); };
      $('#' + pfx + 'KidClass').addEventListener('change', fill);
      fill();
      $('#' + pfx + 'KidAdd').addEventListener('click', () => {
        const v = $('#' + pfx + 'Kid').value;
        if (!v) { $('#' + pfx + 'KidErr').textContent = 'Choisissez un enfant à ajouter.'; return; }
        state.kids.push(v);
        const keep = $('#' + pfx + 'KidClass').value;
        linkFields(pfx, r, state, box, opts);
        $('#' + pfx + 'KidClass').value = keep; $('#' + pfx + 'KidClass').dispatchEvent(new Event('change'));
        $('#' + pfx + 'Kid').focus();
      });
      box.querySelectorAll('[data-kid-rm]').forEach((b) => b.addEventListener('click', () => { state.kids = state.kids.filter((x) => x !== b.dataset.kidRm); linkFields(pfx, r, state, box, opts); }));
    } else box.innerHTML = '';
  }
  function checkLinks(pfx, r, state) {
    if (r === 'Enseignant') {
      const s1 = $('#' + pfx + 'Subject').value, s2 = $('#' + pfx + 'Subject2').value;
      return [setErr(pfx + 'Subject', !s1 ? 'Choisissez la matière enseignée.' : ''), setErr(pfx + 'Subject2', s2 && s2 === s1 ? 'Choisissez deux matières différentes.' : '')].every(Boolean);
    }
    if (r === 'Élève') return setErr(pfx + 'Student', !$('#' + pfx + 'Student').value ? 'Choisissez l\'élève dans la liste de la classe.' : '');
    if (r === 'Parent') { const ok = state.kids.length > 0; $('#' + pfx + 'KidErr').textContent = ok ? '' : 'Ajoutez au moins un enfant.'; if (!ok) $('#' + pfx + 'Kid').setAttribute('aria-invalid', 'true'); else $('#' + pfx + 'Kid').removeAttribute('aria-invalid'); return ok; }
    return true;
  }
  function linkData(pfx, r, state) {
    if (r === 'Enseignant') return { subjects: [$('#' + pfx + 'Subject').value, $('#' + pfx + 'Subject2').value].filter(Boolean) };
    if (r === 'Élève') return { studentId: $('#' + pfx + 'Student').value };
    if (r === 'Parent') return { children: state.kids.slice() };
    return {};
  }
  function renderExtra() { linkFields('su', $('#suRole').value, signupState, $('#suExtra'), { self: true }); }
  $('#suRole').addEventListener('change', renderExtra);
  const checkExtra = (r) => checkLinks('su', r, signupState);
  const extraData = (r) => linkData('su', r, signupState);

  function describeRole(acc) {
    if (acc.role === 'Enseignant') return 'Professeur · ' + (subjectsOf(acc).map((s) => SUBJECTS[s].name).join(' et ') || '—');
    if (acc.role === 'Élève') { const st = byId(acc.studentId); return 'Élève · ' + (st ? fullName(st) + ' (' + CLASSES[st.cls] + ')' : '—'); }
    if (acc.role === 'Parent') return 'Parent de ' + ((acc.children || []).filter(byId).map((id) => fullName(byId(id))).join(', ') || '—');
    return acc.role;
  }

  /* compte en attente : message affiché à la place du formulaire */
  function showPending(acc, refused) {
    $('.auth__tabs').hidden = true;
    $('#loginForm').hidden = true;
    $('#signupForm').hidden = true;
    const panel = $('#pendingPanel');
    panel.hidden = false;
    panel.classList.toggle('is-refused', !!refused);
    $('#pendingTitle').textContent = refused ? 'Demande refusée' : 'Compte en attente de validation';
    $('#pendingText').textContent = refused
      ? 'La direction n\'a pas validé votre demande d\'accès. Contactez la vie scolaire du collège pour plus d\'informations.'
      : 'Merci ' + acc.name.split(/\s+/)[0] + ' ! Votre compte est créé mais il doit être validé par la direction, qui vous attribuera votre rôle. Vous pourrez ensuite vous connecter normalement.';
    $('#pendingRole').textContent = 'Profil demandé : ' + describeRole(Object.assign({}, acc, { role: acc.requested || acc.role }));
    $('#pendingBack').focus();
  }
  $('#pendingBack').addEventListener('click', () => {
    $('#pendingPanel').hidden = true;
    $('.auth__tabs').hidden = false;
    showAuthTab('login');
    $('#lgEmail').focus();
  });

  /* ---------- Comptes : validation et rôles (direction) ---------- */
  const accountsView = $('#accountsView');
  function renderAccounts() {
    const isDirector = !!currentUser && currentUser.role === 'Direction';
    $('#comptes').hidden = !isDirector;
    $('#navComptes').hidden = !isDirector;
    if (!isDirector) return;
    const all = accounts();
    const pending = all.filter((x) => x.status === 'pending');
    const refused = all.filter((x) => x.status === 'refused');
    const active = all.filter(isActive);
    $('#navBadge').textContent = pending.length;
    $('#navBadge').hidden = !pending.length;
    const card = (x, actions) => '<li class="acc" data-acc="' + esc(x.email) + '"><span class="avatar" style="background:var(--lime)">' + esc(userInitials(x.name)) + '</span><div class="acc__who"><strong>' + esc(x.name) + '</strong><small>' + esc(x.email) + '</small></div><div class="acc__role">' + actions[0] + '</div><div class="acc__actions">' + actions[1] + '</div></li>';
    accountsView.innerHTML =
      '<div class="kpi-row kpi-row--3"><div class="card mini-kpi"><p>En attente</p><strong id="accPendingCount">' + pending.length + '</strong></div><div class="card mini-kpi"><p>Comptes actifs</p><strong>' + active.length + '</strong></div><div class="card mini-kpi"><p>Refusés</p><strong>' + refused.length + '</strong></div></div>' +
      '<article class="card acc-card"><h3 class="card__h">Demandes en attente</h3>' + (pending.length ? '<ul class="accs" id="pendingList">' + pending.map((x) => card(x, [
        '<span class="chip-st chip-st--pending">En attente</span><small>Demandé : ' + esc(describeRole(Object.assign({}, x, { role: x.requested || x.role }))) + ' · ' + new Date(x.created).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + '</small>',
        '<button type="button" class="btn btn--primary btn--small" data-assign="' + esc(x.email) + '">Attribuer le rôle</button><button type="button" class="btn btn--danger btn--small" data-refuse="' + esc(x.email) + '">Refuser</button>'])).join('') + '</ul>' : '<p class="muted" id="pendingEmpty">Aucun compte en attente.</p>') + '</article>' +
      '<article class="card acc-card"><h3 class="card__h">Comptes actifs</h3><ul class="accs" id="activeList">' + active.map((x) => card(x, [
        '<span class="chip-st chip-st--ok">Actif</span><small>' + esc(describeRole(x)) + '</small>',
        x.email === currentUser.email ? '<span class="muted acc__me">Vous</span>' : '<button type="button" class="btn btn--ghost btn--small" data-assign="' + esc(x.email) + '">Modifier le rôle</button>'])).join('') + '</ul></article>' +
      (refused.length ? '<article class="card acc-card"><h3 class="card__h">Demandes refusées</h3><ul class="accs" id="refusedList">' + refused.map((x) => card(x, ['<span class="chip-st chip-st--absent">Refusé</span>', '<button type="button" class="btn btn--ghost btn--small" data-assign="' + esc(x.email) + '">Valider quand même</button>'])).join('') + '</ul></article>' : '');
  }
  const ROLES = ['Enseignant', 'Élève', 'Parent', 'Vie scolaire', 'Direction'];
  function openAssign(email) {
    const acc = accounts().find((x) => x.email === email);
    if (!acc) return;
    const startRole = acc.status === 'active' || !acc.status ? acc.role : (acc.requested || acc.role);
    const state = { subjects: subjectsOf(acc), studentId: acc.studentId, kids: (acc.children || []).slice() };
    openModal('<h2 id="modalTitle">' + (acc.status === 'pending' ? 'Attribuer un rôle' : 'Modifier le rôle') + '</h2><p class="muted">' + esc(acc.name) + ' · ' + esc(acc.email) + (acc.requested && acc.status === 'pending' ? '<br>Profil demandé : ' + esc(describeRole(Object.assign({}, acc, { role: acc.requested }))) : '') + '</p>' +
      '<form class="form" id="assignForm" novalidate><div class="field"><label for="roRole">Rôle</label><select id="roRole" aria-describedby="roRoleErr"><option value="">Choisir…</option>' + ROLES.map((r) => '<option' + (r === startRole ? ' selected' : '') + '>' + r + '</option>').join('') + '</select><p class="field__err" id="roRoleErr"></p></div>' +
      '<div id="roExtra" class="su-extra"></div><button class="btn btn--primary btn--block" type="submit">' + (acc.status === 'pending' ? 'Valider le compte' : 'Enregistrer le rôle') + '</button></form>');
    const box = $('#roExtra');
    const draw = () => linkFields('ro', $('#roRole').value, state, box, { exceptEmail: acc.email });
    $('#roRole').addEventListener('change', draw);
    draw();
    $('#assignForm').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const r = $('#roRole').value;
      const ok = [setErr('roRole', !r ? 'Choisissez un rôle.' : ''), r ? checkLinks('ro', r, state) : false];
      if (ok.includes(false)) { const f = $('#assignForm [aria-invalid="true"]'); if (f) f.focus(); return; }
      const wasPending = acc.status !== 'active' && !!acc.status;
      const links = linkData('ro', r, state);
      const list = accounts().map((x) => {
        if (x.email !== acc.email) return x;
        const y = Object.assign({}, x, { role: r, status: 'active', validatedBy: currentUser.name, validatedAt: new Date().toISOString() });
        delete y.subject; delete y.subjects; delete y.studentId; delete y.children;
        return Object.assign(y, links);
      });
      store.set(ACCOUNTS, list);
      const updated = list.find((x) => x.email === acc.email);
      notify([{ to: acc.email, kind: 'bilan', title: wasPending ? 'Votre compte est validé' : 'Votre rôle a été modifié', body: describeRole(updated) + ' · par ' + currentUser.name }]);
      closeModal();
      renderAccounts();
      toast((wasPending ? 'Compte validé : ' : 'Rôle mis à jour : ') + acc.name + ' · ' + describeRole(updated));
    });
  }
  accountsView.addEventListener('click', (e) => {
    const as = e.target.closest('[data-assign]'); if (as) { openAssign(as.dataset.assign); return; }
    const rf = e.target.closest('[data-refuse]');
    if (rf) {
      const em = rf.dataset.refuse;
      store.set(ACCOUNTS, accounts().map((x) => (x.email === em ? Object.assign({}, x, { status: 'refused' }) : x)));
      renderAccounts();
      toast('Demande refusée');
    }
  });

  /* une matière ajoutée dans un autre onglet apparaît ici aussi */
  window.addEventListener('storage', (e) => {
    if (e.key === CATALOG_KEY) { loadCatalog(); renderGrid(); renderBoard(); }
    if (e.key === 'pupitre-evals') { evals = store.get('pupitre-evals', evals); renderRoleViews(); }
    if (e.key === 'pupitre-appels') { appels = store.get('pupitre-appels', appels); renderRoleViews(); }
    if (e.key === NOTIFS) renderBell();
    if (e.key === ACCOUNTS && currentUser) renderAccounts();
  });

  (function initSession() {
    const em = readSession();
    const acc = em && accounts().find((x) => x.email === em);
    if (acc && isActive(acc)) enter(acc); else { writeSession(null); lock(); }
  })();

  /* ---------- Démarrage ---------- */
  renderToday();
  renderGrid();
  renderBoard();
  if (!store.get('pupitre-evals', null)) saveEvals();
  if (!store.get('pupitre-appels', null)) saveAppels();
})();
