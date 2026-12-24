/* NOUR-WIDGET : widgets de prière pour l'application Scriptable (iPhone).
   Chargé par le petit script que Noûr donne à copier. Mêmes calculs que app.js. */
const PRIERES = [['fajr', 'Fajr', ['sun.horizon.fill', 'sunrise']], ['sunrise', 'Lever', ['sunrise.fill']], ['dhuhr', 'Dhouhr', ['sun.max.fill']], ['asr', "'Asr", ['sun.min.fill', 'sun.max']], ['maghrib', 'Maghrib', ['sunset.fill']], ['isha', "'Icha", ['moon.stars.fill', 'moon.fill']]];
const MOIS = ['Mouharram', 'Safar', 'Rabî‘ al-awwal', 'Rabî‘ ath-thânî', 'Joumâdâ al-oûlâ', 'Joumâdâ al-âkhira', 'Rajab', 'Cha‘bân', 'Ramadân', 'Chawwâl', 'Dhoû l-qi‘da', 'Dhoû l-hijja'];
const TYPES = { priere: 'Prochaine prière', temps: 'Temps restant', qibla: 'Qibla', soleil: 'Soleil', date: 'Date' };
const plusJours = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

function calculs(C, adhan) {
  const jourDe = t => { const [a, m, j] = new Intl.DateTimeFormat('en-CA', { timeZone: C.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).split('-').map(Number); return new Date(a, m - 1, j, 12); };
  const horaires = jour => {
    const p = new adhan.CalculationParameters('Other', 12, 12), lieu = new adhan.Coordinates(C.la, C.lo), n = Math.round((jour - new Date(jour.getFullYear(), 0, 1)) / 864e5), decl = -23.44 * Math.cos(2 * Math.PI * (n + 10) / 365);
    p.madhab = adhan.Madhab.Shafi; // ombre = 1 fois l'objet : règle malikite de l'Asr
    p.highLatitudeRule = 90 - Math.abs(C.la + decl) < 12.3 ? adhan.HighLatitudeRule.SeventhOfTheNight : adhan.HighLatitudeRule.MiddleOfTheNight;
    p.methodAdjustments = { ...p.methodAdjustments, dhuhr: 1 };
    const t = new adhan.PrayerTimes(lieu, jour, p), o = {}; for (const [k] of PRIERES) o[k] = +t[k] + ((C.ecarts || {})[k] || 0) * 6e4; return o;
  };
  const heure = t => new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: C.tz }).format(t);
  const t = Date.now(), j = jourDe(t), h = horaires(j), demain = horaires(plusJours(j, 1));
  const suite = [-1, 0, 1].flatMap(n => { const x = horaires(plusJours(j, n)); return PRIERES.filter(p => p[0] !== 'sunrise').map(p => ({ k: p[0], n: p[1], t: x[p[0]] })); }), i = suite.findIndex(p => p.t > t);
  const r = Math.PI / 180, a = C.la * r, b = 21.4225 * r, d = (39.8262 - C.lo) * r, q = (Math.atan2(Math.sin(d), Math.cos(a) * Math.tan(b) - Math.sin(a) * Math.cos(d)) / r + 360) % 360;
  const hj = Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(plusJours(j, C.hijri || 0)).map(x => [x.type, x.value]));
  const ciel = t < h.fajr || t >= h.isha ? 'nuit' : t < h.sunrise + 27e5 ? 'aube' : t < h.asr ? 'jour' : t < h.maghrib - 27e5 ? 'apresmidi' : 'soir';
  return { t, j, h, demain, affiche: t < h.isha ? h : demain, av: suite[i - 1], ap: suite[i], heure, q, hj, ciel };
}

