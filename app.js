/* Noûr : Coran, prière, dhikr et récits. Aucune dépendance hormis adhan (horaires). */
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ico = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const MOTIF = '<svg class="motif" aria-hidden="true"><rect width="100%" height="100%" fill="url(#girih)"/></svg>';
const page = $('#page'), feuille = $('#feuille'), voile = $('#voile'), lecteur = $('#lecteur');

/* ---------- état ---------- */
const DEFAUT = { ar: true, ph: true, fr: true, simple: false, tAr: 30, tTx: 17, voix: 'Alafasy_128kbps', vitesse: 1, repete: 1, enchaine: false, lieu: null, ecarts: {}, hijri: 0, favoris: [], dernier: null, compte: {}, chapelet: { n: 0, but: 33, total: 0 }, exegese: 'k', theme: 'sombre', recits: {} };
let E = { ...DEFAUT };
try { E = { ...DEFAUT, ...JSON.parse(localStorage.getItem('nour') || '{}') }; } catch { /* stockage indisponible */ }
const garde = () => { try { localStorage.setItem('nour', JSON.stringify(E)); } catch { /* idem */ } };

const reserve = new Map();
function charge(f) {
  if (!reserve.has(f)) reserve.set(f, fetch(`d/${f}.json`).then(r => { if (!r.ok) throw Error(f); return r.json(); }).catch(e => { reserve.delete(f); throw e; }));
  return reserve.get(f);
}

/* phonétique précise ou simplifiée */
const SIMPLE = { 'ḥ': 'h', 'ṣ': 's', 'ḍ': 'd', 'ṭ': 't', 'ẓ': 'z', 'Ḥ': 'H', 'Ṣ': 'S', 'Ḍ': 'D', 'Ṭ': 'T', 'Ẓ': 'Z', '‘': "'", '’': "'" };
const majuscule = t => t.replace(/^([‘’]?)(\p{L})/u, (_, a, b) => a + b.toUpperCase()).replace(/(^|[ «(])allâh/g, '$1Allâh');
const phon = u => { const t = majuscule(u); return esc(E.simple ? t.normalize('NFC').replace(/[ḥṣḍṭẓḤṢḌṬẒ‘’]/g, c => SIMPLE[c]) : t); };
const bloc = (ar, ph, fr) => `<p class="ar masquable" lang="ar">${esc(ar)}</p><p class="ph masquable">${phon(ph)}</p>${fr ? `<p class="fr masquable">${esc(fr)}</p>` : ''}`;

let minuteurAvis;
function avis(t) { const a = $('#avis'); a.textContent = t; a.classList.add('vu'); clearTimeout(minuteurAvis); minuteurAvis = setTimeout(() => a.classList.remove('vu'), 2600); }

const systemeClair = matchMedia('(prefers-color-scheme: light)');
function applique() {
  const clair = E.theme === 'clair' || E.theme === 'auto' && systemeClair.matches;
  document.documentElement.dataset.theme = clair ? 'clair' : 'sombre';
  document.body.classList.toggle('sans-ar', !E.ar);
  document.body.classList.toggle('sans-ph', !E.ph);
  document.body.classList.toggle('sans-fr', !E.fr);
  document.documentElement.style.setProperty('--taille-ar', E.tAr + 'px');
  document.documentElement.style.setProperty('--taille-tx', E.tTx + 'px');
}

systemeClair.addEventListener?.('change', applique);

/* ---------- feuille modale ---------- */
let retourFocus;
function ouvre(titre, html, pleine = false) {
  if (feuille.hidden) retourFocus = document.activeElement;
  feuille.className = pleine ? 'pleine' : '';
  feuille.innerHTML = `<div class="feuille-tete"><h2 id="feuille-titre">${esc(titre)}</h2><button class="rond" data-ferme aria-label="Fermer">${ico('x')}</button></div>${html}`;
  feuille.hidden = voile.hidden = false; feuille.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  feuille.tabIndex = -1; feuille.focus({ preventScroll: true });
}
function ferme() {
  if (feuille.hidden) return;
  feuille.hidden = voile.hidden = true; document.body.style.overflow = ''; surFeuille = null;
  retourFocus?.focus?.({ preventScroll: true });
}
let surFeuille = null; // redessine la feuille ouverte (lecteur)
voile.onclick = ferme;
feuille.addEventListener('click', e => { if (e.target.closest('[data-ferme]')) ferme(); });
addEventListener('keydown', e => {
  if (feuille.hidden) return;
  if (e.key === 'Escape') ferme();
  if (e.key === 'Tab') {
    const f = $$('button,a[href],input,select', feuille).filter(x => x.offsetParent), a = f[0], z = f.at(-1);
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});

/* ---------- horaires de prière ---------- */
const PRIERES = [['fajr', 'Fajr', 'الفَجْر', 'al-fajr'], ['sunrise', 'Lever', 'الشُّرُوق', 'ach-chouroûq'], ['dhuhr', 'Dhouhr', 'الظُّهْر', 'aẓ-ẓouhr'], ['asr', "'Asr", 'العَصْر', 'al-‘aṣr'], ['maghrib', 'Maghrib', 'المَغْرِب', 'al-maghrib'], ['isha', "'Icha", 'العِشَاء', 'al-‘ichâ’']];
const MOIS = ['Mouharram', 'Safar', 'Rabî‘ al-awwal', 'Rabî‘ ath-thânî', 'Joumâdâ al-oûlâ', 'Joumâdâ al-âkhira', 'Rajab', 'Cha‘bân', 'Ramadân', 'Chawwâl', 'Dhoû l-qi‘da', 'Dhoû l-hijja'];
const tzAppareil = Intl.DateTimeFormat().resolvedOptions().timeZone;
let villes;
async function chargeVilles() { return villes ??= await charge('villes'); }
async function lieu() {
  if (E.lieu) return E.lieu;
  const { tz, v } = await chargeVilles(), i = tz.indexOf(tzAppareil), c = v.find(x => x[4] === i) || v.find(x => x[0] === 'Paris');
  return { nom: c[0], la: c[2], lo: c[3], tz: tz[c[4]], devine: true };
}
/* jour civil du lieu, sous forme de Date locale à midi */
function jourDe(tz, t = Date.now()) {
  const [a, m, j] = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).split('-').map(Number);
  return new Date(a, m - 1, j, 12);
}
const plusJours = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
function horaires(l, jour) {
  const p = new adhan.CalculationParameters('Other', 12, 12);
  p.madhab = adhan.Madhab.Shafi; // ombre = 1 fois l'objet : règle malikite de l'Asr
  // L'angle de 12° est respecté tant qu'il existe ; sinon (grand nord en été), règle du septième de la nuit
  const n = Math.round((jour - new Date(jour.getFullYear(), 0, 1)) / 864e5), decl = -23.44 * Math.cos(2 * Math.PI * (n + 10) / 365);
  p.highLatitudeRule = 90 - Math.abs(l.la + decl) < 12.3 ? adhan.HighLatitudeRule.SeventhOfTheNight : adhan.HighLatitudeRule.MiddleOfTheNight;
  p.methodAdjustments = { ...p.methodAdjustments, dhuhr: 1 }; // après le passage du soleil au zénith
  const t = new adhan.PrayerTimes(new adhan.Coordinates(l.la, l.lo), jour, p), o = {};
  for (const [k] of PRIERES) o[k] = new Date(+t[k] + (E.ecarts[k] || 0) * 6e4);
  return o;
}
const heure = (t, tz) => isNaN(t) ? '--:--' : new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(t);
function prochaine(l, t = Date.now()) {
  const j = jourDe(l.tz, t);
  for (const d of [j, plusJours(j, 1)]) { const h = horaires(l, d); for (const [k, n] of PRIERES) if (k !== 'sunrise' && +h[k] > t) return { k, n, t: h[k], demain: d !== j }; }
}
const dateFr = d => { const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d); return s[0].toUpperCase() + s.slice(1); };
function dateHijri(d) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(plusJours(d, E.hijri)).map(x => [x.type, x.value]));
    return `${p.day} ${MOIS[p.month - 1]} ${p.year}`;
  } catch { return ''; }
}
function qibla(la, lo) {
  const r = Math.PI / 180, a = la * r, b = 21.4225 * r, d = (39.8262 - lo) * r;
  return (Math.atan2(Math.sin(d), Math.cos(a) * Math.tan(b) - Math.sin(a) * Math.cos(d)) / r + 360) % 360;
}

function choisirVille() {
  ouvre('Choisir ma ville', `<button class="plein" id="gps" style="width:100%">${ico('pin')}Utiliser ma position</button>
    <label class="champ" style="margin-top:14px">${ico('search')}<span class="sr">Rechercher une ville</span><input id="qv" type="search" placeholder="Nom de la ville" autocomplete="off"></label><ul class="liste" id="lv"></ul>`);
  const pays = (() => { try { const n = new Intl.DisplayNames('fr', { type: 'region' }); return c => n.of(c); } catch { return c => c; } })();
  const prend = l => { E.lieu = l; garde(); ferme(); affiche(); };
  $('#gps').onclick = () => {
    if (!navigator.geolocation) return avis('La position n’est pas disponible ici. Cherche ta ville.');
    avis('Recherche de ta position…');
    navigator.geolocation.getCurrentPosition(async p => {
      const { latitude: la, longitude: lo } = p.coords; let nom = 'Ma position';
      const { v } = await chargeVilles(); let m = 1;
      for (const c of v) { const d = Math.hypot(c[2] - la, (c[3] - lo) * Math.cos(la * Math.PI / 180)); if (d < m) { m = d; nom = c[0]; } }
      prend({ nom, la, lo, tz: tzAppareil, gps: true });
    }, () => avis('Position refusée ou introuvable. Cherche ta ville.'), { timeout: 15000, maximumAge: 6e5 });
  };
  const liste = async () => {
    const { tz, v } = await chargeVilles(), q = norme($('#qv').value);
    const r = (q ? [...v.filter(c => norme(c[0]).startsWith(q)), ...v.filter(c => { const n = norme(c[0]); return !n.startsWith(q) && n.includes(q); })] : v.filter(c => c[1] === 'FR')).slice(0, 40);
    $('#lv').innerHTML = r.map((c, i) => `<li><button class="ligne" data-i="${i}"><span class="t"><strong>${esc(c[0])}</strong><span class="doux">${esc(pays(c[1]))}</span></span></button></li>`).join('') || '<li class="doux" style="padding:16px 0">Aucune ville trouvée. Essaie la grande ville la plus proche.</li>';
    $$('[data-i]', $('#lv')).forEach(b => b.onclick = () => { const c = r[b.dataset.i]; prend({ nom: c[0], la: c[2], lo: c[3], tz: tz[c[4]] }); });
  };
  $('#qv').oninput = liste; liste();
}

