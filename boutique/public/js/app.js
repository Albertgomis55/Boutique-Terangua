(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fcfa = n => new Intl.NumberFormat('fr-FR').format(Number(n) || 0).replace(/[  ]/g, ' ') + ' FCFA';
const PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="100%" height="100%" fill="#eee6da"/></svg>');
const img = u => (/^(\/uploads\/|https:\/\/)/.test(u || '') ? u : PLACEHOLDER);
const STATUTS = { en_attente: 'En attente', confirmee: 'Confirmée', expediee: 'Expédiée', livree: 'Livrée', annulee: 'Annulée' };
let CONFIG = {};

async function api(url, opts = {}) {
  const o = { headers: {}, ...opts };
  if (o.body && typeof o.body !== 'string') { o.body = JSON.stringify(o.body); o.headers['Content-Type'] = 'application/json'; }
  const r = await fetch(url, o);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Une erreur est survenue.');
  return data;
}

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}

/* ---------- Panier (localStorage) ---------- */
const Cart = {
  get() { try { return JSON.parse(localStorage.getItem('cart') || '[]'); } catch { return []; } },
  set(c) { localStorage.setItem('cart', JSON.stringify(c)); Cart.badge(); },
  add(item) {
    const c = Cart.get();
    const f = c.find(i => i.pid === item.pid && i.taille === item.taille && i.couleur === item.couleur);
    if (f) { f.qte = Math.min(f.qte + item.qte, item.max); f.max = item.max; f.prix = item.prix; }
    else c.push({ ...item, qte: Math.min(item.qte, item.max) });
    Cart.set(c);
  },
  count() { return Cart.get().reduce((s, i) => s + i.qte, 0); },
  subtotal() { return Cart.get().reduce((s, i) => s + i.qte * i.prix, 0); },
  clear() { Cart.set([]); },
  badge() { const b = $('#cart-count'); if (b) b.textContent = Cart.count(); }
};

/* ---------- Layout ---------- */
async function layout() {
  try { CONFIG = await api('/api/config'); } catch { CONFIG = {}; }
  const page = document.body.dataset.page;
  const link = (href, label, key) => `<a href="${href}" class="${page === key ? 'active' : ''}">${label}</a>`;
  $('#top').innerHTML = `
    <div class="topbar">Livraison partout au Sénégal · Paiement à la livraison, Wave &amp; Orange Money</div>
    <header class="site"><div class="container nav">
      <a href="/" class="logo">${esc((CONFIG.nom || 'Boutique').split(' ')[0])}<span>.</span></a>
      <nav class="nav-links" id="nav-links">
        ${link('/', 'Accueil', 'home')}${link('/boutique.html', 'Boutique', 'shop')}
        ${link('/a-propos.html', 'À propos', 'about')}${link('/contact.html', 'Contact', 'contact')}${link('/suivi.html', 'Suivi commande', 'track')}
      </nav>
      <div class="nav-right">
        <form class="search-form" action="/boutique.html"><input name="q" placeholder="Rechercher…" aria-label="Rechercher"><button aria-label="Rechercher">🔍</button></form>
        <a href="/panier.html" class="cart-btn">Panier <span class="cart-count" id="cart-count">0</span></a>
        <button class="burger" data-act="burger" aria-label="Menu">☰</button>
      </div></div></header>`;
  const wa = CONFIG.whatsapp ? `https://wa.me/${esc(CONFIG.whatsapp)}?text=${encodeURIComponent('Bonjour, je souhaite des informations.')}` : '';
  $('#foot').innerHTML = `
    <footer class="site"><div class="container foot">
      <div><h4>${esc(CONFIG.nom || '')}</h4><p>Mode, chaussures, sacs, accessoires et beauté. Qualité, style et service client réactif.</p></div>
      <div><h4>Boutique</h4><a href="/boutique.html">Tous les produits</a><a href="/boutique.html?promo=1">Promotions</a><a href="/suivi.html">Suivre ma commande</a></div>
      <div><h4>Contact</h4><p>${esc(CONFIG.telephone || '')}</p><p>${esc(CONFIG.adresse || '')}</p></div>
      </div><div class="container copy">© ${new Date().getFullYear()} ${esc(CONFIG.nom || '')} — Tous droits réservés</div></footer>
    ${wa ? `<a class="wa-float" href="${wa}" target="_blank" rel="noopener">💬 <span>WhatsApp</span></a>` : ''}`;
  Cart.badge();
}