const CIELS = { nuit: ['04120c', '0c3324', '1c5a41'], aube: ['0a2b22', '1f5a45', '8a6a35'], jour: ['0f5239', '1b6e4e', '4b7a45'], apresmidi: ['14553c', '3f6b3c', '91702f'], soir: ['0a2a20', '4d4526', '9a5a2b'] };
function tailles() { // côté du petit widget et largeur du moyen, selon l'écran
  const e = Device.screenSize(), H = Math.max(e.width, e.height);
  return H >= 926 ? [170, 364] : H >= 896 ? [169, 360] : H >= 844 ? [158, 338] : H >= 780 ? [155, 329] : H === 736 ? [157, 348] : H >= 667 ? [148, 321] : [141, 292];
}
const couleur = (c, a = 1) => new Color('#' + c, a);
function degrade(c, l) { const g = new LinearGradient(); g.colors = c.map(x => couleur(x)); g.locations = l || c.map((_, i) => i / (c.length - 1)); g.startPoint = new Point(.3, 0); g.endPoint = new Point(.7, 1); return g; }
function dessin(w, h) { const d = new DrawContext(); d.size = new Size(w, h); d.opaque = false; d.respectScreenScale = true; return d; }
function trait(d, pts, c, l) { const p = new Path(); pts.forEach((x, i) => i ? p.addLine(new Point(...x)) : p.move(new Point(...x))); d.addPath(p); d.setStrokeColor(c); d.setLineWidth(l); d.strokePath(); }
function plein(d, pts, c) { const p = new Path(); pts.forEach((x, i) => i ? p.addLine(new Point(...x)) : p.move(new Point(...x))); p.closeSubpath(); d.addPath(p); d.setFillColor(c); d.fillPath(); }
function rond(d, x, y, r, c) { d.setFillColor(c); d.fillEllipse(new Rect(x - r, y - r, 2 * r, 2 * r)); }
function texte(s, t, f, c) { const x = s.addText(t); x.font = f; x.textColor = c; x.lineLimit = 1; x.minimumScaleFactor = .6; return x; }
function symbole(s, noms, taille, c) { for (const n of noms) { const y = SFSymbol.named(n); if (!y) continue; y.applyFont(Font.semiboldSystemFont(taille)); const i = s.addImage(y.image); i.imageSize = new Size(taille * 1.25, taille * 1.15); i.tintColor = c; return; } }
const gras = n => Font.boldRoundedSystemFont(n), demi = n => Font.semiboldRoundedSystemFont(n), normal = n => Font.mediumRoundedSystemFont(n);