/* rappels : fichier calendrier avec alarmes */
async function calendrier() {
  const l = await lieu(), j = jourDe(l.tz), f = d => d.toISOString().replace(/[-:]|\.\d+/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nour//Prieres//FR', 'X-WR-CALNAME:Prières'];
  for (let i = 0; i < 30; i++) { const h = horaires(l, plusJours(j, i)); for (const [k, n] of PRIERES) if (k !== 'sunrise') L.push('BEGIN:VEVENT', `UID:${f(h[k])}-${k}@nour`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(h[k])}`, `DTEND:${f(new Date(+h[k] + 6e5))}`, `SUMMARY:${n}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${n}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'); }
  L.push('END:VCALENDAR');
  const fic = new File([L.join('\r\n')], 'prieres.ics', { type: 'text/calendar' });
  if (navigator.canShare?.({ files: [fic] })) { try { await navigator.share({ files: [fic] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(fic), download: 'prieres.ics' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
}

/* ---------- audio ---------- */
/* dossier everyayah.com (verset par verset), nom, lecture et dossier mp3quran.net (sourate d'un seul tenant) */
const VOIX = [['Alafasy_128kbps', 'Mishary Al-Afasy', 123, 'mishary-alafasy/r1'], ['Abdul_Basit_Murattal_192kbps', 'Abdul Basit, mourattal', 53, 'abdulbasit-abdulsamad/r3'], ['Abdul_Basit_Mujawwad_128kbps', 'Abdul Basit, moujawwad', 51, 'abdulbasit-abdulsamad/r1'], ['Abdurrahmaan_As-Sudais_192kbps', 'Abdourrahman As-Soudais', 54, 'abdulrahman-sudais/r1'], ['Saood_ash-Shuraym_128kbps', 'Saoud Ach-Chouraym', 31, 'saud-shuraim/r1'], ['MaherAlMuaiqly128kbps', "Maher Al-Mou'ayqly", 102, 'maher-muaiqly/r1'], ['Yasser_Ad-Dussary_128kbps', 'Yasser Ad-Dossary', 92, 'yasser-dosari/r1'], ['Husary_128kbps', 'Mahmoud Khalil Al-Housary', 118, 'mahmoud-husary/r1'], ['Husary_128kbps_Mujawwad', 'Al-Housary, moujawwad', 119, 'mahmoud-husary/r2'], ['Husary_Muallim_128kbps', 'Al-Housary, pour apprendre', 332, 'mahmoud-husary/r6'], ['Minshawy_Murattal_128kbps', 'Al-Minchawi, mourattal', 112, 'muhammad-minshawi/r1'], ['Minshawy_Mujawwad_192kbps', 'Al-Minchawi, moujawwad', 113, 'muhammad-minshawi/r2'], ['Ghamadi_40kbps', "Sa'd Al-Ghamidi", 30, 'saad-ghamdi/r1'], ['ahmed_ibn_ali_al_ajamy_128kbps', "Ahmed Al-'Ajmi", 5, 'ahmad-ajmi/r1'], ['Abu_Bakr_Ash-Shaatree_128kbps', 'Abou Bakr Ach-Chatri', 4, 'abubakr-shatri/r1'], ['Hani_Rifai_192kbps', "Hani Ar-Rifa'i", 89, 'hani-rifai/r1'], ['Hudhaify_128kbps', "'Ali Al-Houdhayfi", 74, 'ali-hudhaifi/r1'], ['Nasser_Alqatami_128kbps', 'Nasser Al-Qatami', 86, 'nasser-qatami/r1'], ['Fares_Abbad_64kbps', "Fares 'Abbad", 81, 'fares-abbad/r1'], ['Muhammad_Ayyoub_128kbps', 'Mouhammad Ayyoub', 109, 'muhammad-ayyub/r1'], ['Muhammad_Jibreel_128kbps', 'Mouhammad Jibril', 111, 'muhammad-jibreel/r1'], ['Abdullaah_3awwaad_Al-Juhaynee_128kbps', "'Abdoullah Al-Jouhani", 62, 'abdullah-juhani/r1'], ['Salah_Al_Budair_128kbps', 'Salah Al-Boudayr', 43, 'salah-budair/r1'], ['Abdullah_Basfar_192kbps', "'Abdoullah Basfar", 60, 'abdullah-basfar/r1'], ['Abdullah_Matroud_128kbps', "'Abdoullah Matroud", 59, 'abdullah-matrood/r1'], ['Muhsin_Al_Qasim_192kbps', 'Mouhsin Al-Qasim', 67, 'abdulmohsen-qasim/r1'], ['Salaah_AbdulRahman_Bukhatir_128kbps', 'Salah Boukhatir', 46, 'salah-bukhatir/r1'], ['Mohammad_al_Tablaway_128kbps', 'Mouhammad At-Tablawi', 106, 'muhammad-tablawi/r1'], ['mahmoud_ali_al_banna_32kbps', "Mahmoud 'Ali Al-Banna", 121, 'mahmoud-banna/r1'], ['Ali_Jaber_64kbps', "'Ali Jaber", 76, 'ali-jaber/r1'], ['Khaalid_Abdullaah_al-Qahtaanee_192kbps', 'Khalid Al-Qahtani', 21, 'khalid-qahtani/r1'], ['khalefa_al_tunaiji_64kbps', 'Khalifa At-Tounayji', 24, 'khalifa-tunaiji/r1'], ['Sahl_Yassin_128kbps', 'Sahl Yassin', 32, 'sahl-yassin/r1']];
const voix = () => VOIX.find(v => v[0] === E.voix) || VOIX[0], nomVoix = () => voix()[1];
const trois = n => String(n).padStart(3, '0');
const adresse = (s, v) => `https://everyayah.com/data/${E.voix}/${trois(s)}${trois(v)}.mp3`;
const son = new Audio(), avance = new Audio(); son.preload = avance.preload = 'auto';
let P = null; // { s, v, tout, tour, n, nom, flux, secours } ; v = 0 pour l'ouverture
let essai = 0; // numéro du dernier lancement, pour ignorer les erreurs d'un son déjà remplacé
/* Sourate entière : un seul enregistrement continu. t = début de chaque verset, p = longs silences à raccourcir, en secondes. */
async function minutages(s) {
  const [d, p] = (await charge(`m${voix()[2]}`))[s - 1]; let x = 0;
  return { url: `https://cdn.mp3quran.net/audio/${voix()[3]}/${trois(s)}.mp3`, t: [0, ...d.map(e => (x += e) / 100)], p: p.map(([, a, l]) => [a / 100, (a + l) / 100]) };
}
async function joue(s, v, tout) {
  const idx = await charge('index');
  P = { s, v: tout && v === 1 && s !== 1 && s !== 9 ? 0 : v, tout, tour: 1, n: idx[s - 1][4], nom: idx[s - 1][1] };
  return lance();
}
async function lance() {
  const moi = P, n = ++essai; let flux = null;
  if (P.tout && !P.secours) { try { flux = await minutages(P.s); } catch { /* minutages indisponibles : verset par verset */ } if (n !== essai || P !== moi) return; }
  P.flux = flux;
  if (flux) {
    if (son.getAttribute('src') !== flux.url) son.src = flux.url;
    place(flux.t[P.v]);
  } else {
    son.src = P.v ? adresse(P.s, P.v) : adresse(1, 1);
    if (P.tout && P.v < P.n) avance.src = adresse(P.s, P.v + 1);
  }
  son.playbackRate = son.defaultPlaybackRate = +E.vitesse;
  son.play().catch(e => { if (n === essai && (e.name === 'NotSupportedError' || e.name === 'NetworkError')) echec(); });
  presente();
}
/* se placer dans l'enregistrement, même s'il n'est pas encore chargé */
let cible = null;
function place(t) { if (son.readyState) { cible = null; son.currentTime = t; } else cible = t; }
son.onloadedmetadata = () => { if (cible !== null) { const t = cible; cible = null; if (t) son.currentTime = t; } };
function presente() {
  if ('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: P.v ? `${P.nom}, verset ${P.v}` : P.nom, artist: nomVoix(), album: 'Noûr', artwork: [{ src: new URL('icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }] });
  }
  if (P.v) { E.dernier = { s: P.s, v: P.v }; garde(); }
  marque(true); dessineLecteur();
}
/* suit la lecture continue : verset en cours, répétitions, longs silences raccourcis */
function suit() {
  if (!P?.flux || cible !== null || son.seeking || son.paused) return;
  const { t, p } = P.flux, x = son.currentTime, fin = P.v < P.n ? t[P.v + 1] : Infinity;
  if (x >= fin - .06) {
    if (P.v && !P.tout) { son.pause(); son.currentTime = t[P.v]; return; }
    if (P.v && P.tour < E.repete) { P.tour++; son.currentTime = t[P.v]; return; }
    if (x >= fin) { let v = P.v; while (v < P.n && x >= t[v + 1]) v++; P.v = v; P.tour = 1; presente(); }
  }
  const q = p.find(([a, b]) => x >= a && x < b - .15); if (q) son.currentTime = q[1];
}
setInterval(suit, 40);
function echec() { if (P?.flux) { P.secours = true; lance(); } else panne(); }
function panne() { son.pause(); if (P) avis('Audio indisponible. Vérifie ta connexion ou essaie un autre récitateur.'); dessineLecteur(); }
function saute(d) { if (!P) return; const v = P.v + d; if (v < 1 || v > P.n) return; P.v = v; P.tour = 1; lance(); }
function arrete() { P = null; essai++; son.pause(); son.removeAttribute('src'); marque(); dessineLecteur(); }
son.onended = () => {
  if (!P) return;
  if (P.v && P.tour < E.repete) { P.tour++; son.currentTime = P.flux ? P.flux.t[P.v] : 0; son.play(); return; }
  if (!P.flux && P.tout && P.v < P.n) { P.v++; P.tour = 1; lance(); return; }
  if (P.tout && E.enchaine && P.s < 114) { joue(P.s + 1, 1, true); return; }
  if (P.flux) { P.v = P.s === 1 || P.s === 9 ? 1 : 0; P.tour = 1; son.currentTime = P.flux.t[P.v]; }
  dessineLecteur();
};
son.onplay = son.onpause = () => dessineLecteur();
son.onerror = () => { if (P && son.getAttribute('src')) echec(); };
son.ontimeupdate = () => { suit(); const a = $('#avance'), x = son.currentTime / (son.duration || 1); if (a && P) a.style.width = 100 * (P.tout && !P.flux ? (Math.max(0, P.v - 1) + (P.v ? x : 0)) / P.n : x) + '%'; };
if ('mediaSession' in navigator) for (const [a, f] of [['play', () => son.play()], ['pause', () => son.pause()], ['nexttrack', () => saute(1)], ['previoustrack', () => saute(-1)]]) { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* action non gérée */ } }
function marque(suivre) {
  $$('.verset.lu').forEach(x => x.classList.remove('lu'));
  const [, r, s] = location.hash.split('/');
  if (!P || r !== 's' || +s !== P.s) return;
  const x = $(`#v${P.v}`); if (!x) return;
  x.classList.add('lu'); if (suivre && feuille.hidden) x.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
const bascule = () => son.paused ? son.play().catch(panne) : son.pause();
function dessineLecteur() {
  lecteur.hidden = !P; document.body.classList.toggle('ecoute', !!P);
  if (P) {
    const pause = son.paused;
    lecteur.innerHTML = `<div id="avance"></div><div class="dedans"><button class="t" aria-label="Ouvrir le lecteur"><strong>${esc(P.nom)}${P.v ? `, verset ${P.v}` : ''}</strong><span class="doux petit">${esc(nomVoix())}</span></button>
      <button class="rond" data-l="x" aria-label="Arrêter">${ico('x')}</button><button class="jouer" data-l="p" aria-label="${pause ? 'Lire' : 'Pause'}">${ico(pause ? 'play' : 'pause')}</button></div>`;
    $('.t', lecteur).onclick = grandLecteur; $('[data-l=x]', lecteur).onclick = arrete; $('[data-l=p]', lecteur).onclick = bascule;
  }
  surFeuille?.();
}
function grandLecteur() {
  ouvre('Écoute', '<div class="grand-lecteur"></div>', true);
  const dessine = async () => {
    if (!P) return ferme();
    const { s, v, n, nom, tout } = P, q = await charge(`q${s}`), b = v ? q[v - 1] : (await charge('q1'))[0], g = $('.grand-lecteur', feuille);
    if (!g || !P) return;
    g.innerHTML = `<p class="centre or" style="font:600 20px/1.3 'El Messiri',serif">${esc(nom)}</p><p class="centre doux petit">${v ? `Verset ${v} sur ${n}` : 'Ouverture'}</p>
      <div class="scene">${bloc(b[0], b[1], b[2])}</div>
      <label><span class="sr">Aller au verset</span><input type="range" min="1" max="${n}" value="${Math.max(1, v)}"></label>
      <div class="commandes"><button class="rond" data-c="-1" aria-label="Verset précédent">${ico('prev')}</button><button class="jouer" data-c="p" aria-label="${son.paused ? 'Lire' : 'Pause'}">${ico(son.paused ? 'play' : 'pause')}</button><button class="rond" data-c="1" aria-label="Verset suivant">${ico('fwd')}</button></div>
      <div class="choix" role="group" aria-label="Mode d'écoute"><button data-m="0" aria-pressed="${!tout}">Ce verset</button><button data-m="1" aria-pressed="${tout}">Toute la sourate</button></div>
      <div class="reglage"><span>Récitateur</span><button class="vide" data-v>${esc(nomVoix())}</button></div>
      <div class="reglage"><span>Répéter chaque verset</span><span class="pas"><button data-r="-1" aria-label="Moins">−</button><output>${E.repete} fois</output><button data-r="1" aria-label="Plus">+</button></span></div>
      <div class="reglage"><span>Vitesse</span><span class="pas"><button data-s="-1" aria-label="Plus lent">−</button><output>× ${String(E.vitesse).replace('.', ',')}</output><button data-s="1" aria-label="Plus vite">+</button></span></div>
      <label class="reglage"><span>Enchaîner la sourate suivante</span><input type="checkbox" data-e ${E.enchaine ? 'checked' : ''}></label>`;
    $('input[type=range]', g).onchange = e => { P.v = +e.target.value; P.tour = 1; lance(); };
    $$('[data-c]', g).forEach(b => b.onclick = () => b.dataset.c === 'p' ? bascule() : saute(+b.dataset.c));
    $$('[data-m]', g).forEach(b => b.onclick = () => { P.tout = b.dataset.m === '1'; if (P.tout && !P.flux) { P.secours = false; lance(); } dessine(); });
    $$('[data-r]', g).forEach(b => b.onclick = () => { E.repete = Math.min(20, Math.max(1, E.repete + +b.dataset.r)); garde(); dessine(); });
    $$('[data-s]', g).forEach(b => b.onclick = () => { E.vitesse = Math.min(1.5, Math.max(.5, +E.vitesse + .25 * b.dataset.s)); son.playbackRate = E.vitesse; garde(); dessine(); });
    $('[data-e]', g).onchange = e => { E.enchaine = e.target.checked; garde(); };
    $('[data-v]', g).onclick = () => choisirVoix(grandLecteur);
  };
  surFeuille = dessine; dessine();
}
function choisirVoix(apres) {
  surFeuille = null;
  ouvre('Récitateurs', `<ul class="liste">${VOIX.map(([d, n]) => `<li><button class="ligne" data-d="${esc(d)}" aria-pressed="${d === E.voix}"><span class="t"><strong>${esc(n)}</strong></span>${d === E.voix ? `<span class="or">${ico('check')}</span>` : ''}</button></li>`).join('')}</ul>`);
  $$('[data-d]', feuille).forEach(b => b.onclick = () => { E.voix = b.dataset.d; garde(); if (P) { P.tour = 1; P.secours = false; lance(); } if (apres) apres(); else { ferme(); affiche(); } });
}

/* ---------- Coran ---------- */
const norme = t => t.normalize('NFD').replace(/[\u0300-\u036f‘’'ʿʾ-]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/\s+/g, ' ').trim();
const normeAr = t => t.normalize('NFD').replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '').replace(/[ٱآأإاء]/g, '').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

async function vueCoran() {
  const idx = await charge('index');
  const lignes = l => l.map(i => { const [ar, n, fr, type, nb] = idx[i]; return `<li><a class="ligne" href="#/s/${i + 1}"><span class="num">${ico('star')}${i + 1}</span><span class="t"><strong>${esc(n)}</strong><span class="doux">${esc(fr)}, ${nb} versets, ${type === 'meccan' ? 'La Mecque' : 'Médine'}</span></span><span class="ar" lang="ar">${esc(ar)}</span></a></li>`; }).join('');
  const toutes = idx.map((_, i) => i);
  page.innerHTML = `<header class="tete"><h1>Coran</h1><a class="rond" href="#/favoris" aria-label="Mes versets gardés">${ico('mark')}</a><a class="rond" href="#/reglages" aria-label="Réglages">${ico('gear')}</a></header>
    <label class="champ">${ico('search')}<span class="sr">Rechercher</span><input type="search" id="q" placeholder="Sourate, mot, ou 2:255" autocomplete="off"></label><ul class="liste" id="ls">${lignes(toutes)}</ul><div id="rv"></div>`;
  let jeton = 0;
  $('#q').oninput = async e => {
    const brut = e.target.value.trim(), q = norme(brut), moi = ++jeton, rv = $('#rv'); rv.innerHTML = '';
    if (!brut) { $('#ls').innerHTML = lignes(toutes); return; }
    const ref = brut.match(/^(\d{1,3})\s*[:. ]\s*(\d{1,3})$/);
    if (ref && idx[ref[1] - 1] && +ref[2] >= 1 && +ref[2] <= idx[ref[1] - 1][4]) { $('#ls').innerHTML = `<li><a class="ligne" href="#/s/${ref[1]}/${ref[2]}"><span class="t"><strong>${esc(idx[ref[1] - 1][1])}, verset ${ref[2]}</strong><span class="doux">Ouvrir ce verset</span></span>${ico('next')}</a></li>`; return; }
    const arabe = /[\u0621-\u064a]/.test(brut), qa = normeAr(brut);
    $('#ls').innerHTML = lignes(toutes.filter(i => arabe ? normeAr(idx[i][0]).includes(qa) : norme(`${idx[i][1]} ${idx[i][2]} ${i + 1}`).includes(q)));
    if ((arabe ? qa : q).length < 3) return;
    rv.innerHTML = '<p class="doux" style="padding:18px 0">Recherche dans les versets…</p>';
    await new Promise(r => setTimeout(r, 300)); if (moi !== jeton) return;
    const r = []; let total = 0;
    try {
      const tout = await Promise.all(toutes.map(i => charge(`q${i + 1}`))); if (moi !== jeton) return;
      tout.forEach((s, i) => s.forEach((v, j) => { if (arabe ? normeAr(v[0]).includes(qa) : norme(v[2]).includes(q) || norme(v[1]).includes(q)) { total++; if (r.length < 60) r.push([i + 1, j + 1, v]); } }));
    } catch { rv.innerHTML = '<p class="doux">Les textes ne sont pas encore tous enregistrés. Réessaie avec une connexion.</p>'; return; }
    rv.innerHTML = `<h2 style="margin:26px 0 6px">${total ? `${total} verset${total > 1 ? 's' : ''}` : 'Aucun verset trouvé'}</h2>${total > 60 ? '<p class="doux petit">Les 60 premiers sont affichés.</p>' : ''}` + r.map(([s, v, x]) => `<a class="verset" style="display:block;text-decoration:none" href="#/s/${s}/${v}"><strong class="or">${esc(idx[s - 1][1])} ${s}:${v}</strong>${bloc(...x)}</a>`).join('');
  };
}

async function vueSourate(s, v) {
  s = +s; const idx = await charge('index'); if (!idx[s - 1]) return location.replace('#/coran');
  const q = await charge(`q${s}`), [ar, n, fr, type, nb] = idx[s - 1], fav = new Set(E.favoris);
  const bas = s !== 1 && s !== 9 ? (await charge('q1'))[0] : null;
  page.innerHTML = `<div class="titre-sourate">${MOTIF}<div class="tete"><a class="rond" href="#/coran" aria-label="Retour aux sourates">${ico('back')}</a><span style="flex:1"></span><a class="rond" href="#/reglages" aria-label="Réglages">${ico('gear')}</a></div>
      <p class="ar" lang="ar">${esc(ar)}</p><h1>${esc(n)}</h1><p class="doux">${esc(fr)}, ${nb} versets, ${type === 'meccan' ? 'La Mecque' : 'Médine'}</p>
      <div class="rang"><button class="plein" id="tout">${ico('play')}Toute la sourate</button><button class="vide" id="voix">${esc(nomVoix())}</button></div></div>
    <div class="colle"><div class="choix" role="group" aria-label="Textes affichés">${[['ar', 'Arabe'], ['ph', 'Phonétique'], ['fr', 'Français']].map(([k, t]) => `<button data-k="${k}" aria-pressed="${E[k]}">${t}</button>`).join('')}</div></div>
    ${bas ? `<div class="basmala"><p class="ar" lang="ar">${esc(bas[0])}</p><p class="ph">${phon(bas[1])}</p></div>` : ''}
    ${q.map((x, i) => `<article class="verset" id="v${i + 1}"><span class="num">${ico('star')}${i + 1}</span>${bloc(...x)}
      <div class="outils"><button class="rond" data-a="son" aria-label="Écouter le verset ${i + 1}">${ico('play')}</button><button class="rond ${fav.has(`${s}:${i + 1}`) ? 'actif' : ''}" data-a="fav" aria-label="Garder le verset ${i + 1}">${ico('mark')}</button><button class="rond" data-a="copie" aria-label="Copier le verset ${i + 1}">${ico('copy')}</button><button class="vide tafsir" data-a="ex">Exégèse</button></div></article>`).join('')}
    <div class="rang" style="justify-content:space-between;margin-top:24px">${s > 1 ? `<a class="vide" href="#/s/${s - 1}">${ico('back')}${esc(idx[s - 2][1])}</a>` : '<span></span>'}${s < 114 ? `<a class="vide" href="#/s/${s + 1}">${esc(idx[s][1])}${ico('next')}</a>` : ''}</div>`;
  $('#tout').onclick = () => joue(s, 1, true);
  $('#voix').onclick = () => choisirVoix();
  $$('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k; if (E[k] && ['ar', 'ph', 'fr'].filter(x => E[x]).length === 1) return avis('Garde au moins un texte affiché.');
    const haut = $$('.verset').find(x => x.getBoundingClientRect().bottom > 90); E[k] = !E[k]; b.setAttribute('aria-pressed', E[k]); garde(); applique(); if (scrollY > 300) haut?.scrollIntoView();
  });
  page.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const i = +b.closest('.verset').id.slice(1), x = q[i - 1], c = `${s}:${i}`;
    if (b.dataset.a === 'son') joue(s, i, false);
    if (b.dataset.a === 'ex') exegese(s, i);
    if (b.dataset.a === 'copie') navigator.clipboard?.writeText(`${x[0]}\n\n${x[1]}\n\n${x[2]}\n\n${n}, ${c}`).then(() => avis('Verset copié'), () => avis('La copie n’est pas autorisée ici')) ?? avis('La copie n’est pas autorisée ici');
    if (b.dataset.a === 'fav') { const a = E.favoris.includes(c); E.favoris = a ? E.favoris.filter(y => y !== c) : [...E.favoris, c]; b.classList.toggle('actif', !a); garde(); avis(a ? 'Verset retiré' : 'Verset gardé'); }
  };
  if (v) $(`#v${+v}`)?.scrollIntoView();
  marque();
  let att; surDefile = () => { clearTimeout(att); att = setTimeout(() => { const h = $$('.verset').find(x => x.getBoundingClientRect().bottom > 140); if (h && scrollY > 200) { E.dernier = { s, v: +h.id.slice(1) }; garde(); } }, 250); };
}
let surDefile = null; addEventListener('scroll', () => surDefile?.(), { passive: true });

const EXEGESES = { k: 'Ibn Kathir', s: 'As-Saadi', m: 'En bref' };
async function exegese(s, v) {
  const [idx, t, q] = await Promise.all([charge('index'), charge(`t${s}`), charge(`q${s}`)]);
  ouvre(`${idx[s - 1][1]}, verset ${v}`, `<div class="choix" role="tablist">${Object.entries(EXEGESES).map(([k, n]) => `<button role="tab" data-t="${k}">${n}</button>`).join('')}</div><div style="margin-top:14px">${bloc(...q[v - 1])}</div><div class="tafsir-texte" role="tabpanel" style="margin-top:18px"></div>`);
  const montre = k => {
    E.exegese = k; garde(); $$('[data-t]', feuille).forEach(b => b.setAttribute('aria-selected', b.dataset.t === k));
    const z = $('.tafsir-texte', feuille); let h;
    if (k === 'k') {
      const d = t.h[v - 1], f = t.h.lastIndexOf(d) + 1;
      h = d ? `<h3 class="or" style="margin-bottom:10px">${f > d ? `Versets ${d} à ${f}` : `Verset ${v}`}</h3>${t.k[d].map(p => `<p>${esc(p)}</p>`).join('')}<p class="source">Tafsir d'Ibn Kathir, version française abrégée. Le livre a été numérisé automatiquement : il reste des fautes de frappe.</p>` : '<p>Pas de commentaire pour ce verset.</p>';
    } else if (k === 's') {
      const c = Object.keys(t.s).map(Number).filter(x => x <= v).at(-1);
      h = c ? `<p>${esc(t.s[c])}</p><p class="source">Tafsir de 'Abd ar-Rahmân As-Saadi, traduit de l'arabe par Claude. Traduction non relue par un spécialiste.</p>` : `<p>Le commentaire d'As-Saadi n'est pas encore traduit pour cette sourate. Il est disponible pour les sourates 1, 103 et 105 à 114.</p><p>Ibn Kathir et l'explication en bref couvrent ce verset.</p>`;
    } else h = `<p>${esc(t.m[v - 1])}</p><p class="source">Al-Moukhtasar, l'exégèse abrégée du Coran, édition française du Centre Tafsir.</p>`;
    z.innerHTML = h;
  };
  $$('[data-t]', feuille).forEach(b => b.onclick = () => montre(b.dataset.t)); montre(E.exegese);
}

async function vueFavoris() {
  const idx = await charge('index');
  const l = await Promise.all(E.favoris.map(async c => { const [s, v] = c.split(':'); return [s, v, (await charge(`q${s}`))[v - 1]]; }));
  page.innerHTML = `<header class="tete"><a class="rond" href="#/coran" aria-label="Retour">${ico('back')}</a><h1>Mes versets gardés</h1></header>` + (l.length ? l.map(([s, v, x]) => `<a class="verset" style="display:block;text-decoration:none" href="#/s/${s}/${v}"><strong class="or">${esc(idx[s - 1][1])} ${s}:${v}</strong>${bloc(...x)}</a>`).join('') : '<p class="doux">Touche le signet sous un verset pour le retrouver ici.</p>');
}

/* ---------- accueil ---------- */
const DU_JOUR = ['2:286', '13:28', '39:53', '2:152', '65:3', '3:139', '94:5', '40:60', '2:186', '14:7', '50:16', '29:69', '2:153', '93:5', '16:97', '20:114', '49:13', '33:41', '3:173', '17:80', '25:74', '59:22', '64:11', '8:46', '7:56', '41:34', '2:45', '35:15', '21:87', '10:62'];
const JOUR = () => new Date().toLocaleDateString('en-CA');
function compteDuJour(ch) { if (E.compte.jour !== JOUR()) E.compte = { jour: JOUR(), f: {} }; return ch ? ch[2].filter(x => E.compte.f[x[0]] >= x[5]).length : 0; }
let tic;
async function vueAccueil() {
  const [l, idx, dh] = await Promise.all([lieu(), charge('index'), charge('dhikr')]), j = jourDe(l.tz), h = horaires(l, j);
  const der = E.dernier, vj = DU_JOUR[Math.floor(Date.now() / 864e5) % DU_JOUR.length].split(':'), qv = (await charge(`q${vj[0]}`))[vj[1] - 1];
  document.body.classList.add('debut');
  const X = 170, Y = 172, R = 150, a = +h.fajr, z = +h.isha, pt = t => { const g = Math.PI * (1 - (t - a) / (z - a)); return [X + R * Math.cos(g), Y - R * Math.sin(g)]; };
  const soir = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: l.tz }).format(Date.now()) >= 15;
  const tuile = (n, t, i) => { const c = dh.find(x => x[0] === n); return `<a class="tuile" href="#/dhikr/${n}">${ico(i)}<span><strong>${t}</strong><span class="doux">${compteDuJour(c)} sur ${c[2].length} aujourd'hui</span></span></a>`; };
  page.innerHTML = `<div class="arche">${MOTIF}<div class="barre"><button class="lieu">${ico('pin')}<span>${esc(l.nom)}${l.devine ? ', à confirmer' : ''}</span></button><a class="rond" href="#/reglages" aria-label="Réglages">${ico('gear')}</a></div>
      <svg class="ciel" viewBox="0 0 340 184" aria-hidden="true"><defs><linearGradient id="g"><stop stop-color="#80662f"/><stop offset=".5" stop-color="#f4dc9f"/><stop offset="1" stop-color="#80662f"/></linearGradient><radialGradient id="lueur"><stop stop-color="#f4dc9f" stop-opacity=".75"/><stop offset="1" stop-color="#f4dc9f" stop-opacity="0"/></radialGradient></defs>
        <path d="M20 172A150 150 0 0 1 320 172" fill="none" stroke="url(#g)" stroke-width="1.5"/><path d="M4 172h332" stroke="#80662f" stroke-width="1"/>
        ${PRIERES.map(([k]) => { const [x, y] = pt(+h[k]); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${k === 'sunrise' ? 2.5 : 4.5}" fill="#0f3324" stroke="#d9b25f" stroke-width="1.5"/>`; }).join('')}<g id="astre"></g></svg>
      <div class="compte"><p class="doux">Prochaine prière</p><p class="nom"></p><p class="reste" role="timer"></p></div>
      <div class="heures">${PRIERES.map(([k, n]) => `<div data-p="${k}">${n}<b>${heure(h[k], l.tz)}</b></div>`).join('')}</div><p class="dates">${dateFr(j)}<br>${esc(dateHijri(j))}</p></div>
    <section class="bloc"><a class="reprendre" href="${der ? `#/s/${der.s}/${der.v}` : '#/s/1'}"><span class="t"><strong>${der ? 'Reprendre ma lecture' : 'Commencer la lecture'}</strong>${der ? `${esc(idx[der.s - 1][1])}, verset ${der.v}` : 'Al-Fâtiha, l’ouverture'}</span>${ico('next')}</a></section>
    <section class="bloc"><h2>Dhikr du jour</h2><div class="duo">${tuile(28, soir ? 'Dhikr du soir' : 'Dhikr du matin', 'sun')}${tuile(26, 'Après la prière', 'beads')}${tuile(29, 'Avant de dormir', 'star')}<a class="tuile" href="#/qibla">${ico('pin')}<span><strong>Qibla</strong><span class="doux">Direction de la Kaaba</span></span></a></div></section>
    <section class="bloc"><h2>Verset du jour</h2><a class="verset-jour" style="display:block;text-decoration:none" href="#/s/${vj[0]}/${vj[1]}">${`<p class="ar" lang="ar">${esc(qv[0])}</p><p class="ph">${phon(qv[1])}</p><p class="fr">${esc(qv[2])}</p>`}<p class="source" style="margin-bottom:0">${esc(idx[vj[0] - 1][1])}, ${vj[0]}:${vj[1]}</p></a></section>`;
  $('.lieu').onclick = choisirVille;
  const bat = () => {
    if (!$('.compte')) return clearInterval(tic);
    const t = Date.now(); if (+jourDe(l.tz, t) !== +j) { clearInterval(tic); return affiche(); }
    const p = prochaine(l, t), r = Math.max(0, Math.ceil((p.t - t) / 1000)), hh = Math.floor(r / 3600), mm = Math.floor(r / 60) % 60;
    $('.compte .nom').textContent = p.n; $('.compte .reste').textContent = `dans ${hh ? hh + ' h ' : ''}${hh ? String(mm).padStart(2, '0') : mm} min ${String(r % 60).padStart(2, '0')} s`;
    $$('[data-p]').forEach(d => d.classList.toggle('prochaine', d.dataset.p === p.k && !p.demain));
    const jourEnCours = t > +h.sunrise && t < +h.maghrib, [x, y] = pt(Math.min(z, Math.max(a, t)));
    $('#astre').innerHTML = `<circle cx="${x}" cy="${y}" r="24" fill="url(#lueur)"/>` + (jourEnCours ? `<circle cx="${x}" cy="${y}" r="9" fill="#f4dc9f"/>` : `<path transform="translate(${x} ${y})" d="M3-9a9 9 0 1 0 6 13A8 8 0 0 1 3-9z" fill="#f4dc9f"/>`);
  };
  clearInterval(tic); bat(); tic = setInterval(bat, 1000);
}

/* ---------- prière et qibla ---------- */
/* prière précédente et prochaine, pour les jauges */
function encadre(l, t = Date.now()) {
  const j = jourDe(l.tz, t), tout = [-1, 0, 1].flatMap(n => { const h = horaires(l, plusJours(j, n)); return PRIERES.filter(p => p[0] !== 'sunrise').map(p => ({ k: p[0], n: p[1], t: +h[p[0]] })); });
  const x = tout.findIndex(p => p.t > t); return [tout[x - 1], tout[x]];
}
const reste = ms => { const m = Math.max(0, Math.ceil(ms / 6e4)), h = Math.floor(m / 60); return h ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
async function vuePriere() {
  const l = await lieu(), q = qibla(l.la, l.lo); let j = jourDe(l.tz); const auj = +j, h0 = horaires(l, j), hj = dateHijri(j).split(' '), hw = Date.now() < +h0.isha ? h0 : horaires(l, plusJours(j, 1)); // après 'Icha, le widget montre demain
  const T = 2 * Math.PI * 52, lever = +h0.sunrise, coucher = +h0.maghrib;
  // courbe du soleil : 0 = lever, 1 = coucher ; elle déborde sous l'horizon de chaque côté
  const cx = u => 10 + 130 * (u + .12) / 1.24, cy = u => 42 - 34 * Math.sin(Math.PI * u), pts = Array.from({ length: 63 }, (_, i) => { const u = -.12 + i / 50; return `${cx(u).toFixed(1)} ${cy(u).toFixed(1)}`; }).join('L');
  const graduations = Array.from({ length: 36 }, (_, i) => `<path d="M60 ${i % 9 ? 9 : 6}V14" transform="rotate(${i * 10} 60 60)"/>`).join('');
  page.innerHTML = `<header class="tete"><h1>Prière</h1><a class="rond" href="#/reglages" aria-label="Réglages">${ico('gear')}</a></header>
    <button class="lieu or">${ico('pin')}<span>${esc(l.nom)}${l.devine ? ', à confirmer' : ''}</span></button>
    <div class="widgets">
      <section class="widget large ciel-w" aria-label="Prochaine prière"><svg class="etoiles" viewBox="0 0 350 170" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${[[24, 30, 1], [70, 16, 1.4], [118, 44, .9], [160, 20, 1.1], [205, 52, 1.3], [246, 14, .9], [290, 38, 1.5], [326, 20, 1], [312, 78, 1], [186, 84, .8]].map(([x, y, a]) => `<circle cx="${x}" cy="${y}" r="${a}"/>`).join('')}</svg>
        <div class="haut"><div><p class="etiquette">Prochaine prière</p><p class="w-nom" id="wn"></p></div><div class="droite"><p class="w-heure" id="wh"></p><p id="wr" role="timer"></p></div></div>
        <div class="w-heures">${PRIERES.map(([k, n]) => `<div data-w="${k}">${ico('p-' + k)}<b>${heure(hw[k], l.tz)}</b><span>${n}</span></div>`).join('')}</div></section>
      <section class="widget" aria-label="Temps restant"><svg class="jauge" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="fond"/><circle cx="60" cy="60" r="52" class="arc" id="wa" transform="rotate(-90 60 60)"/></svg><div class="dans"><span id="wi"></span><b id="wt"></b><span class="doux" id="wd"></span></div></section>
      <a class="widget cap" href="#/qibla" aria-label="Qibla, ${Math.round(q)} degrés"><svg class="jauge" viewBox="0 0 120 120" aria-hidden="true"><g class="trait">${graduations}</g><text x="60" y="27">N</text><g transform="rotate(${q} 60 60)"><path d="M60 14l9 40h-18z" class="aiguille"/><path d="M60 106l9-40h-18z" class="contre"/></g><circle cx="60" cy="60" r="19" class="moyeu"/></svg><div class="dans"><b class="deg">${Math.round(q)}°</b></div><span class="coin">Qibla</span></a>
      <section class="widget soleil" aria-label="Lever et coucher du soleil"><p class="etiquette">${ico('p-maghrib')}<span id="wsl"></span></p><p class="w-moyen" id="wsh"></p><svg viewBox="0 0 150 60" aria-hidden="true"><path d="M${pts}" class="courbe"/><path d="M4 42h142" class="horizon"/><circle r="6" id="wso"/></svg><p class="doux" id="wsb"></p></section>
      <section class="widget date" aria-label="Date"><p class="etiquette">${esc(new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(j))}</p><p class="w-jour">${esc(hj[0] || j.getDate())}</p><p class="w-mois">${esc(hj.slice(1, -1).join(' '))}</p><p class="doux">${esc(hj.at(-1))}, ${esc(new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(j))}</p></section>
    </div>
    <a class="vide" href="#/widgets" style="width:100%;margin-top:14px">Mettre ces widgets sur l'écran d'accueil</a>
    <section class="bloc"><h2>Horaires par jour</h2><div id="hj"></div></section>
    <div class="rang" style="margin-top:20px"><button class="vide" id="cal">Ajouter au calendrier</button></div>
    <p class="source">Le calendrier de ton téléphone te prévient à chaque prière pendant 30 jours. Fajr et 'Icha à 12°, 'Asr selon l'école malikite. Tu peux ajuster chaque heure à ta mosquée dans les réglages.</p>`;
  const dessine = () => {
    const h = horaires(l, j), p = prochaine(l), nuit = +horaires(l, plusJours(j, 1)).fajr - h.maghrib;
    $('#hj').innerHTML = `<div class="jour"><button class="rond" data-d="-1" aria-label="Jour précédent">${ico('back')}</button><div><strong>${dateFr(j)}</strong><p class="doux petit">${esc(dateHijri(j))}</p></div><button class="rond" data-d="1" aria-label="Jour suivant">${ico('next')}</button></div>` +
      PRIERES.map(([k, n, ar, ph]) => `<div class="priere ${k === 'sunrise' ? 'mineure' : ''} ${+j === auj && p.k === k && !p.demain ? 'prochaine' : ''}"><span class="t"><strong>${n}</strong> <span class="doux petit">${phon(ph)}</span></span><span class="ar" lang="ar">${ar}</span><b>${heure(h[k], l.tz)}</b></div>`).join('') +
      `<div class="priere mineure"><span class="t">Dernier tiers de la nuit</span><b>${heure(new Date(+h.maghrib + nuit * 2 / 3), l.tz)}</b></div>`;
    $$('[data-d]').forEach(b => b.onclick = () => { j = plusJours(j, +b.dataset.d); dessine(); });
  };
  let cle = '';
  const bat = () => {
    if (!$('#wn')) return clearInterval(tic);
    const t = Date.now(); if (+jourDe(l.tz, t) !== auj) { clearInterval(tic); return affiche(); }
    const [av, ap] = encadre(l, t), part = (t - av.t) / (ap.t - av.t), dans = reste(ap.t - t);
    $('#wr').textContent = `dans ${dans}`; $('#wt').textContent = dans; $('#wa').setAttribute('stroke-dasharray', `${T * (1 - part)} ${T}`);
    if (cle !== ap.k + av.k) {
      if (cle) return affiche(); cle = ap.k + av.k;
      $('#wn').textContent = ap.n; $('#wh').textContent = heure(new Date(ap.t), l.tz); $('#wd').textContent = `avant ${ap.n}`; $('#wi').innerHTML = ico('p-' + ap.k);
      $$('[data-w]').forEach(d => { d.classList.toggle('active', d.dataset.w === ap.k && +hw[d.dataset.w] === ap.t); d.classList.toggle('passee', +hw[d.dataset.w] <= t); });
    }
    $('.ciel-w').dataset.ciel = t < +h0.fajr || t >= +h0.isha ? 'nuit' : t < lever + 27e5 ? 'aube' : t < +h0.asr ? 'jour' : t < coucher - 27e5 ? 'apresmidi' : 'soir';
    const u = Math.max(-.12, Math.min(1.12, (t - lever) / (coucher - lever))), o = $('#wso'); o.setAttribute('cx', cx(u)); o.setAttribute('cy', cy(u)); o.setAttribute('class', u >= 0 && u <= 1 ? 'haut' : 'bas');
    const monte = t < lever, passe = t >= coucher, demain = passe ? horaires(l, plusJours(jourDe(l.tz, t), 1)) : null;
    $('#wsl').textContent = monte || passe ? 'Lever' : 'Coucher'; $('#wsh').textContent = heure(monte ? h0.sunrise : passe ? demain.sunrise : h0.maghrib, l.tz);
    $('#wsb').textContent = monte || passe ? `Coucher ${heure(passe ? demain.maghrib : h0.maghrib, l.tz)}` : `Lever ${heure(h0.sunrise, l.tz)}`;
  };
  dessine(); clearInterval(tic); bat(); tic = setInterval(bat, 1000);
  $('.lieu').onclick = choisirVille; $('#cal').onclick = calendrier;
}
/* ---------- widgets de l'écran d'accueil (application Scriptable) ---------- */
function scriptWidget(l) {
  const site = new URL('./', location.href.split('#')[0]).href, C = { nom: l.nom, la: +l.la.toFixed(3), lo: +l.lo.toFixed(3), tz: l.tz, ecarts: E.ecarts, hijri: E.hijri, theme: E.theme, site };
  return `// Noûr, widgets de prière. Colle ce script dans Scriptable.
const C = ${JSON.stringify(C)};
const fm = FileManager.local(), dossier = fm.documentsDirectory();
async function code(nom, repere) {
  const f = fm.joinPath(dossier, "nour-" + nom), la = fm.fileExists(f);
  if (!la || config.runsInApp || Date.now() - fm.modificationDate(f) > 864e5) {
    try {
      const r = new Request(C.site + nom + "?" + Date.now()); r.timeoutInterval = 12;
      const t = await r.loadString();
      if (t.includes(repere)) fm.writeString(f, t);
    } catch (e) { if (!la) throw new Error("Connecte-toi à internet pour la première ouverture."); }
  }
  const m = { exports: {} };
  try { new Function("module", "exports", fm.readString(f))(m, m.exports); return m.exports; }
  catch (e) { return importModule(f); }
}
const adhan = await code("adhan.umd.js", "PrayerTimes");
const nour = await code("nour-widget.js", "NOUR-WIDGET");
await nour.lance(C, adhan);
`;
}
async function vueWidgets() {
  const l = await lieu(), W = [['priere', 'Prochaine prière', 'moyen, le rectangle'], ['temps', 'Temps restant', 'petit'], ['qibla', 'Qibla', 'petit'], ['soleil', 'Soleil', 'petit'], ['date', 'Date', 'petit']];
  page.innerHTML = `<header class="tete"><a class="rond" href="#/priere" aria-label="Retour">${ico('back')}</a><h1>Widgets iPhone</h1></header>
    <p>Mets tes horaires sur l'écran d'accueil avec Scriptable, une application gratuite. L'installation se fait une seule fois.</p>
    <ol class="marche"><li><strong>Vérifie ta ville</strong><button class="vide" id="ville">${ico('pin')}${esc(l.nom)}${l.devine ? ', à confirmer' : ''}</button></li>
      <li><strong>Installe Scriptable</strong><a class="vide" href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">Ouvrir l'App Store</a></li>
      <li><strong>Copie le script</strong><button class="plein" id="copie">${ico('copy')}Copier le script</button></li>
      <li><strong>Colle-le dans Scriptable</strong><p>Touche + en haut à droite, puis colle. Touche le titre en haut et nomme-le « Nour ». Touche ensuite ▶ : une liste de widgets doit apparaître.</p></li>
      <li><strong>Ajoute un widget</strong><p>Sur l'écran d'accueil, appuie longtemps sur un endroit vide, puis touche Modifier et Ajouter un widget. Cherche Scriptable et choisis la taille.</p></li>
      <li><strong>Choisis lequel afficher</strong><p>Appuie longtemps sur le widget, puis touche Modifier le widget. Dans Script, choisis Nour. Dans Parameter, écris un de ces mots :</p>
        <ul class="liste">${W.map(([m, n, t]) => `<li class="reglage"><span><strong class="or">${m}</strong><br><span class="doux petit">${n}, format ${t}</span></span><button class="rond" data-m="${m}" aria-label="Copier le mot ${m}">${ico('copy')}</button></li>`).join('')}</ul></li></ol>
    <p class="source">Recommence les étapes 5 et 6 pour chaque widget. Si tu changes de ville, d'ajustement ou d'apparence, copie à nouveau le script et remplace l'ancien. Sur l'écran d'accueil, la qibla montre un angle fixe depuis le nord : elle ne tourne pas avec le téléphone. L'iPhone décide du moment où les widgets se mettent à jour, mais le compte à rebours avance tout seul.</p>`;
  const copie = (t, m) => (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => avis(m), () => { ouvre('Copie à la main', '<p>Sélectionne tout le texte, puis copie-le.</p><textarea id="zt" readonly rows="14"></textarea>'); $('#zt').value = t; $('#zt').select(); });
  $('#ville').onclick = choisirVille; $('#copie').onclick = () => copie(scriptWidget(l), 'Script copié');
  $$('[data-m]').forEach(b => b.onclick = () => copie(b.dataset.m, `« ${b.dataset.m} » copié`));
}
let arretBoussole = null;
async function vueQibla() {
  const l = await lieu(), q = qibla(l.la, l.lo);
  const traits = Array.from({ length: 72 }, (_, i) => `<path d="M150 ${i % 6 ? 24 : 18}V30" transform="rotate(${i * 5} 150 150)" stroke="#80662f"/>`).join('');
  page.innerHTML = `<header class="tete"><a class="rond" href="#/priere" aria-label="Retour">${ico('back')}</a><h1>Qibla</h1></header><button class="lieu or">${ico('pin')}<span>${esc(l.nom)}${l.devine ? ', à confirmer' : ''}</span></button>
    <svg class="boussole" viewBox="0 0 300 300" role="img" aria-label="La qibla est à ${Math.round(q)} degrés depuis le nord"><circle class="halo" cx="150" cy="150" r="148" fill="none" stroke="#f4dc9f" stroke-width="4"/>
      <g class="cadran"><circle cx="150" cy="150" r="138" fill="#0a1d14" stroke="#80662f"/>${traits}<text x="150" y="52">N</text><text x="253" y="155">E</text><text x="150" y="262">S</text><text x="47" y="155">O</text>
        <g transform="rotate(${q} 150 150)"><path d="M150 150V70" stroke="#d9b25f" stroke-width="3"/><path d="M136 60h28v26h-28z" fill="#05100b" stroke="#d9b25f" stroke-width="1.500"/><path d="M136 68h28" stroke="#f4dc9f" stroke-width="3"/><path d="M150 40l9 14h-18z" fill="#f4dc9f"/></g></g>
      <circle cx="150" cy="150" r="6" fill="#d9b25f"/><path d="M150 0l7 12h-14z" fill="#d9b25f"/></svg>
    <h2 class="centre or" id="qe">${Math.round(q)} degrés depuis le nord</h2><p class="centre doux" id="qt" style="margin:6px 0 16px">Active la boussole puis tourne sur toi-même.</p><p class="centre"><button class="plein" id="qb">Activer la boussole</button></p>
    <p class="source">Pose le téléphone à plat, loin du métal et des aimants. Si l'aiguille saute, fais un huit dans l'air avec le téléphone.</p>`;
  $('.lieu').onclick = choisirVille;
  let cumul = 0, recu = false, dernier = 0;
  const suit = e => {
    const cap = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null); if (cap == null || isNaN(cap)) return;
    recu = true; const t = -cap; cumul += ((t - cumul) % 360 + 540) % 360 - 180; if (Date.now() - dernier < 40) return; dernier = Date.now();
    const c = $('.cadran'); if (!c) return; c.style.transform = `rotate(${cumul}deg)`;
    const d = ((q - cap) % 360 + 540) % 360 - 180, bon = Math.abs(d) < 4; page.classList.toggle('aligne', bon);
    $('#qe').textContent = bon ? 'Tu es face à la qibla' : `Tourne de ${Math.round(Math.abs(d))}° vers la ${d > 0 ? 'droite' : 'gauche'}`;
    $('#qt').textContent = e.webkitCompassAccuracy > 25 ? 'Boussole peu précise : fais un huit avec le téléphone.' : `Qibla à ${Math.round(q)}° depuis le nord`;
  };
  $('#qb').onclick = async () => {
    try { if (window.DeviceOrientationEvent?.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return avis('Accès à la boussole refusé'); } catch { return avis('La boussole n’est pas accessible ici'); }
    const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; addEventListener(ev, suit);
    arretBoussole = () => { removeEventListener(ev, suit); page.classList.remove('aligne'); arretBoussole = null; };
    $('#qb').hidden = true; setTimeout(() => { if (!recu && $('#qt')) $('#qt').textContent = 'Pas de boussole détectée. Oriente-toi avec l’angle indiqué depuis le nord.'; }, 2500);
  };
}

