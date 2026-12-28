/* CR Lycée-Collège, version en ligne : connexion par mot de passe et données Firebase en temps réel.
   Ce script remplace la couche « window.claude » de la version Claude par Firebase (Auth + Firestore). */
(function () {
  'use strict';
  const CFG = /*FIREBASE*/null/*FIN*/;
  const VERSION = '/*VERSION*/';
  const ADMIN = { mail: '/*ADMIN_MAIL*/', nom: '/*ADMIN_NOM*/' };
  const ROLES = { lecteur: 'Lecteur : consulte seulement', missionnaire: 'Missionnaire : remplit les CR', responsable: 'Responsable : tout, y compris les utilisateurs' };
  const RC = { lecteur: 'Lecteur', missionnaire: 'Missionnaire', responsable: 'Responsable' };
  const $ = id => document.getElementById(id);
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => window.CR?.toast(t), redraw = () => window.CR?.render();
  let me = null, membres = [], connu = false, veut = false, pret;
  const ready = new Promise(r => pret = r);
  /* après une mise à jour, on revient là où on était */
  let nouvelle = '', maj = null; try { maj = JSON.parse(sessionStorage.getItem('cr-maj')); sessionStorage.removeItem('cr-maj'); if (maj && Date.now() - maj.t > 60000) maj = null; } catch { /* stockage fermé */ }
  if (maj?.dedans) veut = true;
  /* à chaque ouverture, ENTRER passe par la connexion ; seule une mise à jour automatique garde la personne dans l'application */
  let passe = !!maj?.dedans, fait = false;
  const reprise = () => maj?.s || {};

  const css = document.createElement('style');
  css.textContent = `.lg{display:grid;gap:10px;width:min(400px,100%)}.spi .lg{margin:0 auto 0 0}.lg b{font:800 20px/1.2 Montserrat,system-ui,sans-serif}.spi .lg p{display:block;margin:0;font-size:16px}.lg label{display:grid;gap:4px;font-size:15px;text-align:left}.lg input{min-height:50px;padding:0 14px;border-radius:12px;border:1px solid #ffffff66;background:#ffffff14;color:#fff;font-size:17px}.lg input:focus{outline:3px solid #f3c34e}.spi .lg button[type=submit]{width:100%}.spi .lg .lk{min-width:0;min-height:40px;background:none;box-shadow:none;color:#fff;text-decoration:underline;font:600 15px "Source Sans 3",system-ui,sans-serif;letter-spacing:0}.spi .lg .er{color:#ffc2b8;min-height:1.3em;font-size:15px}.spi .lg .er.ok{color:#bff0d2}
  .moi{border-top:1px solid #ffffff30;padding:12px 8px 0;font-size:14px;display:grid;gap:8px}.moi b{display:block;font-size:16px;color:#fff}.moi button{min-height:40px;border:1px solid #ffffff40;background:none;color:#fff;border-radius:9px;font-weight:600;font-size:14px}
  .spi .inst button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-width:220px;min-height:52px;margin-top:16px;background:#ffffff14;color:#fff;border:1.5px solid #f3c34e;box-shadow:none;font:700 17px "Source Sans 3",system-ui,sans-serif;letter-spacing:0;padding:0 22px}.inst button:hover{background:#ffffff26}.inst svg{width:22px;height:22px;fill:none;stroke:#ffd768;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  #guide{position:fixed;inset:0;z-index:80;background:#050f2bd9;display:grid;place-items:center;padding:16px}#guide[hidden]{display:none}#guide>div{background:var(--bg);color:var(--ink);border-radius:18px;padding:24px;max-width:440px;width:100%}#guide ol{padding-left:24px;font-size:18px;display:grid;gap:12px;margin:16px 0 22px}#guide .btn{width:100%;min-height:52px;font-size:17px}
  .etl{position:sticky;top:0;z-index:7;background:#f3c34e;color:#0b2550;padding:8px 16px;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;justify-content:center;text-align:center;font-weight:600}.etl[hidden]{display:none}.etl button{min-height:40px;border:0;border-radius:9px;background:#0a1f4d;color:#fff;font-weight:700;padding:0 16px}@media(max-width:899px){.etl{top:56px}}
  @media(max-width:760px),(orientation:portrait){.spi .lg{margin:auto}.spi .inst button{margin-top:10px;width:min(400px,100%)}.splash>img{max-height:calc(100svh - 200px)}.splash.cnx>img{max-height:34svh;object-fit:cover;object-position:top}}`;
  document.head.append(css);

  /* ---------- Écran de connexion ---------- */
  const splash = $('splash'), go = $('enter'), box = document.createElement('div');
  go.after(box);
  const form = (titre, champs, bouton, plus, envoi) => {
    go.hidden = true; splash.classList.add('cnx');
    box.innerHTML = `<form class="lg" novalidate><b>${titre}</b>${champs}<button type="submit">${bouton}</button>${plus}<p class="er" role="alert"></p></form>`;
    const f = box.firstChild; f.onsubmit = e => { e.preventDefault(); envoi(f); }; ([...f.querySelectorAll('input')].find(i => !i.value))?.focus({ preventScroll: true }); return f;
  };
  const dire = (t, ok) => { const e = box.querySelector('.er'); if (e) { e.textContent = t; e.className = 'er' + (ok ? ' ok' : ''); } };
  const entrer = () => { box.innerHTML = ''; splash.classList.remove('cnx'); go.hidden = false; go.click(); };
  go.addEventListener('click', e => {
    if (fait) return;
    e.stopImmediatePropagation(); veut = true;
    if (!CFG || !window.firebase) { form('Installation à terminer', '<p>La base de données n’est pas encore reliée à cette page.</p>', 'Recharger', '', () => location.reload()); return; }
    if (passe && me?.mustChange) premierMdp(); else if (passe && !connu) go.textContent = 'CONNEXION…'; else connexion();
  }, true);

  /* ---------- Installer l'application sur l'appareil ---------- */
  let bip = null; const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ua = navigator.userAgent, IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), AND = /Android/i.test(ua), INTEGRE = /FBAN|FBAV|Instagram|WhatsApp|; wv\)/.test(ua);
  const bi = document.createElement('div'); bi.className = 'inst'; box.after(bi);
  const guide = () => {
    const l = INTEGRE && !bip ? ['Touchez le menu <b>⋮</b> ou <b>…</b> en haut de l’écran.', `Choisissez <b>« Ouvrir dans ${IOS ? 'Safari' : 'Chrome'} »</b>.`, 'Touchez de nouveau <b>« Installer l’application »</b>.']
      : IOS ? ['Ouvrez cette page dans <b>Safari</b>.', 'Touchez <b>Partager</b>, le carré avec une flèche vers le haut.', 'Choisissez <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.']
      : /SamsungBrowser/i.test(ua) ? ['Touchez la petite <b>flèche vers le bas</b>, en haut à droite de l’adresse.', 'Touchez <b>« Ajouter »</b> ou <b>« Installer »</b>.', 'L’application apparaît parmi vos autres applications.']
      : AND ? ['Ouvrez cette page dans <b>Chrome</b>.', 'Touchez le menu <b>⋮</b> en haut à droite.', 'Choisissez <b>« Ajouter à l’écran d’accueil »</b>, puis <b>Installer</b>.']
      : ['Ouvrez cette page dans <b>Chrome</b> ou <b>Edge</b>.', 'Cliquez sur l’icône d’installation, à droite de la barre d’adresse.', 'Confirmez avec <b>Installer</b>.'];
    let d = $('guide'); if (!d) { d = document.createElement('div'); d.id = 'guide'; document.body.append(d); }
    d.innerHTML = `<div role="dialog" aria-modal="true" aria-labelledby="gt"><h2 id="gt">Installer l’application</h2><ol>${l.map(x => `<li>${x}</li>`).join('')}</ol><button type="button" class="btn pri">J’ai compris</button></div>`;
    d.hidden = false; const b = d.querySelector('button'); b.focus(); b.onclick = () => d.hidden = true; d.onclick = e => { if (e.target === d) d.hidden = true; };
  };
  async function installer() { if (!bip) return guide(); const p = bip; bip = null; p.prompt(); const c = await p.userChoice; if (c?.outcome !== 'accepted') bip = p; montrer(); }
  function montrer() { bi.innerHTML = installee() ? '' : '<button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 11l5 5 5-5M5 20h14"/></svg>Installer l’application</button>'; const b = bi.querySelector('button'); if (b) b.onclick = installer; pied(); }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; montrer(); });
  addEventListener('appinstalled', () => { bip = null; bi.innerHTML = ''; toast('L’application est installée sur cet appareil.'); });

  const erreur = e => { const c = e?.code || ''; return /invalid-credential|wrong-password|user-not-found|invalid-login/.test(c) ? 'Identifiant ou mot de passe incorrect.' : /too-many/.test(c) ? 'Trop d’essais. Attendez quelques minutes.' : /network/.test(c) ? 'Pas de connexion Internet. Vérifiez le réseau, puis réessayez.' : /invalid-email/.test(c) ? 'Cet identifiant n’est pas valable.' : /user-disabled/.test(c) ? 'Ce compte est désactivé.' : /already-in-use/.test(c) ? 'Cet identifiant a déjà un compte.' : /weak-password/.test(c) ? 'Mot de passe trop court.' : 'Connexion impossible pour le moment. Réessayez.'; };
  /* on se connecte avec un e-mail ou un numéro de téléphone ; le numéro devient une adresse interne */
  const DOM = '@tel.cr-lycee-college.app';
  const ident = s => { s = String(s || '').trim().toLowerCase(); if (s.includes('@')) return s; let n = s.replace(/\D/g, '').replace(/^00/, ''); if (n.length === 13 && n.startsWith('225')) n = n.slice(3); return n.length >= 8 ? n + DOM : ''; };
  const lisible = m => String(m || '').endsWith(DOM) ? m.slice(0, -DOM.length).replace(/(\d\d)(?=\d)/g, '$1 ') : m;

  function connexion(msg) {
    go.textContent = 'ENTRER';
    const f = form('Connexion', `<label>Téléphone ou e-mail<input id="lg-i" autocomplete="username" autocapitalize="none" value="${E(me ? lisible(me.mail) : '')}"></label><label>Mot de passe<input id="lg-p" type="password" autocomplete="current-password"></label>`, 'SE CONNECTER', '<button type="button" class="lk" id="lg-o">Mot de passe oublié ?</button>', async f => {
      const m = ident($('lg-i').value), p = $('lg-p').value; if (!m || !p) return dire('Écrivez votre téléphone (ou e-mail) et votre mot de passe.');
      const b = f.querySelector('[type=submit]'); b.disabled = true; dire('Connexion…', true);
      passe = false;
      /* on n'entre qu'une fois le mot de passe accepté, même si l'appareil connaît déjà la personne */
      const ok = c => { passe = true; if (me?.uid === c.user.uid) suite(); };
      try { ok(await auth.signInWithEmailAndPassword(m, p)); }
      catch (e) {
        /* première connexion de l'administrateur : son compte est créé à ce moment */
        if (m === ADMIN.mail && /invalid-credential|user-not-found|invalid-login/.test(e?.code || '') && p.length >= 8) { try { ok(await auth.createUserWithEmailAndPassword(m, p)); return; } catch (x) { if (!/already-in-use/.test(x?.code || '')) e = x; } }
        b.disabled = false; dire(erreur(e)); if (/network/.test(e?.code || '')) sansReseau(true);
      }
    });
    sansReseau();
    $('lg-o').onclick = async () => {
      const m = ident($('lg-i').value); if (!m) return dire('Écrivez d’abord votre téléphone ou votre e-mail.');
      if (m.endsWith(DOM)) return dire('Avec un numéro de téléphone, demandez un nouvel accès au responsable.');
      try { await auth.sendPasswordResetEmail(m); } catch (e) { if (/network|too-many/.test(e?.code || '')) return dire(erreur(e)); }
      dire('Si ce compte existe, un e-mail vient de partir. Regardez aussi dans les indésirables.', true);
    };
    if (msg) dire(msg); return f;
  }
  /* sans Internet le mot de passe ne peut pas être vérifié : la personne déjà connue de cet appareil peut continuer à saisir */
  function sansReseau(panne) {
    const f = box.querySelector('form'), x = $('lg-h'), k = me && !me.mustChange && f && $('lg-i') && (panne || navigator.onLine === false);
    if (!k) { x?.remove(); return; } if (x) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'lg-h'; b.className = 'lk'; b.textContent = `Pas de connexion : continuer hors ligne (${me.nom})`; b.onclick = () => { passe = true; suite(); }; f.querySelector('.er').before(b);
  }
  for (const x of ['online', 'offline']) addEventListener(x, () => sansReseau());
  function suite() {
    if (!me || !passe || fait) return; if (me.mustChange) { veut = true; return premierMdp(); }
    fait = true; pret(); entrer(); setTimeout(froid, 8000); if (maj) toast('Application mise à jour.'); if (me.role === 'responsable') creerBase();
  }
  function premierMdp() {
    form(`Bienvenue ${E(me.nom)}`, '<p>Choisissez votre mot de passe personnel (8 caractères au moins).</p><label>Nouveau mot de passe<input id="lg-a" type="password" autocomplete="new-password"></label><label>Encore une fois<input id="lg-b" type="password" autocomplete="new-password"></label>', 'ENREGISTRER', '<button type="button" class="lk" id="lg-q">Changer de compte</button>', async f => {
      const a = $('lg-a').value; if (a.length < 8) return dire('Il faut au moins 8 caractères.'); if (a !== $('lg-b').value) return dire('Les deux mots de passe sont différents.');
      const b = f.querySelector('[type=submit]'); b.disabled = true;
      try { await auth.currentUser.updatePassword(a); await fs.doc('membres/' + me.uid).set({ mustChange: false }, { merge: true }); me.mustChange = false; suite(); }
      catch (e) { b.disabled = false; dire(/recent-login/.test(e?.code || '') ? 'Reconnectez-vous, puis choisissez votre mot de passe.' : erreur(e)); }
    });
    $('lg-q').onclick = sortir;
  }
  montrer(); if (location.hash === '#installer') { history.replaceState(null, '', location.pathname); setTimeout(() => bip || installee() || guide(), 1500); }
  if (!CFG || !window.firebase) { window.claude = { use: () => new Promise(() => {}) }; window.CR_EXT = null; return; }

  /* ---------- Firebase ---------- */
  firebase.initializeApp(CFG);
  const auth = firebase.auth(), fs = firebase.firestore();
  let persiste = true; /* faux : rien n'est gardé par Firebase à la fermeture, on attend donc la confirmation du serveur */
  try { fs.enablePersistence({ synchronizeTabs: true }).catch(() => { persiste = false; }); } catch { persiste = false; /* navigation privée */ }
  auth.languageCode = 'fr';
  let quitte = false;
  /* avant de partir : tout ce qui est saisi est remis à la base ; ce qui n'a pas pu l'être reste gardé sur l'appareil */
  async function sortir() { quitte = true; try { window.CR?.vider(); for (let i = 0; i < 40 && window.CR && !CR.fini(); i++) await new Promise(r => setTimeout(r, 100)); } catch { /* le journal garde la saisie */ } try { await auth.signOut(); } catch { /* on recharge quand même */ } location.replace(location.pathname); }
  /* pendant qu'on tape le mot de passe, les données du compte déjà connu de l'appareil se mettent à jour ; rien n'est affiché avant la connexion */
  let chaud = []; const froid = () => { chaud.forEach(f => f()); chaud = []; };
  function prechauffer() {
    if (chaud.length || fait) return; const d = new Date(), a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1, rien = () => {};
    chaud = [...['rapports', 'actions', 'presences'].map(c => fs.collection(c).where('annee', '==', a).limit(1000)), ...['ecoles', 'mois'].map(c => fs.collection(c).limit(500))].map(q => q.onSnapshot(rien, rien));
  }
  let uMoi, uTous, uEnv;
  auth.onAuthStateChanged(async u => {
    if (!u) { if (me && !quitte) return location.replace(location.pathname); connu = true; passe = false; if (veut && !$('lg-i')) connexion(); return; }
    const ref = fs.doc('membres/' + u.uid), mail = String(u.email || '').toLowerCase();
    try {
      /* la fiche gardée sur l'appareil suffit pour ouvrir ; celle du serveur est vérifiée juste après (uMoi) */
      let d = await ref.get({ source: 'cache' }).catch(() => null); if (!d?.exists || d.data().actif === false || d.data().mustChange) d = await ref.get(); let m = d.exists ? d.data() : null;
      if (!m && mail === ADMIN.mail) { m = { mail, nom: ADMIN.nom, role: 'responsable', actif: true, mustChange: false, cree: Date.now() }; await ref.set(m); }
      connu = true;
      if (!m || m.actif === false) { me = null; passe = false; await auth.signOut(); veut = true; return connexion(m ? 'Cet accès est désactivé. Contactez le responsable.' : 'Ce compte n’a pas encore d’accès. Contactez le responsable.'); }
      me = { uid: u.uid, mail, nom: m.nom || mail, role: RC[m.role] ? m.role : 'lecteur', mustChange: !!m.mustChange };
      uMoi?.(); uMoi = ref.onSnapshot(x => { const v = x.data(); if (!x.metadata.fromCache && (!v || v.actif === false)) sortir(); else if (v && v.role !== me.role) recharger(); }, () => {});
      uTous?.(); uTous = null; membres = []; if (me.role === 'responsable') { uTous = fs.collection('membres').onSnapshot(s => { membres = s.docs.map(x => ({ ...x.data(), uid: x.id })); redraw(); }, () => {}); }
      suivreEnvois(); if (!passe && !me.mustChange) prechauffer(); suite(); sansReseau(); if (!passe && $('lg-i') && !$('lg-i').value && document.activeElement !== $('lg-i')) $('lg-i').value = lisible(mail);
    } catch (e) { connu = true; veut = true; passe = false; connexion('Connexion impossible pour le moment. Vérifiez le réseau, puis réessayez.'); }
  });

  /* base vide : la liste des écoles (noms seulement) est créée toute seule à la première connexion du responsable */
  async function creerBase() {
    try {
      if ((await fs.collection('ecoles').limit(1).get({ source: 'server' })).docs.length) return;
      const o = await (await fetch('ecoles.json')).json(), b = fs.batch(); for (const c of ['ecoles', 'mois']) for (const [i, v] of Object.entries(o[c])) b.set(fs.doc(c + '/' + i), v, { merge: true });
      await b.commit(); toast(`Base créée : ${Object.keys(o.ecoles).length} écoles.`);
    } catch { /* hors ligne : on réessaiera à la prochaine ouverture */ }
  }

  /* ---------- Photos de CR envoyées depuis l'application ----------
     « envois » : qui, quelle école, quel mois ; « images » : les photos elles-mêmes, lues seulement quand on les ouvre.
     Un missionnaire ne voit que ses envois ; les responsables voient tout (règles de sécurité). */
  let envois = [], tousEnv = [], photosOk = false; const EN = { e: '', m: '', note: '', imgs: [], run: false, err: '' }, VU = {};
  const peutEnvoyer = () => photosOk && ['missionnaire', 'responsable'].includes(me?.role);
  function suivreEnvois() {
    uEnv?.(); uEnv = null; envois = []; tousEnv = []; photosOk = false; if (!['missionnaire', 'responsable'].includes(me?.role)) return;
    const c = fs.collection('envois'); uEnv = (me.role === 'responsable' ? c : c.where('uid', '==', me.uid)).onSnapshot(s => { photosOk = true; tousEnv = s.docs.map(x => ({ ...x.data(), id: x.id })).sort((a, b) => b.at - a.at); envois = tousEnv.filter(x => !x.supprime); redraw(); }, () => { photosOk = false; redraw(); });
  }
  const aSaisir = () => resp() ? envois.filter(x => x.etat !== 's').length : 0;
  const titreE = x => x.ecole === 'ados' ? 'Réunion des ados' : CR.nomE(x.ecole), quand = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  /* une photo tient dans une fiche de la base : moins de 900 000 caractères */
  async function enTexte(f) {
    const b = await createImageBitmap(f); let cote = 2000, q = .82, t;
    do { const k = Math.min(1, cote / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); t = c.toDataURL('image/jpeg', q); cote *= .85; q = Math.max(.6, q - .05); } while (t.length > 880000 && cote > 500);
    return t;
  }
  const rangee = x => `<button type="button" class="row" data-a="xvoir" data-i="${E(x.id)}"><span><b>${E(titreE(x))}${x.mois ? ', ' + CR.lm(x.mois) : ''}</b><small>${resp() ? E(x.nom) + ' · ' : ''}${quand(x.at)}${x.n > 1 ? ` · ${x.n} photos` : ''}</small></span><span class="chip ${x.etat === 's' ? 't' : 'e'}">${x.etat === 's' ? 'Saisi' : resp() ? 'À saisir' : 'Envoyé'}</span></button>`;
  function pagePhotos() {
    const { head, btn } = CR; if (!peutEnvoyer()) return head('Photos des CR') + '<p class="empty">L’envoi des photos n’est pas disponible pour le moment.</p>';
    const a = envois.filter(x => x.etat !== 's'), s = envois.filter(x => x.etat === 's');
    return head('Photos des CR', resp() ? 'Les photos envoyées par les missionnaires arrivent ici.' : 'Prenez votre CR en photo et envoyez-le au responsable.') +
      (resp() ? `<section class="sec"><h2>Photos reçues</h2>${a.length ? a.map(rangee).join('') : '<p class="empty">Aucune photo en attente.</p>'}</section>` : '') +
      `<section class="card"><h2>Envoyer une photo</h2><p class="mut">Posez la feuille bien à plat, en pleine lumière.</p>
      <div class="flt" style="margin-top:12px"><label class="f"><span>École</span><select class="in" id="en-e" data-en="e"><option value="">Choisir l’école…</option><option value="ados" ${EN.e === 'ados' ? 'selected' : ''}>Réunion des ados avec DT</option>${CR.optEcoles(EN.e)}</select></label><label class="f"><span>Mois du CR</span><select class="in" id="en-m" data-en="m">${CR.optMois(EN.m || CR.moisCourant())}</select></label></div>
      <label class="f" style="margin-top:12px"><span>Remarque (facultatif)</span><input class="in" id="en-n" data-en="note" maxlength="300" value="${E(EN.note)}"></label>
      <div class="acts" style="margin:16px 0"><label class="btn ${EN.imgs.length ? '' : 'pri gros'}">${EN.imgs.length ? 'Ajouter une photo' : 'Prendre ou choisir une photo'}<input type="file" id="en-f" accept="image/*" multiple style="position:absolute;opacity:0;width:1px;height:1px"></label></div>
      ${EN.imgs.length ? `<div class="phs">${EN.imgs.map((x, i) => `<figure><img src="${x}" alt="Photo ${i + 1}"><button type="button" class="x" data-a="xensup" data-i="${i}" aria-label="Retirer la photo ${i + 1}">×</button></figure>`).join('')}</div>${btn('xenv', EN.run ? 'Envoi en cours…' : 'Envoyer au responsable', EN.run ? 'disabled' : '', 'pri gros')}` : ''}
      <p role="status" class="${EN.err ? 'note neg' : ''}" style="margin-top:12px">${E(EN.err)}</p></section>` +
      (resp() ? s.length ? `<section class="sec"><h2>Déjà saisies</h2>${s.slice(0, 60).map(rangee).join('')}</section>` : '' : `<section class="sec"><h2>Mes envois</h2>${envois.length ? envois.slice(0, 60).map(rangee).join('') : '<p class="empty">Vous n’avez encore rien envoyé.</p>'}</section>`);
  }
  async function voir(id) {
    const x = envois.find(v => v.id === id); if (!x) return; CR.open('xphoto', { id }); if (VU[id]) return;
    try { VU[id] = (await Promise.all([...Array(x.n)].map((_, i) => fs.doc(`images/${id}_${i}`).get()))).map(d => d.data().img); } catch { if (CR.modal()?.id === id) { CR.modal().err = 1; CR.showModal(); } return; }
    if (CR.modal()?.id === id) CR.showModal();
  }
  const enBlob = async (t, png) => { const b = await (await fetch(t)).blob(); if (!png) return b; const m = await createImageBitmap(b), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').drawImage(m, 0, 0); return new Promise(r => c.toBlob(r, 'image/png')); };
  async function retirer(id, n) { const b = fs.batch(); for (let i = 0; i < n; i++) b.delete(fs.doc(`images/${id}_${i}`)); b.delete(fs.doc('envois/' + id)); await Promise.race([b.commit(), new Promise(r => setTimeout(r, 4000))]); delete VU[id]; }

  /* ---------- Données : même interface que la version Claude ---------- */
  /* écriture : on fusionne toujours, pour ne jamais effacer ce qu'un autre appareil a saisi ; hors ligne, Firebase garde et enverra plus tard */
  const ecrire = (path, d) => { const p = fs.doc(path).set(d, { merge: true }).catch(e => { if (fini) { window.CR?.refus(path, d); toast('Une saisie a été refusée par le serveur. Elle est gardée dans la corbeille.'); return; } throw e?.code === 'permission-denied' ? { code: 'invalid_argument' } : e; }); let fini = false; return !persiste ? p : Promise.race([p, new Promise(r => setTimeout(() => { fini = true; r(); }, 2500))]); };
  /* état réel de la synchronisation : ce qui n'est pas encore arrivé au serveur est signalé */
  const suivis = new Set(), etl = document.createElement('div'); etl.className = 'etl'; etl.hidden = true; etl.setAttribute('role', 'status'); $('app').before(etl);
  const horsLigne = () => navigator.onLine === false || [...suivis].some(x => x.loin), attente = () => [...suivis].some(x => x.att);
  const etat = () => horsLigne() ? ['', attente() ? 'Hors ligne : saisies gardées, à envoyer' : 'Hors ligne'] : attente() ? ['', 'Envoi en cours…'] : ['ok', 'Tout est synchronisé'];
  function bandeau() {
    const h = !!me && horsLigne(), k = h ? 'h' : nouvelle ? 'n' : ''; window.CR?.sync(); etl.hidden = !k; if (!k) return;
    if (k === 'h') etl.textContent = attente() ? 'Pas de connexion. Vos saisies sont gardées sur cet appareil et partiront seules au retour du réseau.' : 'Pas de connexion. Vous voyez les dernières données reçues ; vous pouvez continuer à saisir.';
    else if (!etl.querySelector('button')) { etl.innerHTML = '<span>Une nouvelle version de l’application est prête.</span><button type="button">Mettre à jour</button>'; etl.querySelector('button').onclick = async ev => { const b = ev.target; b.disabled = true; for (let i = 0; i < 100 && (!CR.fini() || (attente() && i < 50)); i++) await new Promise(r => setTimeout(r, 100)); if (!CR.fini() || (attente() && !persiste)) { b.disabled = false; return toast('Vos saisies ne sont pas encore toutes envoyées. Réessayez dans un instant.'); } recharger(); }; }
  }
  for (const x of ['online', 'offline']) addEventListener(x, bandeau);
  /* Internet marche, mais Firebase espace ses essais après une coupure : on relance la liaison nous-mêmes. Les délais s'allongent pour ne pas gêner un réseau lent. */
  const PAS = window.__essaiRel || 60000; let depuis = 0, relance = 0, pas = PAS;
  async function renouer(vite) {
    const t = Date.now(); if (!me || !horsLigne()) { depuis = 0; pas = PAS; return; }
    if (navigator.onLine === false || !fs.disableNetwork) { depuis = 0; return; }
    if (!depuis) depuis = t; if (vite ? t - Math.max(depuis, relance) < PAS / 2 : t - Math.max(depuis, relance) < pas) return;
    relance = t; pas = Math.min(pas * 2, PAS * 5);
    try { await fs.disableNetwork(); } catch { /* on rétablit quand même */ } try { await fs.enableNetwork(); } catch { /* prochain essai */ }
  }
  setInterval(renouer, PAS / 6); document.addEventListener('visibilitychange', () => { if (!document.hidden) renouer(true); }); addEventListener('online', () => renouer(true));
  const vides = () => { try { return JSON.parse(localStorage.getItem('cr-vides:' + me?.uid) || '{}'); } catch { return {}; } };
  const noteVide = (n, v) => { const o = vides(); if (!!o[n] === v) return; if (v) o[n] = 1; else delete o[n]; try { localStorage.setItem('cr-vides:' + me?.uid, JSON.stringify(o)); } catch { /* stockage fermé */ } };
  const lire = (q, n = '') => ({
    where: (a, b, c) => lire(q.where(a, b, c), n + ':' + c), limit: k => lire(q.limit(k), n), doc: id => ({ id: id || fs.collection('x').doc().id }),
    onSnapshot(ok, ko) { let t, der; const suivi = { att: false, loin: false }; suivis.add(suivi); if (n && vides()[n]) setTimeout(() => der || ok({ docs: [], metadata: { fromCache: false, prov: true } }), 0); const un = q.onSnapshot({ includeMetadataChanges: true }, s => { der = s; clearTimeout(t); suivi.att = !!s.metadata.hasPendingWrites; if (!s.metadata.fromCache) { suivi.loin = false; if (n) noteVide(n, !s.docs.length); } ok(s); bandeau(); if (s.metadata.fromCache) t = setTimeout(() => { suivi.loin = true; bandeau(); ok({ docs: der.docs, metadata: { fromCache: false, prov: true } }); }, navigator.onLine === false ? 300 : 5000); }, ko); return () => { clearTimeout(t); suivis.delete(suivi); un(); }; }
  });
  /* gros envois (fichier d'origine d'un recensement) : attendus jusqu'au serveur, sans passer par le journal */
  const tard = (pr, ms) => Promise.race([pr, new Promise((_, ko) => setTimeout(() => ko(new Error('reseau')), ms))]);
  const db = { envoi: (p, d) => tard(fs.doc(p).set(d), 180000), lit: p => tard(fs.doc(p).get({ source: 'server' }), 60000).then(s => s.exists ? s.data() : null), collection: c => lire(fs.collection(c), c), doc: p => ({ set: d => ecrire(p, d), update: d => ecrire(p, d), 
    /* listes (témoignages, plans, CR spirituels) : relues sur le serveur au moment d'écrire, pour que deux personnes puissent remplir deux lignes en même temps */
    accord: async fn => { if (navigator.onLine === false || !fs.runTransaction) return false; try { return await Promise.race([fs.runTransaction(async t => { const r = fs.doc(p), x = await t.get(r); t.set(r, fn(x.exists ? x.data() : undefined), { merge: true }); }).then(() => true), new Promise(r => setTimeout(() => r(false), 5000))]); } catch (e) { if (e?.code === 'permission-denied') throw { code: 'invalid_argument' }; return false; } },
    delete: () => Promise.race([fs.doc(p).delete(), new Promise((_, ko) => setTimeout(() => ko(new Error('reseau')), 8000))]) }) };

  /* ---------- Fichiers : on peut enregistrer ou partager directement ---------- */
  const MIME = { jpg: 'image/jpeg', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json' };
  let fic = null;
  const garder = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(fic); a.download = fic.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  /* sur ordinateur (Chrome, Edge) et certains téléphones : la fenêtre « Enregistrer sous » ; ailleurs, le dossier Téléchargements */
  const choix = () => typeof window.showSaveFilePicker === 'function';
  async function enregistrer() {
    const f = fic, ext = f.name.split('.').pop(), type = f.type.split(';')[0];
    if (!choix()) { garder(); CR.close(); return toast('Fichier enregistré dans « Téléchargements ».'); }
    try {
      const h = await window.showSaveFilePicker({ suggestedName: f.name, types: [{ description: { docx: 'Document Word', pdf: 'Document PDF', xlsx: 'Classeur Excel' }[ext] || 'Fichier', accept: { [type]: ['.' + ext] } }] });
      const w = await h.createWritable(); await w.write(f); await w.close(); CR.close(); toast(`« ${h.name} » est enregistré.`);
    } catch (e) { if (e?.name === 'AbortError') return; garder(); CR.close(); toast('Ce dossier n’est pas accessible : le fichier est dans « Téléchargements ».'); }
  }
  const downloads = { async save({ filename, data }) { fic = new File([data], filename, { type: MIME[filename.split('.').pop()] || 'application/octet-stream' }); let part = false; try { part = !!navigator.canShare?.({ files: [fic] }); } catch { /* pas de partage */ } if (part || choix()) setTimeout(() => CR.open('fichier', { n: filename, part }), 60); else garder(); return { status: 'saved' }; } };
  window.claude = { use: n => ready.then(() => n === 'db' ? db : n === 'downloads' ? downloads : null) };

  /* ---------- Utilisateurs ---------- */
  const resp = () => me?.role === 'responsable';
  const provisoire = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789', a = crypto.getRandomValues(new Uint32Array(8)); return [...a].map(x => c[x % c.length]).join(''); };
  const COLS = ['ecoles', 'mois', 'rapports', 'actions', 'presences'];
  window.CR_EXT = {
    etat, reprise, uid: () => me?.uid, nom: () => me?.nom || '', admin: () => resp(), ecrit: () => ['missionnaire', 'responsable'].includes(me?.role),
    /* demandé au serveur, jamais à la copie de l'appareil : on ne détruit pas une école sur une information ancienne */
    existe: async (c, e) => { const q = fs.collection(c), s = await (c === 'presences' ? q.where(new firebase.firestore.FieldPath('n', e), '>=', 0) : q.where('ecole', '==', e)).limit(1).get({ source: 'server' }); return s.docs.length > 0; },
    jetes: () => tousEnv.filter(x => x.supprime).map(x => ({ id: x.id, t: titreE(x), x: [x.mois && CR.lm(x.mois), x.nom].filter(Boolean).join(', '), supLe: x.supLe, supPar: x.supPar, rest: () => fs.doc('envois/' + x.id).set({ supprime: false, supLe: null, supPar: null }, { merge: true }), fin: () => retirer(x.id, x.n) })), photo: () => me?.mail === ADMIN.mail,
    photos: pagePhotos, accueil: ico => peutEnvoyer() ? `<a class="btn pri gros phb" href="#photos">${ico}${resp() ? aSaisir() ? `Photos de CR à saisir : ${aSaisir()}` : 'Photos des CR' : 'Envoyer la photo d’un CR'}</a>` : '',
    navPhotos: l => peutEnvoyer() ? l('photos', 'Photos des CR', 0, aSaisir() ? `<span class="nb">${aSaisir()}</span>` : '') : '',
    nav: l => resp() ? l('utilisateurs', 'Utilisateurs') : '',
    page() {
      if (!resp()) return '<p class="empty">Cette page est réservée aux responsables.</p>';
      const { head, btn } = CR;
      return head('Utilisateurs', 'Chaque personne a son propre accès.', btn('xnew', 'Ajouter une personne', '', 'pri')) +
        membres.slice().sort((a, b) => String(a.nom).localeCompare(b.nom, 'fr')).map(m => `<button type="button" class="row" data-a="xmod" data-u="${E(m.uid)}"><span><b>${E(m.nom)}</b><small>${E(lisible(m.mail))}</small></span><span class="sm">${RC[m.role] || ''}</span><span class="chip ${m.actif === false ? 'r' : m.mustChange ? 'e' : 't'}">${m.actif === false ? 'Désactivé' : m.mustChange ? 'Pas encore connecté' : 'Actif'}</span></button>`).join('') +
        `<section class="sec" style="margin-top:34px"><h2>Sauvegarde</h2><p class="mut">Gardez une copie de toutes les données, ou reprenez celles d’un fichier.</p><div class="acts" style="margin-top:10px">${btn('xexp', 'Télécharger une copie')}<label class="btn">Reprendre un fichier<input type="file" accept=".json,application/json" id="ximp" style="position:absolute;opacity:0;width:1px;height:1px"></label></div></section>`;
    },
    fenetres: {
      xdif: d => [`${d.dif.length} ${d.dif.length > 1 ? 'différences' : 'différence'} avec ce qui est déjà saisi`, `<p>Ce qui manque dans l’application sera ajouté. <b>Vos valeurs déjà saisies sont gardées.</b> Cochez seulement celles que le fichier doit remplacer.</p><div style="margin-top:12px">${d.dif.map((x, i) => `<label class="row" style="grid-template-columns:30px minmax(0,1fr);cursor:pointer"><input type="checkbox" data-dif="${i}" ${d.pris[i] ? 'checked' : ''} style="width:22px;height:22px"><span><b>${E(CR.nomDoc(...x.p.split('/')))}</b><small>${E(CR.nomCh(x.ch))} : <b style="font-size:inherit">${E(CR.valT(x.x))}</b> dans l’application, ${x.ch.at(-1) === 'effAvant' && x.v == null ? 'repris seul du mois précédent avec le fichier' : E(CR.valT(x.v)) + ' dans le fichier'}</small></span></label>`).join('')}</div>`, CR.btn('xdifok', 'Continuer', '', 'pri') + (d.dif.length > 3 ? CR.btn('xdift', d.dif.every((_, i) => d.pris[i]) ? 'Tout décocher' : 'Tout cocher') : '') + CR.btn('close', 'Annuler')],
      fichier: d => ['Votre fichier est prêt', `<p style="overflow-wrap:anywhere"><b>${E(d.n)}</b></p><div class="env" style="margin-top:14px">${d.part ? CR.btn('xpart', 'Partager (WhatsApp, e-mail…)', '', 'pri') : ''}${CR.btn('xgard', 'Enregistrer sur cet appareil', '', d.part ? '' : 'pri')}</div><p class="mut" style="margin-top:10px">${choix() ? 'Vous choisirez le dossier où enregistrer le fichier.' : 'Le fichier ira dans « Téléchargements ». Pour choisir un autre endroit, utilisez « Partager » et prenez par exemple « Drive ».'}</p>`, ''],
      xphoto: d => {
        const x = envois.find(v => v.id === d.id); if (!x) return ['Photo', '<p>Cette photo a été supprimée.</p>', '']; const im = VU[x.id], moi = me.mail === ADMIN.mail;
        return [`${E(titreE(x))}${x.mois ? ', ' + CR.lm(x.mois) : ''}`, `<p class="mut">Envoyé par ${E(x.nom)}, le ${quand(x.at)}.</p>${x.note ? `<p class="note">${E(x.note)}</p>` : ''}${im && resp() ? `<div class="acts" style="margin:12px 0">${CR.btn('xphcop', 'Copier la photo', `data-i="${E(x.id)}"`)}${CR.btn('xphg', im.length > 1 ? 'Enregistrer les photos' : 'Enregistrer la photo', `data-i="${E(x.id)}"`)}${moi ? `<a class="btn pri" target="_blank" rel="noopener" href="${CR.ARTEFACT}">Ouvrir la lecture par Claude</a>` : ''}</div>${moi ? '<p class="mut">Copiez ou enregistrez la photo, ouvrez la lecture par Claude, puis « Saisir un CR à partir d’une photo ».</p>' : ''}` : ''}<div class="grd" style="margin-top:12px">${im ? im.map((t, i) => `<img src="${E(t)}" alt="Photo ${i + 1} du CR">`).join('') : `<p class="empty">${d.err ? 'Photo indisponible pour le moment. Vérifiez la connexion.' : 'Chargement de la photo…'}</p>`}</div>`,
          (resp() && x.ecole !== 'ados' && CR.ecoleOk(x.ecole) ? CR.btn('xphf', 'Ouvrir la fiche', `data-i="${E(x.id)}"`) : '') + (resp() ? CR.btn('xphs', x.etat === 's' ? 'Remettre à saisir' : 'Marquer comme saisi', `data-i="${E(x.id)}"`, 'pri') : '') + (resp() || x.etat !== 's' ? CR.btn('xphd', d.sur ? 'Confirmer la suppression' : 'Supprimer', `data-i="${E(x.id)}"`, d.sur ? 'dan' : '') : '')];
      },
      xnew: d => ['Ajouter une personne', `<div class="grp">${CR.fld('nom', 'Nom et prénoms', d.nom, 'wide')}${CR.fld('mail', 'Téléphone ou e-mail', d.mail, 'wide')}<label class="f w"><span>Ce que cette personne peut faire</span><select class="in" id="m-role" data-m="role">${Object.entries(ROLES).map(([k, t]) => `<option value="${k}" ${d.role === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>`, CR.btn('xadd', 'Créer l’accès', '', 'pri')],
      xmod: d => [E(d.nom), `<p class="mut">${E(lisible(d.mail))}</p><label class="f" style="margin-top:12px"><span>Ce que cette personne peut faire</span><select class="in" id="m-role" data-m="role" ${d.uid === me.uid ? 'disabled' : ''}>${Object.entries(ROLES).map(([k, t]) => `<option value="${k}" ${d.role === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`, d.uid === me.uid ? '' : CR.btn('xsave', 'Enregistrer', '', 'pri') + CR.btn('xactif', d.actif === false ? 'Réactiver l’accès' : 'Désactiver l’accès', '', 'dan')]
    },
    actions: {
      xout: () => sortir(), xpart: () => navigator.share({ files: [fic], title: fic.name }).catch(() => {}), xgard: () => enregistrer(),
      xvoir: d => voir(d.i), xensup: d => { EN.imgs.splice(+d.i, 1); CR.render(true); },
      async xenv() {
        if (EN.run) return; if (!EN.e) { EN.err = 'Choisissez l’école.'; return CR.render(true); } EN.run = true; EN.err = ''; CR.render(true);
        const id = fs.collection('envois').doc().id, b = fs.batch(), n = EN.imgs.length; EN.imgs.forEach((img, i) => b.set(fs.doc(`images/${id}_${i}`), { uid: me.uid, img }));
        b.set(fs.doc('envois/' + id), { uid: me.uid, nom: me.nom, ecole: EN.e, mois: EN.m || CR.moisCourant(), note: EN.note.trim(), n, at: Date.now(), etat: 'a' });
        try { const r = await Promise.race([b.commit().then(() => 1), new Promise(ok => setTimeout(() => ok(0), navigator.onLine === false ? 600 : 25000))]); Object.assign(EN, { e: '', note: '', imgs: [] }); toast(r ? 'Photo envoyée.' : 'Photo gardée. Elle partira seule au retour du réseau.'); } catch { EN.err = 'L’envoi a échoué. Vérifiez la connexion, puis réessayez.'; }
        EN.run = false; CR.render(true);
      },
      async xphg(d) { const x = envois.find(v => v.id === d.i), nom = `CR_${titreE(x)}_${x.mois}`.normalize('NFD').replace(/[^\w-]+/g, '_'), l = await Promise.all(VU[d.i].map(t => enBlob(t))); if (l.length === 1) return downloads.save({ filename: nom + '.jpg', data: l[0] }); for (const [i, b] of l.entries()) { fic = new File([b], `${nom}_${i + 1}.jpg`, { type: 'image/jpeg' }); garder(); await new Promise(r => setTimeout(r, 400)); } },
      async xphcop(d) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': enBlob(VU[d.i][0], 1) })]); toast(VU[d.i].length > 1 ? 'Première photo copiée. Pour les autres, enregistrez-les.' : 'Photo copiée. Collez-la avec Ctrl + V.'); } catch { toast('Copie impossible ici. Enregistrez la photo.'); } },
      xphf(d) { const x = envois.find(v => v.id === d.i); CR.close(); CR.aller(x.ecole, x.mois); },
      async xphs(d) { const x = envois.find(v => v.id === d.i); try { await fs.doc('envois/' + x.id).set({ etat: x.etat === 's' ? 'a' : 's' }, { merge: true }); CR.close(); } catch { toast('Modification refusée.'); } },
      async xphd(d, b) { const m = CR.modal(); if (!m.sur) { m.sur = 1; return CR.showModal(); } b.disabled = true; const x = envois.find(v => v.id === d.i); try { await fs.doc('envois/' + x.id).set({ supprime: true, supLe: new Date().toISOString(), supPar: me.nom }, { merge: true }); toast('Photo mise à la corbeille.'); } catch { toast('Suppression refusée.'); } CR.close(); },
      xnew: () => CR.open('xnew', { nom: '', mail: '', role: 'missionnaire' }), xmod: d => CR.open('xmod', { ...membres.find(m => m.uid === d.u) }),
      async xadd(_, b) {
        const d = CR.modal(), mail = ident(d.mail), nom = (d.nom || '').trim(); if (!nom) return toast('Écrivez le nom.'); if (!mail) return toast('Écrivez un numéro de téléphone ou un e-mail valable.');
        b.disabled = true; const mdp = provisoire(); let app;
        try {
          app = firebase.initializeApp(CFG, 'ajout' + Date.now()); await app.auth().setPersistence(firebase.auth.Auth.Persistence.NONE);
          const r = await app.auth().createUserWithEmailAndPassword(mail, mdp);
          await fs.doc('membres/' + r.user.uid).set({ mail, nom, role: d.role, actif: true, mustChange: true, cree: Date.now() });
          CR.oublier(); const tel = mail.endsWith(DOM) ? lisible(mail) : '';
          CR.envoyer('Accès à CR Lycée-Collège', `*CR Lycée-Collège*\nBonjour ${nom},\nVoici votre accès pour remplir les comptes rendus.\n\nInstaller l’application : ${location.origin + location.pathname}#installer\nIdentifiant : ${lisible(mail)}\nMot de passe provisoire : ${mdp}\n\nÀ la première connexion, vous choisirez votre propre mot de passe.`, tel ? [{ n: nom, t: tel }] : []); if (tel) { CR.modal().num = tel; CR.showModal(); }
        } catch (e) { b.disabled = false; toast(e?.code === 'permission-denied' ? 'Création refusée : seul un responsable peut ajouter une personne.' : erreur(e)); }
        app?.delete?.();
      },
      async xsave() { const d = CR.modal(); try { await fs.doc('membres/' + d.uid).set({ role: d.role }, { merge: true }); toast('Enregistré.'); CR.close(); } catch { toast('Modification refusée.'); } },
      async xactif() { const d = CR.modal(); try { await fs.doc('membres/' + d.uid).set({ actif: d.actif === false }, { merge: true }); CR.close(); } catch { toast('Modification refusée.'); } },
      xdift() { const m = CR.modal(), t = !m.dif.every((_, i) => m.pris[i]); m.dif.forEach((_, i) => { m.pris[i] = t; }); CR.showModal(true); },
      async xdifok(d, b) {
        const m = CR.modal(), q = { ...m.q }; b.disabled = true; m.dif.forEach((x, i) => { if (m.pris[i]) q[x.p] = CR.merge(q[x.p] || {}, x.ch.reduceRight((a, k) => ({ [k]: a }), x.v)); });
        try { const n = await ecrireF(q); CR.close(); toast(n ? 'Fichier repris. Vos valeurs déjà saisies sont gardées.' : 'Rien à ajouter. Vos valeurs sont gardées.'); } catch { b.disabled = false; toast('Reprise refusée ou connexion coupée. Réessayez.'); }
      },
      async xexp() { const o = { format: 'cr-lycee-college-1', date: new Date().toISOString() }; try { for (const c of COLS) o[c] = Object.fromEntries((await fs.collection(c).get()).docs.map(x => [x.id, x.data()])); await downloads.save({ filename: `CR_Lycee-College_sauvegarde_${new Date().toLocaleDateString('fr-CA')}.json`, data: JSON.stringify(o) }); } catch { toast('Copie impossible pour le moment.'); } }
    }
  };
  async function ecrireF(q) { const l = Object.entries(q), maj = new Date().toISOString(); for (let i = 0; i < l.length; i += 400) { const b = fs.batch(); l.slice(i, i + 400).forEach(([p, v]) => b.set(fs.doc(p), { ...v, maj }, { merge: true })); await b.commit(); } return l.length; }
  document.addEventListener('change', async ev => {
    if (ev.target.dataset?.dif && CR.modal()?.dif) { CR.modal().pris[ev.target.dataset.dif] = ev.target.checked; return; }
    if (ev.target.id !== 'ximp' || !ev.target.files[0]) return;
    try {
      const o = JSON.parse(await ev.target.files[0].text()); if (o.format !== 'cr-lycee-college-1') throw 0;
      const l = COLS.flatMap(c => Object.entries(o[c] || {}).map(([i, v]) => [c + '/' + i, v])); if (!l.length) throw 0;
      /* le fichier complète ce qui manque ; il ne remplace jamais une valeur déjà saisie sans votre accord */
      toast('Comparaison avec ce qui est déjà saisi…'); const la = {}; for (const c of COLS) if (o[c]) for (const x of (await fs.collection(c).get()).docs) la[c + '/' + x.id] = x.data();
      const dif = [], q = {}; for (const [p, v] of l) { const conf = [], z = la[p] ? CR.accorde(v, null, la[p], conf) : v; if (Object.keys(z).length) q[p] = z; for (const x of conf) dif.push({ p, ...x }); }
      if (dif.length) CR.open('xdif', { q, dif, pris: {} }); else toast(await ecrireF(q) ? 'Fichier repris.' : 'Tout ce que contient ce fichier est déjà dans l’application.');
    } catch (e) { toast(e?.code === 'permission-denied' ? 'Reprise refusée : il faut être responsable.' : 'Ce fichier n’est pas une sauvegarde de CR Lycée-Collège.'); }
    ev.target.value = '';
  });
  document.addEventListener('input', ev => { const k = ev.target.dataset?.en; if (!k) return; EN[k] = ev.target.value; if (EN.err) { EN.err = ''; const p = ev.target.closest('.card').querySelector('[role=status]'); p.textContent = ''; p.className = ''; } });
  document.addEventListener('change', async ev => {
    if (ev.target.id !== 'en-f') return; EN.err = ''; const l = [...ev.target.files].slice(0, 6 - EN.imgs.length); if (!l.length) EN.err = 'Six photos au plus.';
    for (const f of l) try { EN.imgs.push(await enTexte(f)); } catch { EN.err = 'Cette image ne peut pas être lue. Choisissez une photo JPEG ou PNG.'; } CR.render(true);
  });
  /* plein écran sur ordinateur : cache la barre de Chrome (désinstaller, extensions, menu) ; le choix est gardé */
  const PLEIN = !IOS && !AND && document.fullscreenEnabled, veutPlein = () => { try { return localStorage.getItem('cr-plein') === '1'; } catch { return false; } };
  const entrerPlein = () => { if (PLEIN && veutPlein() && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
  function basculerPlein() { const oui = !document.fullscreenElement; try { localStorage.setItem('cr-plein', oui ? '1' : ''); } catch { /* stockage fermé */ } if (oui) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => toast('Plein écran impossible ici. Essayez la touche F11.')); else document.exitFullscreen().catch(() => {}); }
  document.addEventListener('fullscreenchange', () => pied()); go.addEventListener('click', entrerPlein); box.addEventListener('click', ev => { if (ev.target.closest('[type=submit]')) entrerPlein(); });
  /* compte de la personne, en bas du menu ; installation sur le téléphone */
  function pied() { const s = document.querySelector('.side'); let d = $('moi'); if (!me || !s) return; if (!d) { d = document.createElement('div'); d.id = 'moi'; d.className = 'moi'; s.append(d); } d.innerHTML = `<span><b>${E(me.nom)}</b>${RC[me.role]}</span>${installee() ? '' : '<button type="button" id="inst">Installer l’application</button>'}${PLEIN ? `<button type="button" id="plein">${document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran'}</button>` : ''}<button type="button" data-a="xout">Se déconnecter</button>`; const pl = $('plein'); if (pl) pl.onclick = basculerPlein; const i = $('inst'); if (i) i.onclick = installer; }
  ready.then(pied);
  /* ---------- Mise à jour automatique ----------
     L'application compare sa version à celle en ligne. Elle se recharge seule quand on l'ouvre, quand on y revient ou
     quand on ne s'en sert pas ; jamais pendant une saisie : un bouton est alors proposé. */
  let agi = Date.now(), vu = Date.now(), enCours = false; for (const x of ['pointerdown', 'keydown', 'scroll', 'input']) addEventListener(x, () => agi = Date.now(), { passive: true, capture: true });
  const calme = () => { if (!splash.hidden && !splash.classList.contains('out')) return !splash.querySelector('form'); return !!window.CR?.libre() && !attente() && (document.hidden || Date.now() - vu < 4000 || Date.now() - agi > 30000); };
  function recharger() { try { sessionStorage.setItem('cr-maj', JSON.stringify({ t: Date.now(), dedans: fait, s: window.CR?.repere() })); } catch { /* stockage fermé */ } location.reload(); }
  async function verifier() {
    if (enCours || navigator.onLine === false) return; enCours = true;
    try {
      if (!nouvelle) { const v = (await (await fetch('version.json?' + Date.now(), { cache: 'no-store' })).json()).version; if (v && v !== VERSION && (await (await fetch(location.pathname, { cache: 'reload' })).text()).includes(`VERSION = '${v}'`)) nouvelle = v; }
      if (nouvelle) { let deja = ''; try { deja = sessionStorage.getItem('cr-essai'); } catch { /* stockage fermé */ } if (calme() && deja !== nouvelle) { try { sessionStorage.setItem('cr-essai', nouvelle); } catch { /* stockage fermé */ } recharger(); } else bandeau(); }
    } catch { /* réseau absent : on réessaiera */ } enCours = false;
  }
  if (location.protocol === 'https:' || window.__essaiMaj) { setTimeout(verifier, 1500); setInterval(verifier, window.__essaiMaj || 120000); document.addEventListener('visibilitychange', () => { if (!document.hidden) { vu = Date.now(); verifier(); } else if (nouvelle) verifier(); }); addEventListener('online', verifier); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