function creer(type, C, adhan, famille) {
  const K = calculs(C, adhan), clair = C.theme === 'clair' || C.theme === 'auto' && !Device.isUsingDarkAppearance(), [P, M] = tailles(), moyen = famille !== 'small', L = moyen ? M : P;
  const T = clair ? { fond: ['fffefa', 'f3eedc'], encre: '13261b', doux: '516257', accent: '765509', or: 'd0a448', filet: 'b89a55', creux: 'cfcbb8', centre: 'f8f4e7' } : { fond: ['14392a', '0a1f16'], encre: 'f4ecd9', doux: 'a9bcab', accent: 'f4dc9f', or: 'd9b25f', filet: '80662f', creux: '2b4336', centre: '0d281c' };
  const w = new ListWidget(); w.setPadding(0, 0, 0, 0); w.backgroundGradient = degrade(T.fond);
  w.url = C.site + (type === 'qibla' ? '#/qibla' : '#/priere');
  w.refreshAfterDate = new Date(Math.min(K.t + 6e5, K.ap.t + 2e4));
  const cadre = (img, l = L) => { const s = w.addStack(); s.size = new Size(l, P); if (img) s.backgroundImage = img; return s; };
  const compte = (s, taille, c) => { const x = s.addDate(new Date(K.ap.t)); x.applyTimerStyle(); x.font = gras(taille); x.textColor = c; x.lineLimit = 1; x.minimumScaleFactor = .6; return x; };

  if (type === 'priere') {
    w.backgroundGradient = degrade(CIELS[K.ciel], [0, .55, 1]);
    const d = dessin(L, P), blanc = couleur('fff8e6');
    if (K.ciel === 'nuit' || K.ciel === 'aube') for (const [x, y, r] of [[.07, .16, 1], [.2, .08, 1.3], [.36, .25, .9], [.47, .1, 1.1], [.6, .3, 1.2], [.72, .07, .9], [.93, .11, 1.2], [.9, .46, 1]]) rond(d, x * L, y * P, r, couleur('f4dc9f', K.ciel === 'nuit' ? .8 : .35));
    if (!moyen) {
      const s = cadre(d.getImage()); s.layoutVertically(); s.setPadding(14, 14, 14, 14);
      const p = PRIERES.find(x => x[0] === K.ap.k); symbole(s, p[2], 20, couleur('f4dc9f')); s.addSpacer(4); texte(s, K.ap.n, demi(20), blanc); s.addSpacer(null); texte(s, K.heure(K.ap.t), gras(36), blanc); compte(s, 15, couleur('f4dc9f')); return w;
    }
    const bas = P * .47, col = (L - 16) / 6, actif = PRIERES.findIndex(p => K.affiche[p[0]] === K.ap.t);
    if (actif >= 0) { const p = new Path(); p.addRoundedRect(new Rect(8 + col * actif + 1, P - bas - 4, col - 2, bas - 6), 14, 14); d.addPath(p); d.setFillColor(couleur('f4dc9f')); d.fillPath(); }
    const s = cadre(d.getImage()); s.layoutVertically();
    const haut = s.addStack(); haut.size = new Size(L, P - bas - 4); haut.setPadding(13, 17, 0, 17); haut.topAlignContent();
    const g = haut.addStack(); g.layoutVertically(); texte(g, 'Prochaine prière', demi(12), couleur('fff8e6', .85)); texte(g, K.ap.n, gras(27), blanc);
    haut.addSpacer(null);
    const r = haut.addStack(); r.layoutVertically(); r.size = new Size(116, 0); const l1 = r.addStack(); l1.size = new Size(116, 0); l1.addSpacer(null); texte(l1, K.heure(K.ap.t), gras(33), blanc); const l2 = r.addStack(); l2.size = new Size(116, 0); compte(l2, 14, couleur('f4dc9f')).rightAlignText();
    const rang = s.addStack(); rang.size = new Size(L, bas); rang.setPadding(0, 8, 4, 8);
    PRIERES.forEach(([k, n, sym], i) => {
      const u = i === actif ? couleur('1d1503') : couleur('fff8e6', K.affiche[k] <= K.t ? .6 : 1), x = rang.addStack(); x.size = new Size(col, bas - 6); x.layoutVertically(); x.centerAlignContent();
      const ligne = f => { const y = x.addStack(); y.size = new Size(col, 0); y.addSpacer(null); f(y); y.addSpacer(null); };
      x.addSpacer(6); ligne(y => symbole(y, sym, 15, u)); x.addSpacer(3); ligne(y => texte(y, K.heure(K.affiche[k]), gras(14), u)); ligne(y => texte(y, n, normal(11), u)); x.addSpacer(null);
    });
    return w;
  }

  const centre = moyen ? (() => { w.addSpacer(null); const l = w.addStack(); l.addSpacer(null); const f = l.addStack(); l.addSpacer(null); w.addSpacer(null); return f; })() : w;
  const carre = img => { const s = centre.addStack(); s.size = new Size(P, P); if (img) s.backgroundImage = img; return s; };

  if (type === 'temps') {
    const d = dessin(P, P), m = P / 2, R = m - 17, part = (K.ap.t - K.t) / (K.ap.t - K.av.t), n = Math.max(2, Math.round(120 * part)), pt = f => { const a = 2 * Math.PI * f - Math.PI / 2; return [m + R * Math.cos(a), m + R * Math.sin(a)]; };
    d.setStrokeColor(couleur(T.creux)); d.setLineWidth(11); d.strokeEllipse(new Rect(m - R, m - R, 2 * R, 2 * R));
    trait(d, Array.from({ length: n + 1 }, (_, i) => pt(part * i / n)), couleur(T.or), 11); for (const f of [0, part]) rond(d, ...pt(f), 5.5, couleur(T.or));
    const s = carre(d.getImage()); s.layoutVertically(); s.addSpacer(null);
    const ligne = f => { const y = s.addStack(); y.size = new Size(P, 0); y.setPadding(0, 28, 0, 28); y.addSpacer(null); f(y); y.addSpacer(null); };
    ligne(y => symbole(y, PRIERES.find(x => x[0] === K.ap.k)[2], 18, couleur(T.accent))); s.addSpacer(2);
    const y = s.addStack(); y.size = new Size(P, 0); y.setPadding(0, 28, 0, 28); compte(y, 23, couleur(T.encre)).centerAlignText();
    ligne(y => texte(y, `avant ${K.ap.n}`, normal(12), couleur(T.doux))); s.addSpacer(null); return w;
  }
  if (type === 'qibla') {
    const d = dessin(P, P), x = P / 2, y = P / 2 + 9, R = P / 2 - 21, pt = (a, r) => { const z = (a - 90) * Math.PI / 180; return [x + r * Math.cos(z), y + r * Math.sin(z)]; };
    for (let a = 0; a < 360; a += 10) trait(d, [pt(a, R - (a % 90 ? 5 : 9)), pt(a, R)], couleur(T.filet), 1.3);
    plein(d, [pt(K.q, R - 8), pt(K.q + 90, 10), pt(K.q - 90, 10)], couleur(T.or)); plein(d, [pt(K.q + 180, R - 8), pt(K.q + 90, 10), pt(K.q - 90, 10)], couleur(T.creux));
    rond(d, x, y, 21, couleur(T.or)); rond(d, x, y, 19.5, couleur(T.centre));
    d.setTextAlignedCenter(); d.setFont(gras(14)); d.setTextColor(couleur(T.encre)); d.drawTextInRect(`${Math.round(K.q)}°`, new Rect(x - 20, y - 9, 42, 20));
    d.setFont(demi(11)); d.setTextColor(couleur(T.doux)); d.drawTextInRect('N', new Rect(x - 10, y - R + 10, 20, 14));
    const s = carre(d.getImage()); s.layoutVertically(); s.setPadding(12, 14, 0, 0); const l = s.addStack(); texte(l, 'Qibla', demi(13), couleur(T.accent)); l.addSpacer(null); s.addSpacer(null); return w;
  }
  if (type === 'soleil') {
    const d = dessin(P, P), H = P * .7, A = P * .24, px = u => 12 + (P - 24) * (u + .12) / 1.24, py = u => H - A * Math.sin(Math.PI * u), u = Math.max(-.12, Math.min(1.12, (K.t - K.h.sunrise) / (K.h.maghrib - K.h.sunrise)));
    trait(d, Array.from({ length: 63 }, (_, i) => [px(-.12 + i / 50), py(-.12 + i / 50)]), couleur(T.or), 3); trait(d, [[6, H], [P - 6, H]], couleur(T.filet), 1);
    rond(d, px(u), py(u), 7, couleur(T.or)); rond(d, px(u), py(u), 5, couleur(u >= 0 && u <= 1 ? 'fff3cf' : T.centre));
    const monte = K.t < K.h.sunrise, passe = K.t >= K.h.maghrib, lever = monte || passe;
    const s = carre(d.getImage()); s.layoutVertically(); s.setPadding(12, 14, 11, 14);
    const l = s.addStack(); l.centerAlignContent(); symbole(l, [lever ? 'sunrise.fill' : 'sunset.fill'], 12, couleur(T.accent)); l.addSpacer(4); texte(l, lever ? 'Lever' : 'Coucher', demi(13), couleur(T.accent)); l.addSpacer(null);
    texte(s, K.heure(lever ? (passe ? K.demain : K.h).sunrise : K.h.maghrib), gras(27), couleur(T.encre)); s.addSpacer(null);
    texte(s, lever ? `Coucher ${K.heure((passe ? K.demain : K.h).maghrib)}` : `Lever ${K.heure(K.h.sunrise)}`, normal(12), couleur(T.doux)); return w;
  }
  const s = carre(); s.layoutVertically(); s.setPadding(13, 15, 13, 12); const f = o => new Intl.DateTimeFormat('fr-FR', o).format(K.j), js = f({ weekday: 'long' });
  const l = s.addStack(); texte(l, js[0].toUpperCase() + js.slice(1), demi(14), couleur(T.accent)); l.addSpacer(null); s.addSpacer(null);
  texte(s, K.hj.day, gras(54), couleur(T.accent)); texte(s, MOIS[K.hj.month - 1], demi(18), couleur(T.encre)); texte(s, `${K.hj.year}, ${f({ day: 'numeric', month: 'long' })}`, normal(12), couleur(T.doux)); return w;
}

/* « Qibla », « Prière », « heures »… : on accepte les variantes */
function motCle(m, famille) {
  const x = String(m || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return Object.keys(TYPES).find(k => x.startsWith(k.slice(0, 4))) || (/heure|horaire/.test(x) ? 'priere' : famille === 'small' ? 'temps' : 'priere');
}
async function lance(C, adhan) {
  if (config.runsInWidget) { Script.setWidget(creer(motCle(args.widgetParameter, config.widgetFamily), C, adhan, config.widgetFamily)); Script.complete(); return; }
  const a = new Alert(), k = Object.keys(TYPES); a.title = 'Noûr'; a.message = `Tout est prêt pour ${C.nom}. Touche un widget pour le voir.`; k.forEach(x => a.addAction(TYPES[x])); a.addCancelAction('Fermer');
  const i = await a.presentSheet(); if (i >= 0) { const t = k[i], w = creer(t, C, adhan, t === 'priere' ? 'medium' : 'small'); await (t === 'priere' ? w.presentMedium() : w.presentSmall()); }
  Script.complete();
}
module.exports = { lance, creer, motCle, calculs };