/* ---------- dhikr ---------- */
const ROUTINES = [[28, 'Matin et soir', 'sun'], [26, 'Après la prière', 'beads'], [29, 'Avant de dormir', 'star'], [2, 'Au réveil', 'sun']];
async function vueDhikr() {
  const d = await charge('dhikr');
  const l = c => c.map(c => `<li><a class="ligne" href="#/dhikr/${c[0]}"><span class="num">${ico('star')}${c[0]}</span><span class="t"><strong>${esc(c[1])}</strong><span class="doux">${c[2].length} invocation${c[2].length > 1 ? 's' : ''}</span></span></a></li>`).join('') || '<li class="doux" style="padding:16px 0">Aucune invocation trouvée.</li>';
  page.innerHTML = `<header class="tete"><h1>Dhikr</h1><a class="rond" href="#/reglages" aria-label="Réglages">${ico('gear')}</a></header><a class="reprendre" href="#/chapelet"><span class="t"><strong>Chapelet</strong>Compter d'un toucher</span>${ico('beads')}</a>
    <section class="bloc"><h2>À faire aujourd'hui</h2><div class="duo">${ROUTINES.map(([n, t, i]) => { const c = d.find(x => x[0] === n); return `<a class="tuile" href="#/dhikr/${n}">${ico(i)}<span><strong>${t}</strong><span class="doux">${compteDuJour(c)} sur ${c[2].length} faits</span></span></a>`; }).join('')}</div></section>
    <section class="bloc"><h2>Toutes les occasions</h2><label class="champ">${ico('search')}<span class="sr">Rechercher</span><input type="search" placeholder="Voyage, maladie, repas…" autocomplete="off" id="q"></label><ul class="liste" id="ls">${l(d)}</ul></section><p class="source">D'après « La Citadelle du musulman » de Saïd Al-Qahtani.</p>`;
  $('#q').oninput = e => { const q = norme(e.target.value); $('#ls').innerHTML = l(d.filter(c => norme(c[1]).includes(q) || q.length > 2 && c[2].some(x => norme(x[3]).includes(q)))); };
}
async function vueInvocations(n) {
  const d = await charge('dhikr'), c = d.find(x => x[0] === +n); if (!c) return location.replace('#/dhikr');
  compteDuJour();
  page.innerHTML = `<header class="tete"><a class="rond" href="#/dhikr" aria-label="Retour">${ico('back')}</a><h1 style="font-size:24px">${esc(c[1])}</h1></header>` + c[2].map(([i, ar, ph, fr, ref, r, vs]) => { const f = Math.min(r, E.compte.f[i] || 0); return `<article class="invocation">${bloc(ar, ph, fr)}
      ${vs ? `<button class="vide" data-vs="${i}" style="margin-top:12px" aria-expanded="false">Lire les versets en entier</button><div class="versets" hidden>${vs.map(([c, a, p, t]) => `<div class="v"><strong class="or">${c}</strong>${bloc(a, p, t)}</div>`).join('')}</div>` : ''}
      ${/\.\.\.|…/.test(ar) && !vs ? '<p class="source">Le livre source abrège ce texte à cet endroit.</p>' : ''}<p class="source">${esc(ref)}</p>
      <button class="compteur ${f >= r ? 'fini' : ''}" data-i="${i}" data-r="${r}"><span>${f >= r ? 'Fait' : r > 1 ? `À dire ${r} fois` : 'Toucher quand c’est dit'}</span><span class="n">${f >= r ? ico('check') : r - f}</span></button></article>`; }).join('');
  page.onclick = e => {
    const v = e.target.closest('[data-vs]'); if (v) { const z = v.nextElementSibling; z.hidden = !z.hidden; v.setAttribute('aria-expanded', !z.hidden); v.textContent = z.hidden ? 'Lire les versets en entier' : 'Masquer les versets'; return; }
    const b = e.target.closest('.compteur'); if (!b) return; compteDuJour();
    const i = b.dataset.i, r = +b.dataset.r, f = E.compte.f[i] >= r ? 0 : (E.compte.f[i] || 0) + 1; E.compte.f[i] = f; garde(); navigator.vibrate?.(12);
    b.classList.toggle('fini', f >= r); b.firstElementChild.textContent = f >= r ? 'Fait' : r > 1 ? `À dire ${r} fois` : 'Toucher quand c’est dit'; b.lastElementChild.innerHTML = f >= r ? ico('check') : r - f;
  };
}
const FORMULES = [['سُبْحَانَ اللهِ', 'Soubḥâna llâh', 'Gloire à Allah'], ['الْحَمْدُ لِلَّهِ', 'Al-ḥamdou lillâh', 'Louange à Allah'], ['اللهُ أَكْبَرُ', 'Allâhou akbar', 'Allah est le Plus Grand'], ['لَا إِلَهَ إِلَّا اللهُ', 'Lâ ilâha illa llâh', "Il n'y a de divinité qu'Allah"], ['أَسْتَغْفِرُ اللهَ', 'Astaghfirou llâh', 'Je demande pardon à Allah']];
function vueChapelet() {
  const C = E.chapelet;
  const dessine = () => {
    const f = FORMULES[C.f || 0], T = 2 * Math.PI * 92, part = C.n % C.but || (C.n ? C.but : 0);
    page.innerHTML = `<header class="tete"><a class="rond" href="#/dhikr" aria-label="Retour">${ico('back')}</a><h1>Chapelet</h1></header><div class="centre"><p class="ar" lang="ar" style="text-align:center">${f[0]}</p><p class="ph">${phon(f[1])}</p><p class="doux">${esc(f[2])}</p></div>
      <button class="chapelet" aria-label="Compter, ${C.n} fait"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" fill="#0f2e20" stroke="#25382e" stroke-width="8"/><circle cx="100" cy="100" r="92" fill="none" stroke="#d9b25f" stroke-width="8" stroke-linecap="${part ? 'round' : 'butt'}" stroke-dasharray="${T * part / C.but} ${T}" transform="rotate(-90 100 100)"/></svg><span class="n" style="position:relative">${C.n}</span></button>
      <div class="choix" role="group" aria-label="Objectif">${[33, 99, 100].map(b => `<button data-b="${b}" aria-pressed="${b === C.but}">${b}</button>`).join('')}</div><div class="rang" style="justify-content:center;margin-top:16px"><button class="vide" id="fs">Autre formule</button><button class="vide" id="rz">Remettre à zéro</button></div>`;
    $('.chapelet').onclick = () => { C.n++; navigator.vibrate?.(C.n % C.but ? 10 : 60); garde(); dessine(); if (C.n % C.but === 0) avis(`${C.n}, objectif atteint`); $('.chapelet').focus({ preventScroll: true }); };
    $$('[data-b]').forEach(b => b.onclick = () => { C.but = +b.dataset.b; garde(); dessine(); });
    $('#fs').onclick = () => { C.f = ((C.f || 0) + 1) % FORMULES.length; C.n = 0; garde(); dessine(); }; $('#rz').onclick = () => { C.n = 0; garde(); dessine(); };
  };
  dessine();
}