/* ---------- Composants ---------- */
function card(p) {
  const out = Number(p.stock_total) <= 0;
  const pct = p.prix_promo ? Math.round((1 - p.prix_promo / p.prix) * 100) : 0;
  return `<a class="card" href="/produit.html?id=${p.id}">
    <div class="img">${pct ? `<span class="badge">-${pct}%</span>` : ''}${out ? '<span class="badge out">Épuisé</span>' : ''}
      <img src="${esc(img(p.images[0]))}" alt="${esc(p.nom)}" loading="lazy"></div>
    <div class="body"><span class="cat-name">${esc(p.categorie)}</span><h3>${esc(p.nom)}</h3>
      <div class="price"><span class="now ${p.prix_promo ? 'promo' : ''}">${fcfa(p.prix_promo || p.prix)}</span>${p.prix_promo ? `<span class="old">${fcfa(p.prix)}</span>` : ''}</div></div></a>`;
}
const grid = list => list.length ? `<div class="grid">${list.map(card).join('')}</div>` : '<p class="empty">Aucun produit trouvé.</p>';
const section = (title, href, list) => `<section class="block"><div class="container"><div class="sec-head"><h2>${title}</h2><a href="${href}">Voir tout →</a></div>${grid(list)}</div></section>`;

/* ---------- Pages ---------- */
async function pageHome() {
  const [cats, pop, nouv, promo] = await Promise.all([
    api('/api/categories'), api('/api/products?populaire=1&tri=populaire&limit=8'),
    api('/api/products?tri=nouveau&limit=8'), api('/api/products?promo=1&limit=4')]);
  $('#main').innerHTML = `
    <section class="hero"><div class="container"><div class="inner">
      <span class="tag">Nouvelle collection</span>
      <h1>Le style qui vous ressemble, livré chez vous.</h1>
      <p>Vêtements, chaussures, sacs et accessoires sélectionnés avec soin. Payez à la livraison, par Wave ou Orange Money.</p>
      <div class="btns"><a class="btn" href="/boutique.html">Acheter maintenant</a><a class="btn light" href="/boutique.html?promo=1">Voir les promotions</a></div>
    </div></div></section>
    <section class="block" style="padding-bottom:1rem"><div class="container">
      <div class="usp"><div><strong>🚚 Livraison rapide</strong><span class="muted">Dakar en 24h, régions en 2 à 4 jours.</span></div>
      <div><strong>💳 Paiement flexible</strong><span class="muted">À la livraison, Wave ou Orange Money.</span></div>
      <div><strong>✨ Qualité garantie</strong><span class="muted">Des articles choisis avec exigence.</span></div>
      <div><strong>💬 Service client</strong><span class="muted">Une question ? Écrivez-nous sur WhatsApp.</span></div></div></div></section>
    <section class="block"><div class="container"><div class="sec-head"><h2>Nos catégories</h2></div>
      <div class="cats">${cats.map(c => `<a class="cat" href="/boutique.html?cat=${esc(c.slug)}">${esc(c.nom)}</a>`).join('')}</div></div></section>
    ${section('Produits populaires', '/boutique.html?tri=populaire', pop)}
    ${section('Nouveautés', '/boutique.html?tri=nouveau', nouv)}
    ${promo.length ? section('Promotions &amp; réductions', '/boutique.html?promo=1', promo) : ''}`;
}

