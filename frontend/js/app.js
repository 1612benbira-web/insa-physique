(() => {
  const { API_URL, PROF } = window.APP_CONFIG;

  /* ---------- Référentiels ---------- */
  const LEVELS = [
    { id: '6eme', label: '6ème', group: 'Collège' },
    { id: '5eme', label: '5ème', group: 'Collège' },
    { id: '4eme', label: '4ème', group: 'Collège' },
    { id: '3eme', label: '3ème', group: 'Collège' },
    { id: 'seconde', label: 'Seconde', group: 'Lycée' },
    { id: 'premiere', label: 'Première', group: 'Lycée' },
    { id: 'terminale', label: 'Terminale', group: 'Lycée' },
  ];
  const TYPE_LABELS = {
    examen: 'Examen passé',
    exercices: 'Exercices',
    composition: 'Composition',
    sujet: 'Sujet',
    corrige: 'Corrigé',
  };
  const SERIES = ['S1', 'S2', 'S3', 'S4', 'S5', 'Autre'];
  const SECTIONS = {
    classe: {
      route: '/ressources', label: 'Cours par niveau', icon: '📚',
      title: 'Cours par niveau',
      intro: 'De la 6ème à la Terminale : examens passés, exercices et compositions.',
      blurb: 'De la 6ème à la Terminale : examens passés, exercices et compositions.',
      types: ['examen', 'exercices', 'composition'],
    },
    bfem: {
      route: '/bfem', label: 'BFEM', icon: '🎓',
      title: 'Préparer le BFEM',
      intro: 'Sujets des années précédentes et corrigés du Brevet de Fin d\'Études Moyennes.',
      blurb: 'Sujets des années passées et corrigés pour réussir le BFEM.',
      types: ['sujet', 'corrige', 'exercices'],
    },
    bac: {
      route: '/bac', label: 'BAC', icon: '🏆',
      title: 'Préparer le BAC',
      intro: 'Sujets et corrigés du Baccalauréat en Physique-Chimie, classés par série.',
      blurb: 'Sujets et corrigés du BAC, classés par série (S1, S2, S3…).',
      types: ['sujet', 'corrige', 'exercices'],
    },
    concours: {
      route: '/concours', label: 'Concours', icon: '🏛️',
      title: 'Préparer les concours',
      intro: 'Annales et exercices pour les concours d\'entrée aux écoles et facultés.',
      blurb: 'Annales pour préparer les concours d\'entrée aux écoles et facultés.',
      types: ['sujet', 'corrige', 'exercices'],
    },
  };
  const ROUTES = { '/': 'home', '/contact': 'contact', '/admin': 'admin' };
  Object.entries(SECTIONS).forEach(([k, s]) => (ROUTES[s.route] = k));

  const levelLabel = (id) => (LEVELS.find((l) => l.id === id) || {}).label || id;
  const typeLabel = (id) => TYPE_LABELS[id] || id;

  const $app = document.getElementById('app');
  const $toast = document.getElementById('toast');
  const $nav = document.getElementById('nav');
  const $menu = document.getElementById('menuBtn');
  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- Utilitaires ---------- */
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(b / 1024)) + ' Ko');
  const options = (arr, sel) =>
    arr.map(([v, l]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const typeOptions = (section) => SECTIONS[section].types.map((t) => [t, typeLabel(t)]);
  const yearOptions = () => {
    const y = new Date().getFullYear();
    return Array.from({ length: y - 2009 }, (_, i) => [String(y - i), String(y - i)]);
  };

  let toastTimer;
  function toast(msg, isErr) {
    $toast.textContent = msg;
    $toast.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($toast.className = 'toast'), 3200);
  }

  const getToken = () => localStorage.getItem('insa_token');
  const setToken = (t) => (t ? localStorage.setItem('insa_token', t) : localStorage.removeItem('insa_token'));

  async function api(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (opts.auth && getToken()) headers.Authorization = 'Bearer ' + getToken();
    if (opts.json) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.json);
    }
    let res;
    try {
      res = await fetch(API_URL + path, { ...opts, headers });
    } catch {
      throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && opts.auth) setToken(null);
    if (!res.ok) throw new Error(data.error || 'Erreur ' + res.status);
    return data;
  }
  const fileUrl = (id, dl) => `${API_URL}/api/resources/${id}/file${dl ? '?download=1' : ''}`;

  /* ---------- Profil du professeur ---------- */
  const PROFILE_KEY = 'insa_profile';
  let rawProfile = null;
  try { rawProfile = JSON.parse(localStorage.getItem(PROFILE_KEY)); } catch { /* ignore */ }

  function getProfile() {
    const p = rawProfile || {};
    return {
      headline: p.headline || 'Professeur de Physique-Chimie',
      bio: p.bio || '',
      phone: p.phone || PROF.phone || '',
      whatsapp: p.whatsapp || PROF.whatsapp || '',
      schedule: p.schedule || PROF.schedule || '',
      photo: p.photo ? API_URL + p.photo : null,
    };
  }
  function storeProfile(p) {
    rawProfile = p;
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
  }
  async function refreshProfile() {
    const p = await api('/api/profile');
    const changed = JSON.stringify(p) !== JSON.stringify(rawProfile);
    storeProfile(p);
    return changed;
  }
  const initials = () => PROF.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const photoHtml = (url, cls = '') =>
    url
      ? `<img class="prof-photo ${cls}" src="${esc(url)}" alt="Photo de ${esc(PROF.name)}" width="190" height="190" />`
      : `<div class="prof-photo ph ${cls}" aria-hidden="true">${esc(initials())}</div>`;

  /* ---------- Accueil ---------- */
  function atomSvg() {
    return `<svg class="atom" viewBox="-100 -100 200 200" aria-hidden="true">
      <g fill="none" stroke="#2dd4bf" stroke-width="2.4">
        <ellipse rx="86" ry="32"/><ellipse rx="86" ry="32" transform="rotate(60)"/><ellipse rx="86" ry="32" transform="rotate(120)"/>
      </g>
      <circle r="12" fill="#fbbf24"/>
      <g fill="#fff"><circle cx="70" cy="-19" r="5"/><circle cx="-62" cy="-45" r="5" /><circle cx="-8" cy="60" r="5"/></g>
    </svg>`;
  }

  function viewHome() {
    const P = getProfile();
    const bio =
      P.bio ||
      `${PROF.name} enseigne la Physique-Chimie du collège au lycée et anime des cours du soir à l'${PROF.school}, à ${PROF.place}. Son objectif : aider chaque élève à comprendre les notions, à s'entraîner sur des sujets réels et à aborder les évaluations avec confiance.`;
    const levelTiles = (group) =>
      LEVELS.filter((l) => l.group === group)
        .map((l) => `<a class="level-tile" href="#/ressources?level=${l.id}">${l.label}<small>Voir les PDF</small></a>`)
        .join('');
    const cats = Object.entries(SECTIONS)
      .map(([k, s]) => `<a class="cat ${k}" href="#${s.route}"><span class="big">${s.icon}</span><h3>${esc(s.label)}</h3><p>${esc(s.blurb)}</p></a>`)
      .join('');
    return `
    <section class="hero">
      <div class="wrap">
        <div>
          <span class="pill">Cours du soir · Collège &amp; Lycée</span>
          <h1>La Physique-Chimie, <em>simplement</em>.</h1>
          <p>Bienvenue sur l'espace de <strong>${esc(PROF.name)}</strong>, professeur de Physique-Chimie à l'<strong>${esc(PROF.school)}</strong> (${esc(PROF.place)}). Retrouvez ici les examens, exercices et compositions, ainsi que les sujets du BFEM, du BAC et des concours.</p>
          <div class="actions">
            <a class="btn" href="#/ressources">Accéder aux ressources</a>
            <a class="btn btn-ghost" href="#/contact">M'inscrire aux cours</a>
          </div>
        </div>
        ${atomSvg()}
      </div>
    </section>

    <div class="wrap">
      <section class="block">
        <div class="card prof-card">
          ${photoHtml(P.photo)}
          <div>
            <h2>${esc(PROF.name)}</h2>
            <p class="prof-headline">${esc(P.headline)}</p>
            <p class="prof-bio">${esc(bio)}</p>
          </div>
        </div>
      </section>

      <section class="block">
        <h2>Explorez les ressources</h2>
        <div class="cats">${cats}</div>
      </section>

      <section class="block">
        <h2>Cours par niveau</h2>
        <div class="group-title">Collège</div>
        <div class="levels">${levelTiles('Collège')}</div>
        <div class="group-title">Lycée</div>
        <div class="levels">${levelTiles('Lycée')}</div>
      </section>

      <section class="block">
        <h2>Où et quand ?</h2>
        <div class="card">
          <p>📍 ${esc(PROF.school)}, ${esc(PROF.place)}<br/>🕖 ${esc(P.schedule)}</p>
          <p style="margin-top:12px"><a class="btn btn-dark btn-sm" href="#/contact">Voir les contacts</a></p>
        </div>
      </section>
    </div>`;
  }

  /* ---------- Ressources ---------- */
  function resourceCard(r, adminMode) {
    const sec = r.section || 'classe';
    const where =
      sec === 'classe' ? levelLabel(r.level)
      : sec === 'bfem' ? 'BFEM'
      : sec === 'bac' ? 'BAC' + (r.serie ? ' ' + r.serie : '')
      : r.concours || 'Concours';
    return `
    <article class="res" data-id="${esc(r.id)}">
      <div class="pdf-ico" aria-hidden="true">PDF</div>
      <div>
        <h3>${esc(r.title)}</h3>
        <div class="meta">
          <span class="tag ${esc(r.type)}">${esc(typeLabel(r.type))}</span>
          ${adminMode ? `<span class="tag sec">${esc(SECTIONS[sec].label)}</span>` : ''}
          <span>${esc(where)}</span>
          ${r.year ? `<span>· ${esc(r.year)}</span>` : ''}
          <span>· ${fmtSize(r.size)}</span>
        </div>
        ${r.description ? `<div class="meta" style="margin-top:4px">${esc(r.description)}</div>` : ''}
      </div>
      <div class="res-actions">
        <a class="btn btn-dark btn-sm" href="${fileUrl(r.id)}" target="_blank" rel="noopener">Consulter</a>
        <a class="btn btn-ghost btn-sm" href="${fileUrl(r.id, true)}">Télécharger</a>
        ${adminMode ? `<button class="btn btn-danger btn-sm" data-del="${esc(r.id)}">Supprimer</button>` : ''}
      </div>
    </article>`;
  }

  function parseQuery() {
    return Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
  }

  async function viewResources(root, key) {
    const S = SECTIONS[key];
    const qs = parseQuery();
    const state = { level: key === 'classe' ? qs.level || '' : '', type: qs.type || '', serie: qs.serie || '', year: '', q: '' };
    const sel = (id, label, opts, val) =>
      `<label class="field">${label}<select id="${id}">${options(opts, val)}</select></label>`;

    const levelOpts = [['', 'Tous les niveaux'], ...LEVELS.map((l) => [l.id, l.label])];
    const typeOpts = [['', 'Tous les types'], ...typeOptions(key)];
    const serieOpts = [['', 'Toutes les séries'], ...SERIES.map((s) => [s, s])];
    const yearOpts = [['', 'Toutes les années'], ...yearOptions()];

    root.innerHTML = `
    <div class="wrap">
      <div class="page-head"><h1>${S.icon} ${esc(S.title)}</h1><p>${esc(S.intro)}</p></div>
      <div class="filters">
        ${key === 'classe' ? sel('fLevel', 'Niveau', levelOpts, state.level) : ''}
        ${key === 'bac' ? sel('fSerie', 'Série', serieOpts, state.serie) : ''}
        ${sel('fType', 'Type', typeOpts, state.type)}
        ${sel('fYear', 'Année', yearOpts, '')}
        <label class="field grow">Recherche
          <input id="fQ" type="search" placeholder="${key === 'concours' ? 'Nom du concours, mot-clé…' : 'Ex : électricité, mélange, lumière…'}" /></label>
      </div>
      <div id="list" class="list"></div>
    </div>`;

    const $list = root.querySelector('#list');
    let seq = 0;
    async function load() {
      const my = ++seq;
      $list.innerHTML = '<div class="state"><div class="spinner"></div>Chargement…</div>';
      const p = new URLSearchParams({ section: key });
      Object.entries(state).forEach(([k, v]) => v && p.set(k, v));
      try {
        const data = await api('/api/resources?' + p);
        if (my !== seq) return;
        $list.innerHTML = data.length
          ? data.map((r) => resourceCard(r)).join('')
          : '<div class="empty">Aucun document pour cette sélection pour le moment.</div>';
      } catch (e) {
        if (my !== seq) return;
        $list.innerHTML = `<div class="empty">${esc(e.message)}<br/><br/><button class="btn btn-ghost btn-sm" id="retry">Réessayer</button></div>`;
        $list.querySelector('#retry').onclick = load;
      }
    }
    const bind = (id, k) => {
      const el = root.querySelector('#' + id);
      if (el) el.onchange = () => { state[k] = el.value; load(); };
    };
    bind('fLevel', 'level'); bind('fSerie', 'serie'); bind('fType', 'type'); bind('fYear', 'year');
    const $q = root.querySelector('#fQ');
    let t;
    $q.oninput = () => { clearTimeout(t); t = setTimeout(() => { state.q = $q.value.trim(); load(); }, 300); };
    load();
  }

  /* ---------- Contact ---------- */
  function viewContact() {
    const P = getProfile();
    const tel = P.phone.replace(/[^\d+]/g, '');
    const wa = P.whatsapp.replace(/\D/g, '');
    const map = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${PROF.school} ${PROF.place}`);
    return `
    <div class="wrap">
      <div class="page-head"><h1>Contact &amp; inscription</h1><p>Pour inscrire votre enfant ou poser une question sur les cours du soir.</p></div>
      <div class="card contact-list">
        <div class="contact-item"><div class="icon-badge">🏫</div><div><h3>${esc(PROF.school)}</h3><p>${esc(PROF.place)}</p><a class="map-link" href="${map}" target="_blank" rel="noopener">Voir sur la carte →</a></div></div>
        <div class="contact-item"><div class="icon-badge">🕖</div><div><h3>Horaires</h3><p>${esc(P.schedule)}</p></div></div>
        <div class="contact-item"><div class="icon-badge">🎓</div><div><h3>Niveaux</h3><p>De la 6ème à la Terminale, avec préparation au BFEM, au BAC et aux concours.</p></div></div>
        <div class="contact-actions">
          ${wa ? `<a class="btn" href="https://wa.me/${wa}?text=${encodeURIComponent('Bonjour M. Diedhiou, je souhaite des informations sur les cours du soir de Physique-Chimie.')}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          ${tel ? `<a class="btn btn-dark" href="tel:${esc(tel)}">Appeler ${esc(P.phone)}</a>` : ''}
          ${!wa && !tel ? '<p>Les coordonnées seront bientôt disponibles. Rendez-vous directement à l\'école.</p>' : ''}
        </div>
      </div>
    </div>`;
  }

  /* ---------- Espace professeur ---------- */
  let adminTab = 'docs';

  function viewAdminLogin(root) {
    root.innerHTML = `
    <div class="wrap"><div class="card panel">
      <h1 style="font-size:1.4rem">Espace professeur</h1>
      <p style="margin-bottom:14px">Connectez-vous pour gérer les documents et votre présentation.</p>
      <form class="form" id="loginForm">
        <label class="field">Mot de passe<input type="password" id="pwd" autocomplete="current-password" required /></label>
        <div class="error" id="err" role="alert"></div>
        <button class="btn" type="submit">Se connecter</button>
      </form>
    </div></div>`;
    root.querySelector('#loginForm').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button');
      btn.disabled = true;
      try {
        const { token } = await api('/api/auth/login', { method: 'POST', json: { password: root.querySelector('#pwd').value } });
        setToken(token);
        route();
      } catch (err) {
        root.querySelector('#err').textContent = err.message;
        btn.disabled = false;
      }
    };
  }

  function viewAdmin(root) {
    if (!getToken()) return viewAdminLogin(root);
    root.innerHTML = `
    <div class="wrap">
      <div class="admin-bar"><h1 style="margin:0;font-size:1.5rem">Espace professeur</h1><button class="btn btn-ghost btn-sm" id="logout">Se déconnecter</button></div>
      <div class="tabs" role="tablist">
        <button class="tab ${adminTab === 'docs' ? 'on' : ''}" data-tab="docs" role="tab">📄 Documents</button>
        <button class="tab ${adminTab === 'profile' ? 'on' : ''}" data-tab="profile" role="tab">👤 Accueil &amp; profil</button>
      </div>
      <div id="tabBody"></div>
    </div>`;
    root.querySelector('#logout').onclick = () => { setToken(null); route(); };
    root.querySelectorAll('.tab').forEach((b) => (b.onclick = () => { adminTab = b.dataset.tab; viewAdmin(root); }));
    const body = root.querySelector('#tabBody');
    if (adminTab === 'docs') adminDocs(body); else adminProfile(body);
  }

  function adminDocs(body) {
    const thisYear = new Date().getFullYear();
    body.innerHTML = `
    <div class="admin-grid">
      <form class="card form" id="upForm">
        <h3>Ajouter un PDF</h3>
        <label class="field">Rubrique
          <select id="section">${options(Object.entries(SECTIONS).map(([k, s]) => [k, s.label]), 'classe')}</select></label>
        <label class="dropzone" id="drop"><input type="file" id="file" accept="application/pdf" hidden />
          <span id="dropText"><strong>Touchez pour choisir un PDF</strong><br/>ou glissez-le ici (20 Mo max)</span></label>
        <label class="field">Titre<input id="title" maxlength="140" placeholder="Ex : Devoir n°1 – Les circuits électriques" required /></label>
        <div class="form-row">
          <label class="field" id="wLevel">Niveau<select id="level">${options(LEVELS.map((l) => [l.id, l.label]))}</select></label>
          <label class="field" id="wSerie" hidden>Série<select id="serie">${options([['', 'Non précisée'], ...SERIES.map((s) => [s, s])])}</select></label>
          <label class="field" id="wConcours" hidden>Concours<input id="concours" maxlength="80" placeholder="Ex : ENSA, Médecine…" /></label>
          <label class="field">Type<select id="type"></select></label>
        </div>
        <label class="field">Année (facultatif)<input id="year" type="number" inputmode="numeric" min="1990" max="2100" value="${thisYear}" /></label>
        <label class="field">Description (facultatif)<textarea id="desc" rows="2" maxlength="400" placeholder="Chapitre, durée, remarque…"></textarea></label>
        <div class="error" id="err" role="alert"></div>
        <button class="btn" type="submit">Publier</button>
      </form>
      <div>
        <div class="admin-list-head"><h3>Documents publiés</h3>
          <select id="listFilter" aria-label="Filtrer par rubrique">${options([['', 'Toutes les rubriques'], ...Object.entries(SECTIONS).map(([k, s]) => [k, s.label])])}</select></div>
        <div id="list" class="list"></div>
      </div>
    </div>`;

    const $ = (id) => body.querySelector('#' + id);
    const $file = $('file'), $drop = $('drop'), $dropText = $('dropText'), $list = $('list'), $err = $('err');

    function syncSection() {
      const s = $('section').value;
      $('wLevel').hidden = s !== 'classe';
      $('wSerie').hidden = s !== 'bac';
      $('wConcours').hidden = s !== 'concours';
      $('type').innerHTML = options(typeOptions(s));
    }
    $('section').onchange = syncSection;
    syncSection();

    const setFile = (f) => {
      if (!f) return;
      const dt = new DataTransfer();
      dt.items.add(f);
      $file.files = dt.files;
      $dropText.innerHTML = `<strong>${esc(f.name)}</strong><br/>${fmtSize(f.size)}`;
      if (!$('title').value) $('title').value = f.name.replace(/\.pdf$/i, '').replace(/[_.-]+/g, ' ').trim();
    };
    $drop.onclick = (e) => { if (e.target !== $file) { e.preventDefault(); $file.click(); } };
    $file.onchange = () => setFile($file.files[0]);
    ['dragenter', 'dragover'].forEach((ev) => $drop.addEventListener(ev, (e) => { e.preventDefault(); $drop.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => $drop.addEventListener(ev, (e) => { e.preventDefault(); $drop.classList.remove('drag'); }));
    $drop.addEventListener('drop', (e) => setFile(e.dataTransfer.files[0]));

    let all = [];
    const renderList = () => {
      const f = $('listFilter').value;
      const shown = f ? all.filter((r) => (r.section || 'classe') === f) : all;
      $list.innerHTML = shown.length ? shown.map((r) => resourceCard(r, true)).join('') : '<div class="empty">Aucun document pour le moment.</div>';
    };
    async function loadList() {
      try { all = await api('/api/resources'); renderList(); }
      catch (e) { $list.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    }
    $('listFilter').onchange = renderList;
    loadList();

    $list.onclick = async (e) => {
      const id = e.target.dataset && e.target.dataset.del;
      if (!id) return;
      if (!confirm('Supprimer définitivement ce document ?')) return;
      try {
        await api('/api/resources/' + id, { method: 'DELETE', auth: true });
        toast('Document supprimé');
        loadList();
      } catch (err) {
        toast(err.message, true);
        if (!getToken()) route();
      }
    };

    $('upForm').onsubmit = async (e) => {
      e.preventDefault();
      $err.textContent = '';
      if (!$file.files[0]) { $err.textContent = 'Choisissez un fichier PDF.'; return; }
      const s = $('section').value;
      const fd = new FormData();
      fd.append('section', s);
      fd.append('title', $('title').value);
      fd.append('type', $('type').value);
      if (s === 'classe') fd.append('level', $('level').value);
      if (s === 'bac') fd.append('serie', $('serie').value);
      if (s === 'concours') fd.append('concours', $('concours').value);
      fd.append('year', $('year').value);
      fd.append('description', $('desc').value);
      fd.append('file', $file.files[0]);
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'Envoi en cours…';
      try {
        await api('/api/resources', { method: 'POST', body: fd, auth: true });
        toast('Document publié ✔');
        const keep = s;
        e.target.reset();
        $('section').value = keep;
        syncSection();
        $dropText.innerHTML = '<strong>Touchez pour choisir un PDF</strong><br/>ou glissez-le ici (20 Mo max)';
        $('year').value = thisYear;
        loadList();
      } catch (err) {
        $err.textContent = err.message;
        if (!getToken()) { toast('Session expirée, reconnectez-vous', true); route(); }
      } finally {
        btn.disabled = false; btn.textContent = 'Publier';
      }
    };
  }

  async function resizeImage(file, max = 900) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
      if (blob) return blob;
    } catch { /* on envoie l'original */ }
    return file;
  }

  async function adminProfile(body) {
    body.innerHTML = '<div class="state"><div class="spinner"></div>Chargement…</div>';
    try { await refreshProfile(); } catch (e) { /* on garde le cache */ }
    const p = rawProfile || {};
    body.innerHTML = `
    <form class="card form profile-form" id="profForm">
      <h3>Photo et présentation (page d'accueil)</h3>
      <div class="photo-edit">
        <div id="photoBox">${photoHtml(p.photo ? API_URL + p.photo : null)}</div>
        <div>
          <div class="btns">
            <button type="button" class="btn btn-dark btn-sm" id="pickPhoto">📷 Choisir une photo</button>
            <button type="button" class="btn btn-ghost btn-sm" id="rmPhoto" ${p.photo ? '' : 'hidden'}>Retirer</button>
          </div>
          <p class="hint" style="margin-top:8px">JPG, PNG ou WebP. La photo est réduite automatiquement.</p>
          <input type="file" id="photoFile" accept="image/jpeg,image/png,image/webp" hidden />
        </div>
      </div>
      <label class="field">Titre sous votre nom<input id="headline" maxlength="120" value="${esc(p.headline || '')}" placeholder="Professeur de Physique-Chimie" /></label>
      <label class="field">Votre présentation<textarea id="bio" rows="8" maxlength="3000" placeholder="Parlez de votre parcours, de votre méthode, des niveaux que vous enseignez…">${esc(p.bio || '')}</textarea></label>
      <div class="form-row">
        <label class="field">Téléphone<input id="phone" inputmode="tel" maxlength="40" value="${esc(p.phone || '')}" placeholder="+221 77 000 00 00" /></label>
        <label class="field">WhatsApp (chiffres)<input id="whatsapp" inputmode="numeric" maxlength="20" value="${esc(p.whatsapp || '')}" placeholder="221770000000" /></label>
      </div>
      <label class="field">Horaires des cours<input id="schedule" maxlength="200" value="${esc(p.schedule || '')}" placeholder="Lundi au vendredi, 18h – 21h" /></label>
      <div class="error" id="err" role="alert"></div>
      <button class="btn" type="submit">Enregistrer</button>
      <p class="hint">Ces informations apparaissent sur la page d'accueil et la page contact.</p>
    </form>`;

    const $ = (id) => body.querySelector('#' + id);
    const setPhoto = (url) => {
      $('photoBox').innerHTML = photoHtml(url);
      $('rmPhoto').hidden = !url;
    };

    $('pickPhoto').onclick = () => $('photoFile').click();
    $('photoFile').onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const btn = $('pickPhoto');
      btn.disabled = true; btn.textContent = 'Envoi…';
      try {
        const blob = await resizeImage(f);
        const fd = new FormData();
        fd.append('photo', blob, 'photo.jpg');
        const np = await api('/api/profile/photo', { method: 'PUT', body: fd, auth: true });
        storeProfile({ ...(rawProfile || {}), ...np });
        setPhoto(API_URL + np.photo);
        toast('Photo mise à jour ✔');
      } catch (err) {
        toast(err.message, true);
        if (!getToken()) route();
      } finally {
        btn.disabled = false; btn.textContent = '📷 Choisir une photo';
      }
    };
    $('rmPhoto').onclick = async () => {
      if (!confirm('Retirer la photo ?')) return;
      try {
        const np = await api('/api/profile/photo', { method: 'DELETE', auth: true });
        storeProfile({ ...(rawProfile || {}), ...np });
        setPhoto(null);
        toast('Photo retirée');
      } catch (err) { toast(err.message, true); }
    };

    $('profForm').onsubmit = async (e) => {
      e.preventDefault();
      $('err').textContent = '';
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'Enregistrement…';
      try {
        const np = await api('/api/profile', {
          method: 'PUT', auth: true,
          json: { headline: $('headline').value, bio: $('bio').value, phone: $('phone').value, whatsapp: $('whatsapp').value, schedule: $('schedule').value },
        });
        storeProfile(np);
        toast('Profil enregistré ✔');
      } catch (err) {
        $('err').textContent = err.message;
        if (!getToken()) route();
      } finally {
        btn.disabled = false; btn.textContent = 'Enregistrer';
      }
    };
  }

  /* ---------- Routeur ---------- */
  let current = '';
  function render(name) {
    if (name === 'home') $app.innerHTML = viewHome();
    else if (name === 'contact') $app.innerHTML = viewContact();
    else if (name === 'admin') viewAdmin($app);
    else viewResources($app, name);
  }
  function route() {
    const path = (location.hash.slice(1).split('?')[0] || '/').replace(/\/$/, '') || '/';
    const name = ROUTES[path] || 'home';
    current = name;
    $nav.classList.remove('open');
    $menu.setAttribute('aria-expanded', 'false');
    $menu.setAttribute('aria-label', 'Ouvrir le menu');
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
    render(name);
    window.scrollTo(0, 0);
    if (name === 'home' || name === 'contact') {
      refreshProfile()
        .then((changed) => { if (changed && current === name) render(name); })
        .catch(() => {});
    }
  }
  window.addEventListener('hashchange', route);
  route();

  $menu.onclick = () => {
    const open = !$nav.classList.contains('open');
    $nav.classList.toggle('open', open);
    $menu.setAttribute('aria-expanded', String(open));
    $menu.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $nav.classList.contains('open')) $menu.click();
  });

  /* ---------- PWA ---------- */
  const $off = document.getElementById('offline');
  const syncOnline = () => ($off.hidden = navigator.onLine);
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  let deferred;
  const $install = document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    $install.hidden = false;
  });
  $install.onclick = async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    $install.hidden = true;
  };
  window.addEventListener('appinstalled', () => ($install.hidden = true));
})();