/* ---------- prophètes ---------- */
const EPOQUES = [['Les premiers temps', 'adam idris nouh'], ['Les peuples anciens', 'houd salih'], ['Ibrahim et sa famille', 'ibrahim lout ismail ishaq yaqoub youssouf'], ['L’endurance et la justice', 'ayyoub chouayb'], ['Moussa et ceux d’après lui', 'moussa haroun dhoulkifl dawoud soulayman ilyas alyasa younous'], ['Autour de Maryam', 'zakariyya yahya issa'], ['Le dernier prophète', 'muhammad']];
const etapes = p => `${p.s.length} étape${p.s.length > 1 ? 's' : ''}`;
async function vueProphetes() {
  const d = await charge('prophetes'), R = E.recits, lus = d.filter(p => R[p.id] >= p.s.length).length;
  const suite = d.find(p => R[p.id] > 0 && R[p.id] < p.s.length) || d.find(p => !(R[p.id] >= p.s.length)), enCours = suite && R[suite.id] > 0;
  page.innerHTML = `<header class="tete"><h1>Récits des prophètes</h1><a class="rond" href="#/reglages" aria-label="Réglages">${ico('gear')}</a></header>
    ${suite ? `<a class="reprendre" href="#/prophetes/${esc(suite.id)}"><span class="t"><strong>${enCours ? 'Continuer' : 'Lire'} : ${esc(suite.n)}</strong>${enCours ? `Étape ${R[suite.id] + 1} sur ${suite.s.length}` : esc(suite.l)}</span>${ico('next')}</a>` : ''}
    <p class="doux petit" style="margin-top:12px">${lus} récit${lus > 1 ? 's' : ''} lu${lus > 1 ? 's' : ''} sur ${d.length}</p>
    ${EPOQUES.map(([t, ids]) => `<section class="bloc"><h2>${t}</h2><ul class="liste">${ids.split(' ').map(id => { const p = d.find(x => x.id === id), lu = R[id] >= p.s.length; return `<li><a class="ligne" href="#/prophetes/${id}"><span class="t"><strong>${esc(p.n)}</strong><span class="doux">${esc(p.l)}</span></span><span class="nom-ar"><span class="ar" lang="ar">${esc(p.ar.replace('ﷺ', ''))}</span><span class="ph petit">${phon(p.a)}</span></span><span class="etat ${lu ? 'lu' : ''}">${lu ? `${ico('check')}<span class="sr">Lu</span>` : ico('next')}</span></a></li>`; }).join('')}</ul></section>`).join('')}`;
}
const COULEURS = { Hanafite: '#3f9d72', Malikite: '#c79a3c', Chaféite: '#5f93c4', Hanbalite: '#cc7a50' };
async function vueProphete(id) {
  const [d, idx] = await Promise.all([charge('prophetes'), charge('index')]), i = d.findIndex(p => p.id === id), p = d[i]; if (!p) return location.replace('#/prophetes');
  const n = p.s.length, nomRef = ([s, a, b]) => `${idx[s - 1][1]} ${s}:${a}${b > a ? `-${b}` : ''}`;
  let onglet = 'r', k = E.recits[id] >= n ? 0 : E.recits[id] || 0;
  const tabs = [['r', 'Récit'], ...(p.d.length ? [['d', 'Savants']] : []), ...(p.h.length ? [['h', 'Hadiths']] : [])];
  page.innerHTML = `<div class="titre-sourate compact">${MOTIF}<div class="tete"><a class="rond" href="#/prophetes" aria-label="Retour aux récits">${ico('back')}</a><div class="t"><h1>${esc(p.n)}</h1><p class="doux">${esc(p.l)}</p></div><div class="nom-ar"><span class="ar" lang="ar">${esc(p.ar.replace('ﷺ', ''))}</span><span class="ph petit">${phon(p.a)}</span></div></div><p class="bref">${esc(p.b)}</p></div>
    ${tabs.length > 1 ? `<div class="colle"><div class="choix" role="tablist">${tabs.map(([c, t]) => `<button role="tab" data-o="${c}">${t}</button>`).join('')}</div></div>` : ''}<div id="zone" role="tabpanel"></div>`;
  const recit = () => {
    const [t, x, r] = p.s[k], fin = k === n - 1, suivant = d[i + 1];
    return `<div class="etapes" aria-hidden="true">${p.s.map((_, e) => `<i class="${e <= k ? 'fait' : ''}"></i>`).join('')}</div><p class="doux petit">Étape ${k + 1} sur ${n}</p><h2 class="etape-titre" tabindex="-1">${esc(t)}</h2><p class="etape-texte">${esc(x)}</p>
      <button class="vide" data-v aria-expanded="false">${ico('book')}<span>Lire les versets</span></button><p class="doux petit" style="margin-top:8px">${r.map(z => esc(nomRef(z))).join(', ')}</p><div class="versets" hidden></div>
      <div class="pas-a-pas">${k ? `<button class="vide" data-e="-1">${ico('back')}Avant</button>` : '<span></span>'}${fin ? (suivant ? `<a class="plein" data-fin href="#/prophetes/${esc(suivant.id)}">Récit suivant : ${esc(suivant.n)}</a>` : '<a class="plein" data-fin href="#/prophetes">Tous les récits</a>') : `<button class="plein" data-e="1">Suite${ico('next')}</button>`}</div>`;
  };
  const savants = () => p.d.map(([q, a, c], x) => `<details class="question" ${x ? '' : 'open'}><summary><h3>${esc(q)}</h3>${ico('next')}</summary><p class="clair"><strong>En clair</strong>${esc(c)}</p>${a.map(([e, t]) => { const [ec, nom] = e.includes('·') ? e.split('·').map(z => z.trim()) : ['', e]; return `<div class="avis-savant"><i style="--c:${COULEURS[ec] || '#8a9a8d'}"></i><div><strong>${esc(nom)}</strong>${ec ? `<span class="doux petit">École ${esc(ec.toLowerCase())}</span>` : '<span class="doux petit">Exégète, hors des quatre écoles</span>'}<p>${esc(t)}</p></div></div>`; }).join('')}<p class="source">À propos du verset ${esc([...new Set(a.map(z => z[2]))].join(', '))}</p></details>`).join('') + '<p class="source">Avis résumés à partir des tafsirs arabes de chaque auteur. C’est l’avis du savant cité, pas une position officielle de son école.</p>';
  const hadiths = () => p.h.map(([no, t]) => { const c = t.length > 420; return `<div class="hadith"><strong class="or">Sahih Al-Boukhari, n° ${no}</strong><p class="fr">${esc(c ? t.slice(0, t.lastIndexOf(' ', 300)) + '…' : t)}</p>${c ? `<button class="vide suite" data-h="${no}">Lire en entier</button>` : ''}</div>`; }).join('') + '<p class="source">Traduction française non officielle.</p>';
  const dessine = bouge => {
    $$('[data-o]').forEach(b => b.setAttribute('aria-selected', b.dataset.o === onglet));
    $('#zone').innerHTML = onglet === 'r' ? recit() : onglet === 'd' ? savants() : hadiths();
    if (onglet === 'r') { const vu = k === n - 1 ? n : k; if (vu > (E.recits[id] || 0)) { E.recits[id] = vu; garde(); } }
    if (bouge) { scrollTo(0, Math.min(scrollY, $('#zone').offsetTop - 70)); $('.etape-titre')?.focus({ preventScroll: true }); }
  };
  page.onclick = async e => {
    const o = e.target.closest('[data-o]'); if (o) { onglet = o.dataset.o; dessine(true); return; }
    const m = e.target.closest('[data-e]'); if (m) { k += +m.dataset.e; dessine(true); return; }
    const h = e.target.closest('[data-h]'); if (h) { h.previousElementSibling.textContent = p.h.find(x => x[0] === +h.dataset.h)[1]; h.remove(); return; }
    const v = e.target.closest('[data-v]'); if (!v) return; const z = $('.versets', page), r = p.s[k][2];
    if (!z.innerHTML) { const h = (await Promise.all(r.map(async ([s, a, f]) => (await charge(`q${s}`)).slice(a - 1, f).map((x, q) => `<div class="v"><strong class="or">${esc(idx[s - 1][1])} ${s}:${a + q}</strong>${bloc(...x)}</div>`).join('')))).join(''); if (!z.isConnected) return; z.innerHTML = h; }
    z.hidden = !z.hidden; v.setAttribute('aria-expanded', !z.hidden); $('span', v).textContent = z.hidden ? 'Lire les versets' : 'Masquer les versets';
  };
  dessine();
}