async function pageShop() {
  const u = new URLSearchParams(location.search);
  const all = await api('/api/products?limit=100');
  const cats = await api('/api/categories');
  const tailles = [...new Set(all.flatMap(p => p.tailles))].filter(t => t !== 'Unique');
  const couleurs = [...new Set(all.flatMap(p => p.couleurs))].filter(c => c !== 'Unique');
  const opt = (arr, cur, fn = x => x) => arr.map(x => `<option value="${esc(fn(x)[0])}" ${String(cur) === String(fn(x)[0]) ? 'selected' : ''}>${esc(fn(x)[1])}</option>`).join('');
  $('#main').innerHTML = `<div class="container"><div class="page-title"><h1>La boutique</h1></div>
    <div class="shop"><form class="filters" id="filters">
      <div><label>Recherche</label><input name="q" value="${esc(u.get('q') || '')}" placeholder="Nom du produit"></div>
      <div><label>Catégorie</label><select name="cat"><option value="">Toutes</option>${opt(cats, u.get('cat') || '', c => [c.slug, c.nom])}</select></div>
      <div><label>Prix (FCFA)</label><div class="row2"><input name="min" type="number" min="0" placeholder="Min" value="${esc(u.get('min') || '')}"><input name="max" type="number" min="0" placeholder="Max" value="${esc(u.get('max') || '')}"></div></div>
      <div><label>Taille</label><select name="taille"><option value="">Toutes</option>${opt(tailles, u.get('taille') || '', t => [t, t])}</select></div>
      <div><label>Couleur</label><select name="couleur"><option value="">Toutes</option>${opt(couleurs, u.get('couleur') || '', c => [c, c])}</select></div>
      <div><label>Trier par</label><select name="tri">${opt([['', 'Pertinence'], ['populaire', 'Popularité'], ['nouveau', 'Nouveautés'], ['prix_asc', 'Prix croissant'], ['prix_desc', 'Prix décroissant']], u.get('tri') || '', x => x)}</select></div>
      <label style="display:flex;gap:.5rem;align-items:center;text-transform:none;letter-spacing:0"><input type="checkbox" name="promo" value="1" style="width:auto" ${u.get('promo') === '1' ? 'checked' : ''}> Promotions uniquement</label>
      <button type="button" class="btn ghost small" data-act="reset-filters">Réinitialiser</button>
    </form><div><div class="toolbar"><span class="muted" id="count"></span></div><div id="results"></div></div></div></div>`;
  let timer;
  const load = async () => {
    const p = new URLSearchParams();
    new FormData($('#filters')).forEach((v, k) => { if (String(v).trim()) p.set(k, String(v).trim()); });
    history.replaceState(null, '', '?' + p.toString());
    p.set('limit', '100');
    try {
      const list = await api('/api/products?' + p.toString());
      $('#count').textContent = `${list.length} produit${list.length > 1 ? 's' : ''}`;
      $('#results').innerHTML = grid(list);
    } catch (e) { $('#results').innerHTML = `<p class="alert err">${esc(e.message)}</p>`; }
  };
  $('#filters').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 250); });
  $('#filters').addEventListener('submit', e => e.preventDefault());
  document.addEventListener('click', e => { if (e.target.closest('[data-act="reset-filters"]')) { $('#filters').reset(); $$('#filters input[type=text],#filters input[name=q]').forEach(i => i.value = ''); $$('#filters select').forEach(s => s.value = ''); load(); } });
  load();
}

async function pageProduct() {
  const id = new URLSearchParams(location.search).get('id');
  let p;
  try { p = await api('/api/products/' + encodeURIComponent(id)); }
  catch { $('#main').innerHTML = '<div class="container"><p class="empty">Produit introuvable. <a href="/boutique.html" style="color:var(--accent)">Retour à la boutique</a></p></div>'; return; }
  document.title = p.nom + ' — ' + (CONFIG.nom || '');
  const st = { taille: p.tailles.length === 1 ? p.tailles[0] : null, couleur: p.couleurs.length === 1 ? p.couleurs[0] : null, qte: 1, photo: 0 };
  const stock = (t, c) => (p.stocks.find(s => s.taille === t && s.couleur === c) || {}).quantite || 0;
  const sizeAvail = t => p.couleurs.some(c => stock(t, c) > 0);
  const colorAvail = c => (st.taille ? stock(st.taille, c) > 0 : p.tailles.some(t => stock(t, c) > 0));
  const pct = p.prix_promo ? Math.round((1 - p.prix_promo / p.prix) * 100) : 0;
  const render = () => {
    const avail = st.taille && st.couleur ? stock(st.taille, st.couleur) : null;
    if (avail !== null && st.qte > avail) st.qte = Math.max(avail, 1);
    const note = avail === null ? '' : avail === 0 ? '<p class="stock-note none">Indisponible dans cette variante</p>'
      : avail <= 3 ? `<p class="stock-note low">Plus que ${avail} en stock</p>` : '<p class="stock-note ok">En stock</p>';
    const wa = CONFIG.whatsapp ? `https://wa.me/${esc(CONFIG.whatsapp)}?text=${encodeURIComponent('Bonjour, je suis intéressé(e) par : ' + p.nom)}` : '';
    $('#main').innerHTML = `<div class="container"><div class="product">
      <div class="gallery"><div class="main"><img src="${esc(img(p.images[st.photo]))}" alt="${esc(p.nom)}"></div>
        ${p.images.length > 1 ? `<div class="thumbs">${p.images.map((s, i) => `<button class="${i === st.photo ? 'on' : ''}" data-act="photo" data-i="${i}"><img src="${esc(img(s))}" alt=""></button>`).join('')}</div>` : ''}</div>
      <div class="info"><a class="muted" href="/boutique.html?cat=${esc(p.categorie_slug)}">${esc(p.categorie)}</a><h1>${esc(p.nom)}</h1>
        <div class="price"><span class="now ${p.prix_promo ? 'promo' : ''}">${fcfa(p.prix_promo || p.prix)}</span>${p.prix_promo ? `<span class="old">${fcfa(p.prix)}</span> <span class="badge" style="position:static;margin-left:.4rem">-${pct}%</span>` : ''}</div>
        <p class="muted" style="white-space:pre-line">${esc(p.description)}</p>
        ${p.tailles.length > 1 || p.tailles[0] !== 'Unique' ? `<div class="opt-label">Taille</div><div class="chips">${p.tailles.map(t => `<button class="chip ${st.taille === t ? 'on' : ''} ${sizeAvail(t) ? '' : 'off'}" data-act="size" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
        ${p.couleurs.length > 1 || p.couleurs[0] !== 'Unique' ? `<div class="opt-label">Couleur</div><div class="chips">${p.couleurs.map(c => `<button class="chip ${st.couleur === c ? 'on' : ''} ${colorAvail(c) ? '' : 'off'}" data-act="color" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
        ${note}
        <div class="buy-row"><div class="qty"><button data-act="qminus" aria-label="Moins">−</button><span>${st.qte}</span><button data-act="qplus" aria-label="Plus">+</button></div>
          <button class="btn" data-act="add" ${avail === 0 ? 'disabled' : ''}>Ajouter au panier</button>
          ${wa ? `<a class="btn ghost" href="${wa}" target="_blank" rel="noopener">Commander via WhatsApp</a>` : ''}</div>
      </div></div></div>`;
  };
  render();
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'photo') st.photo = +b.dataset.i;
    else if (a === 'size' && !b.classList.contains('off')) st.taille = b.dataset.v;
    else if (a === 'color' && !b.classList.contains('off')) st.couleur = b.dataset.v;
    else if (a === 'qminus') st.qte = Math.max(1, st.qte - 1);
    else if (a === 'qplus') { const m = st.taille && st.couleur ? stock(st.taille, st.couleur) : 20; st.qte = Math.min(st.qte + 1, Math.max(m, 1), 20); }
    else if (a === 'add') {
      if (!st.taille || !st.couleur) return toast('Choisissez une taille et une couleur.');
      const max = stock(st.taille, st.couleur);
      if (max < 1) return toast('Variante indisponible.');
      Cart.add({ pid: p.id, nom: p.nom, image: p.images[0] || '', prix: p.prix_promo || p.prix, taille: st.taille, couleur: st.couleur, qte: st.qte, max });
      return toast('Ajouté au panier ✓');
    } else return;
    render();
  });
}

function pageCart() {
  const draw = () => {
    const c = Cart.get();
    if (!c.length) { $('#main').innerHTML = '<div class="container"><div class="page-title"><h1>Mon panier</h1></div><p class="empty">Votre panier est vide.<br><br><a class="btn" href="/boutique.html">Découvrir la boutique</a></p></div>'; return; }
    $('#main').innerHTML = `<div class="container"><div class="page-title"><h1>Mon panier</h1></div><div class="cart-layout">
      <div class="panel">${c.map((i, n) => `<div class="line"><img src="${esc(img(i.image))}" alt="">
        <div><a href="/produit.html?id=${i.pid}"><strong>${esc(i.nom)}</strong></a><div class="meta">Taille : ${esc(i.taille)} · Couleur : ${esc(i.couleur)}</div><div class="meta">${fcfa(i.prix)}</div></div>
        <div class="right"><div class="qty"><button data-act="cminus" data-n="${n}">−</button><span>${i.qte}</span><button data-act="cplus" data-n="${n}">+</button></div>
        <strong>${fcfa(i.prix * i.qte)}</strong><button class="link-btn" data-act="cdel" data-n="${n}">Supprimer</button></div></div>`).join('')}</div>
      <aside class="panel"><h3>Récapitulatif</h3><div class="sum-row"><span>Sous-total</span><strong>${fcfa(Cart.subtotal())}</strong></div>
        <div class="sum-row muted"><span>Livraison</span><span>calculée à l'étape suivante</span></div>
        <a class="btn" style="width:100%;margin-top:1rem" href="/commande.html">Passer la commande</a></aside></div></div>`;
  };
  draw();
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act^="c"]'); if (!b || !b.dataset.n) return;
    const c = Cart.get(), i = c[+b.dataset.n]; if (!i) return;
    if (b.dataset.act === 'cminus') i.qte = Math.max(1, i.qte - 1);
    else if (b.dataset.act === 'cplus') { if (i.qte >= i.max) return toast('Stock maximum atteint.'); i.qte++; }
    else if (b.dataset.act === 'cdel') c.splice(+b.dataset.n, 1);
    Cart.set(c); draw();
  });
}