/* ---------- réglages ---------- */
let horsLigne = '';
function vueReglages() {
  const inter = (k, t) => `<label class="reglage"><span>${t}</span><input type="checkbox" data-k="${k}" ${E[k] ? 'checked' : ''}></label>`;
  const pas = (k, t, val) => `<div class="reglage"><span>${t}</span><span class="pas"><button data-p="${k}" data-d="-1" aria-label="${t}, moins">−</button><output>${val}</output><button data-p="${k}" data-d="1" aria-label="${t}, plus">+</button></span></div>`;
  const min = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} min`;
  page.innerHTML = `<header class="tete"><button class="rond" id="ret" aria-label="Retour">${ico('back')}</button><h1>Réglages</h1></header>
    <section><h2>Apparence</h2><div class="choix" role="group" aria-label="Apparence" style="margin-top:12px">${[['sombre', 'Sombre'], ['clair', 'Clair'], ['auto', 'Automatique']].map(([k, t]) => `<button data-th="${k}" aria-pressed="${E.theme === k}">${t}</button>`).join('')}</div></section>
    <section class="bloc"><h2>Lecture</h2>${inter('ar', 'Afficher l’arabe')}${inter('ph', 'Afficher la phonétique')}${inter('fr', 'Afficher le français')}${inter('simple', 'Phonétique simplifiée, sans points ni signes')}${pas('tAr', 'Taille de l’arabe', E.tAr)}${pas('tTx', 'Taille du texte', E.tTx)}
      <div style="padding-top:12px">${bloc('بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ', 'Bismi llâhi r-raḥmâni r-raḥîm', 'Au nom d’Allah, le Tout Miséricordieux, le Très Miséricordieux')}</div></section>
    <section class="bloc"><h2>Écoute</h2><div class="reglage"><span>Récitateur</span><button class="vide" id="voix">${esc(nomVoix())}</button></div></section>
    <section class="bloc"><h2>Horaires de prière</h2><div class="reglage"><span>Ville</span><button class="vide" id="ville">${esc(E.lieu?.nom || 'Choisir')}</button></div><p class="source">Ajuste les heures pour suivre celles de ta mosquée.</p>${PRIERES.filter(p => p[0] !== 'sunrise').map(p => pas('e-' + p[0], p[1], min(E.ecarts[p[0]] || 0))).join('')}${pas('hijri', 'Date hégirienne', `${E.hijri > 0 ? '+' : E.hijri < 0 ? '−' : ''}${Math.abs(E.hijri)} j`)}</section>
    <section class="bloc"><h2>Lire la phonétique</h2><ul class="liste">${[['â, î, oû', 'Voyelle longue : tiens-la deux temps.'], ['ou', 'Comme dans « loup ».'], ['r', 'Roulé avec la langue.'], ['gh', 'Le « r » français, du fond de la gorge.'], ['kh', 'La « jota » espagnole.'], ['ḥ', 'Un « h » soufflé et serré, sans râcler.'], ['h', 'Expiré, comme dans l’anglais « house ».'], ['‘', 'La lettre ‘ayn : gorge serrée, avec la voix.'], ['’', 'Petit arrêt de la voix.'], ['th', 'L’anglais « think ».'], ['dh', 'L’anglais « this ».'], ['ch', 'Comme dans « chat ».'], ['q', 'Un « k » prononcé très en arrière.'], ['ṣ, ḍ, ṭ, ẓ', 'S, d, t, dh prononcés pleins, bouche arrondie.'], ['l-, r-, ch-…', 'L’article se lie au mot : r-raḥmân se lit « arrahmân » en liaison.']].map(([a, b]) => `<li class="reglage"><strong class="or" style="min-width:86px">${a}</strong><span style="flex:1">${b}</span></li>`).join('')}</ul><p class="source">La phonétique écrit la prononciation en s'arrêtant à la fin de chaque verset. Elle aide à lire, mais une écoute ou un professeur reste le meilleur guide.</p></section>
    <section class="bloc"><h2>Hors connexion</h2><p id="hl">${esc(horsLigne || 'Les textes s’enregistrent sur le téléphone quand l’application est installée. L’audio a besoin d’internet.')}</p></section>
    <section class="bloc"><h2>Sources</h2><ul class="liste">${[['Texte arabe', 'Coran, lecture Hafs, édition de Médine.'], ['Traduction', 'Muhammad Hamidullah.'], ['Phonétique', 'Calculée pour cette application à partir de l’arabe vocalisé.'], ['Ibn Kathir', 'Version française abrégée, numérisée.'], ['As-Saadi', 'Traduit de l’arabe par Claude pour 12 sourates.'], ['En bref', 'Al-Moukhtasar, Centre Tafsir.'], ['Dhikr', 'La Citadelle du musulman, Saïd Al-Qahtani.'], ['Hadiths', 'Sahih Al-Boukhari, traduction non officielle.'], ['Divergences', 'Tafsirs d’An-Nasafî, Al-Qourtoubî, Ibn Kathîr, Al-Baghawî, Ibn al-Jawzî et At-Tabarî.'], ['Récitations', 'MP3Quran.net pour les sourates entières, EveryAyah.com pour les versets seuls.']].map(([a, b]) => `<li class="ligne"><span class="t"><strong>${a}</strong><span class="doux">${b}</span></span></li>`).join('')}</ul></section>`;
  $$('[data-th]').forEach(b => b.onclick = () => { E.theme = b.dataset.th; garde(); applique(); redessine(`[data-th="${E.theme}"]`); });
  $('#ret').onclick = () => precedent ? history.back() : location.hash = '#/';
  $('#voix').onclick = () => choisirVoix(); $('#ville').onclick = choisirVille;
  $$('[data-k]').forEach(c => c.onchange = () => { const k = c.dataset.k; E[k] = c.checked; if (!E.ar && !E.ph && !E.fr) { E[k] = c.checked = true; avis('Garde au moins un texte affiché.'); } garde(); applique(); if (k === 'simple') redessine(); });
  $$('[data-p]').forEach(b => b.onclick = () => {
    const k = b.dataset.p, d = +b.dataset.d;
    if (k === 'tAr') E.tAr = Math.min(54, Math.max(22, E.tAr + 2 * d)); else if (k === 'tTx') E.tTx = Math.min(26, Math.max(15, E.tTx + d)); else if (k === 'hijri') E.hijri = Math.min(2, Math.max(-2, E.hijri + d)); else { const c = k.slice(2); E.ecarts[c] = Math.min(60, Math.max(-60, (E.ecarts[c] || 0) + d)); }
    garde(); applique(); redessine(`[data-p="${k}"][data-d="${d}"]`);
  });
}
function redessine(cible) { const y = scrollY; vueReglages(); scrollTo(0, y); if (cible) $(cible)?.focus({ preventScroll: true }); }

/* ---------- navigation ---------- */
const ONGLETS = [['', 'Accueil', 'home'], ['coran', 'Coran', 'book'], ['priere', 'Prière', 'sun'], ['dhikr', 'Dhikr', 'beads'], ['prophetes', 'Récits', 'scroll']];
const PARENT = { s: 'coran', favoris: 'coran', qibla: 'priere', widgets: 'priere', chapelet: 'dhikr' };
const VUES = { '': vueAccueil, coran: vueCoran, s: vueSourate, favoris: vueFavoris, priere: vuePriere, qibla: vueQibla, widgets: vueWidgets, dhikr: n => n ? vueInvocations(n) : vueDhikr(), chapelet: vueChapelet, prophetes: id => id ? vueProphete(id) : vueProphetes(), reglages: vueReglages };
const positions = new Map(); let courant = null, precedent = null, retour = false;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
addEventListener('popstate', () => { retour = true; });
document.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) setTimeout(() => { retour = false; }); }, true);
async function affiche() {
  const h = location.hash || '#/', [, r = '', a, b] = h.split('/'), vue = VUES[r] || vueAccueil;
  if (courant && courant !== h) { positions.set(courant, scrollY); precedent = courant; }
  courant = h; ferme(); surDefile = null; page.onclick = null; clearInterval(tic); arretBoussole?.(); document.body.classList.remove('debut');
  $('#onglets').innerHTML = ONGLETS.map(([k, t, i]) => `<a href="#/${k}" ${k === (PARENT[r] || r) ? 'aria-current="page"' : ''}>${ico(i)}${t}</a>`).join('');
  try { await vue(a, b); } catch (e) { console.error(e); page.innerHTML = `<div class="chargement"><p>Cette page n'a pas pu se charger. Vérifie ta connexion.</p><button class="plein" style="margin-top:16px">Réessayer</button></div>`; $('.plein').onclick = affiche; return; }
  if (courant !== h) return;
  if (!(r === 's' && b)) scrollTo(0, retour ? positions.get(h) || 0 : 0);
  retour = false;
}
addEventListener('hashchange', affiche);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ['', 'priere'].includes(location.hash.replace(/^#\/?/, ''))) affiche(); });

/* ---------- hors connexion ---------- */
async function enregistre() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  try {
    const ancien = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (ancien && !P) location.reload(); }, { once: true });
    await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); await navigator.serviceWorker.ready;
    const c = await caches.open('nour-textes-2'), l = ['index', 'dhikr', 'prophetes', 'villes', ...Array.from({ length: 114 }, (_, i) => [`q${i + 1}`, `t${i + 1}`]).flat()].map(f => `d/${f}.json`);
    const reste = []; for (const f of l) if (!await c.match(f)) reste.push(f);
    let n = l.length - reste.length; const dit = t => { horsLigne = t; const z = $('#hl'); if (z) z.textContent = t; };
    await Promise.all(Array.from({ length: 6 }, async () => { while (reste.length) { await c.add(reste.shift()); dit(`Enregistrement des textes : ${++n} sur ${l.length}.`); } }));
    dit('Tous les textes sont enregistrés : ils s’ouvrent sans internet. L’audio a besoin d’une connexion.');
  } catch (e) { console.warn('hors connexion', e); }
}
applique(); affiche().then(() => { charge(`m${voix()[2]}`).catch(() => {}); setTimeout(enregistre, 1500); });