async function pageCheckout() {
  if (!Cart.get().length) { location.replace('/panier.html'); return; }
  const zones = await api('/api/zones');
  const pays = CONFIG.paiements || [{ id: 'livraison', label: 'Paiement à la livraison' }];
  const logos = { livraison: '💵', wave: '🌊', orange_money: '🟠' };
  $('#main').innerHTML = `<div class="container"><div class="page-title"><h1>Finaliser la commande</h1></div>
    <form class="checkout" id="co" novalidate><div style="display:grid;gap:1.2rem">
      <div class="panel"><h3>Vos informations</h3><div class="form-grid">
        <div><label>Prénom *</label><input class="field" name="prenom" required maxlength="100" autocomplete="given-name"></div>
        <div><label>Nom *</label><input class="field" name="nom" required maxlength="100" autocomplete="family-name"></div>
        <div class="full"><label>Téléphone *</label><input class="field" name="telephone" type="tel" required maxlength="30" placeholder="77 000 00 00" autocomplete="tel"></div>
        <div class="full" id="addr-wrap"><label>Adresse de livraison *</label><input class="field" name="adresse" maxlength="255" placeholder="Quartier, rue, repère…" autocomplete="street-address"></div></div></div>
      <div class="panel"><h3>Livraison</h3>
        <label class="radio"><input type="radio" name="mode" value="domicile" checked> Livraison à domicile</label>
        <label class="radio"><input type="radio" name="mode" value="retrait"> Retrait en boutique (gratuit)</label>
        <div id="zone-wrap" style="margin-top:.6rem"><label style="font-size:.85rem;font-weight:600">Zone de livraison</label>
        <select class="field" name="zone_id">${zones.map(z => `<option value="${z.id}" data-f="${z.frais}">${esc(z.nom)} — ${fcfa(z.frais)} (${esc(z.delai || '')})</option>`).join('')}</select></div></div>
      <div class="panel"><h3>Moyen de paiement</h3>${pays.map((m, i) => `<label class="radio"><input type="radio" name="paiement" value="${esc(m.id)}" ${i === 0 ? 'checked' : ''}> ${logos[m.id] || ''} ${esc(m.label)}</label>`).join('')}</div></div>
      <aside class="panel"><h3>Votre commande</h3>
        ${Cart.get().map(i => `<div class="sum-row"><span>${esc(i.nom)} <span class="muted">(${esc(i.taille)}, ${esc(i.couleur)}) × ${i.qte}</span></span><span>${fcfa(i.prix * i.qte)}</span></div>`).join('')}
        <div class="sum-row" style="margin-top:.6rem"><span>Sous-total</span><span>${fcfa(Cart.subtotal())}</span></div>
        <div class="sum-row"><span>Livraison</span><span id="fee"></span></div>
        <div class="sum-row total"><span>Total</span><span id="total"></span></div>
        <div id="err"></div><button class="btn" id="submit" style="width:100%;margin-top:1rem">Confirmer la commande</button>
        <p class="muted" style="font-size:.8rem;margin-top:.8rem">Les prix et le stock sont revérifiés à la validation.</p></aside></form></div>`;
  const form = $('#co');
  const recalc = () => {
    const retrait = form.mode.value === 'retrait';
    $('#zone-wrap').style.display = retrait ? 'none' : '';
    $('#addr-wrap').style.display = retrait ? 'none' : '';
    const fee = retrait ? 0 : +(form.zone_id.selectedOptions[0]?.dataset.f || 0);
    $('#fee').textContent = fee ? fcfa(fee) : 'Gratuit';
    $('#total').textContent = fcfa(Cart.subtotal() + fee);
  };
  form.addEventListener('change', recalc); recalc();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('#submit'), err = $('#err'); err.innerHTML = '';
    const d = Object.fromEntries(new FormData(form));
    btn.disabled = true; btn.textContent = 'Traitement…';
    try {
      const res = await api('/api/orders', { method: 'POST', body: {
        ...d, zone_id: +d.zone_id, items: Cart.get().map(i => ({ produit_id: i.pid, taille: i.taille, couleur: i.couleur, quantite: i.qte })) } });
      Cart.clear();
      try { sessionStorage.setItem('last_order', JSON.stringify({ ref: res.reference, tel: d.telephone })); } catch {}
      if (res.paymentUrl) { location.href = res.paymentUrl; return; }
      location.href = '/suivi.html?ref=' + encodeURIComponent(res.reference) + (res.paymentError ? '&paiement=indispo' : '&nouveau=1');
    } catch (ex) {
      err.innerHTML = `<div class="alert err">${esc(ex.message)}</div>`;
      btn.disabled = false; btn.textContent = 'Confirmer la commande';
    }
  });
}

async function pageTrack() {
  const u = new URLSearchParams(location.search);
  let last = {}; try { last = JSON.parse(sessionStorage.getItem('last_order') || '{}'); } catch {}
  const ref = u.get('ref') || last.ref || '';
  const flash = u.get('nouveau') ? '<div class="alert ok">Merci ! Votre commande est enregistrée. Conservez votre référence pour la suivre.</div>'
    : u.get('paiement') === 'ok' ? '<div class="alert ok">Paiement en cours de confirmation. Le statut se met à jour automatiquement dès réception.</div>'
    : u.get('paiement') === 'echec' ? '<div class="alert err">Le paiement n\'a pas abouti. Votre commande est enregistrée : contactez-nous pour régler.</div>'
    : u.get('paiement') === 'indispo' ? '<div class="alert err">Le paiement en ligne est momentanément indisponible. Votre commande est enregistrée, nous vous contacterons.</div>' : '';
  $('#main').innerHTML = `<div class="container"><div class="page-title"><h1>Suivre ma commande</h1></div><div class="prose" style="max-width:820px">${flash}
    <form class="panel form-grid" id="tr"><div><label>Référence</label><input class="field" name="ref" required value="${esc(ref)}" placeholder="CMD…"></div>
    <div><label>Téléphone utilisé</label><input class="field" name="tel" type="tel" required value="${esc(last.tel || '')}"></div>
    <div class="full"><button class="btn">Rechercher</button></div></form><div id="out" style="margin-top:1.5rem"></div></div></div>`;
  const run = async () => {
    const f = $('#tr'); const out = $('#out');
    try {
      const o = await api(`/api/orders/track?ref=${encodeURIComponent(f.ref.value)}&tel=${encodeURIComponent(f.tel.value)}`);
      const flow = ['en_attente', 'confirmee', 'expediee', 'livree'], idx = flow.indexOf(o.statut);
      out.innerHTML = `<div class="panel"><h3>Commande ${esc(o.reference)} <span class="status-pill">${STATUTS[o.statut]}</span></h3>
        ${o.statut === 'annulee' ? '<p class="alert err">Cette commande a été annulée.</p>' : `<div class="steps">${flow.map((s, i) => `<div class="step ${i <= idx ? 'done' : ''}"><i>${i <= idx ? '✓' : i + 1}</i>${STATUTS[s]}</div>`).join('')}</div>`}
        ${o.lignes.map(l => `<div class="sum-row"><span>${esc(l.nom_produit)} <span class="muted">(${esc(l.taille)}, ${esc(l.couleur)}) × ${l.quantite}</span></span><span>${fcfa(l.prix_unitaire * l.quantite)}</span></div>`).join('')}
        <div class="sum-row"><span>Livraison</span><span>${fcfa(o.frais_livraison)}</span></div>
        <div class="sum-row total"><span>Total</span><span>${fcfa(o.total)}</span></div>
        <p class="muted">Paiement : ${esc({ livraison: 'à la livraison', wave: 'Wave', orange_money: 'Orange Money' }[o.moyen] || '')} — ${esc({ en_attente: 'en attente', paye: 'payé', echoue: 'échoué' }[o.paiement_statut] || '')}</p></div>`;
    } catch (ex) { out.innerHTML = `<div class="alert err">${esc(ex.message)}</div>`; }
  };
  $('#tr').addEventListener('submit', e => { e.preventDefault(); run(); });
  if (ref && last.tel) run();
}

function pageContact() {
  const wa = CONFIG.whatsapp ? `https://wa.me/${esc(CONFIG.whatsapp)}` : '';
  $('#main').innerHTML = `<div class="container"><div class="page-title"><h1>Contactez-nous</h1></div><div class="contact-grid">
    <div class="contact-list"><div><strong>📞 Téléphone</strong><br>${esc(CONFIG.telephone || '')}</div>
      ${wa ? `<div><strong>💬 WhatsApp</strong><br><a style="color:var(--accent);font-weight:600" href="${wa}" target="_blank" rel="noopener">Discuter maintenant</a></div>` : ''}
      <div><strong>📍 Adresse</strong><br>${esc(CONFIG.adresse || '')}</div></div>
    <form class="panel" id="cf"><h3>Envoyez-nous un message</h3><div class="form-grid">
      <div class="full"><label>Nom *</label><input class="field" name="nom" required maxlength="100"></div>
      <div class="full"><label>Téléphone ou email *</label><input class="field" name="contact" required maxlength="150"></div>
      <div class="full"><label>Message *</label><textarea class="field" name="message" rows="5" required maxlength="2000"></textarea></div>
      <div class="full"><div id="cmsg"></div><button class="btn">Envoyer</button></div></div></form></div></div>`;
  $('#cf').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await api('/api/contact', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      e.target.reset(); $('#cmsg').innerHTML = '<div class="alert ok">Message envoyé. Nous vous répondons rapidement.</div>';
    } catch (ex) { $('#cmsg').innerHTML = `<div class="alert err">${esc(ex.message)}</div>`; }
  });
}

/* ---------- Démarrage ---------- */
document.addEventListener('click', e => {
  if (e.target.closest('[data-act="burger"]')) $('#nav-links').classList.toggle('open');
});

(async () => {
  await layout();
  const pages = { home: pageHome, shop: pageShop, product: pageProduct, cart: pageCart, checkout: pageCheckout, track: pageTrack, contact: pageContact };
  const fn = pages[document.body.dataset.page];
  try { if (fn) await fn(); }
  catch (e) { const m = $('#main'); if (m) m.innerHTML = `<div class="container"><p class="alert err">${esc(e.message)}</p></div>`; }
})();
})();
