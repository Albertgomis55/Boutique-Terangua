(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fcfa = n => new Intl.NumberFormat('fr-FR').format(Number(n) || 0).replace(/[  ]/g, ' ') + ' FCFA';
const dt = s => new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const ST = { en_attente: 'En attente', confirmee: 'Confirmée', expediee: 'Expédiée', livree: 'Livrée', annulee: 'Annulée' };
const MOY = { livraison: 'À la livraison', wave: 'Wave', orange_money: 'Orange Money' };
const safeImg = u => (/^(\/uploads\/|https:\/\/)/.test(u || '') ? u : '');

async function api(url, opts = {}) {
  const o = { headers: {}, ...opts };
  if (o.body && !(o.body instanceof FormData) && typeof o.body !== 'string') { o.body = JSON.stringify(o.body); o.headers['Content-Type'] = 'application/json'; }
  const r = await fetch('/api/admin' + url, o);
  if (r.status === 401) { location.href = '/admin/login.html'; throw new Error('Session expirée'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Erreur');
  return d;
}
function toast(msg, err) {
  const t = document.createElement('div'); t.className = 'toast'; t.style.background = err ? 'var(--red)' : ''; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3000);
}
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };

const TABS = [['dash', 'Tableau de bord'], ['products', 'Produits'], ['stocks', 'Stocks'], ['orders', 'Commandes'], ['customers', 'Clients'], ['promos', 'Promotions'], ['zones', 'Livraison'], ['messages', 'Messages']];
let tab = 'dash';

function renderSide() {
  $('#side').innerHTML = `<a class="logo" href="/" target="_blank">Admin<span style="color:var(--accent)">.</span></a>
    ${TABS.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}
    <div class="spacer"></div><button class="tab" data-act="logout">Déconnexion</button>`;
}
function setTab(k) { tab = k; renderSide(); guard(views[k])(); }

/* ---------- Tableau de bord ---------- */
async function viewDash() {
  const s = await api('/stats');
  const max = Math.max(1, ...s.jours.map(j => Number(j.chiffre)));
  $('#view').innerHTML = `<h1>Tableau de bord</h1><div class="kpis">
    <div class="kpi"><small>Chiffre d'affaires</small><strong>${fcfa(s.chiffre)}</strong></div>
    <div class="kpi"><small>Commandes</small><strong>${s.commandes}</strong></div>
    <div class="kpi"><small>À traiter</small><strong>${s.en_attente}</strong></div>
    <div class="kpi"><small>Clients</small><strong>${s.clients}</strong></div>
    <div class="kpi"><small>Variantes en stock bas (≤3)</small><strong>${s.stock_bas}</strong></div></div>
    <div class="two"><div class="panel"><h3>Ventes des 30 derniers jours</h3>
      ${s.jours.length ? `<div class="bars">${s.jours.map(j => `<div style="height:${Math.max(2, (j.chiffre / max) * 100)}%" title="${esc(String(j.jour).slice(0, 10))} : ${fcfa(j.chiffre)} (${j.commandes} cmd)"></div>`).join('')}</div>` : '<p class="muted">Pas encore de ventes.</p>'}</div>
    <div class="panel"><h3>Meilleures ventes</h3>${s.top.length ? s.top.map(t => `<div class="sum-row"><span>${esc(t.nom_produit)}</span><strong>${t.qte}</strong></div>`).join('') : '<p class="muted">Aucune donnée.</p>'}</div></div>`;
}

/* ---------- Produits ---------- */
async function viewProducts() {
  const list = await api('/products');
  $('#view').innerHTML = `<h1>Produits</h1><div class="tools"><button class="btn" data-act="new-product">+ Nouveau produit</button>
    <input class="field" id="psearch" placeholder="Filtrer par nom…"></div>
    <div class="tbl-wrap"><table><thead><tr><th></th><th>Nom</th><th>Catégorie</th><th>Prix</th><th>Stock</th><th>État</th><th></th></tr></thead>
    <tbody id="ptb">${list.map(p => `<tr data-name="${esc(p.nom.toLowerCase())}"><td><img src="${esc(safeImg(p.images[0]))}" alt=""></td><td>${esc(p.nom)}</td><td>${esc(p.categorie)}</td>
      <td>${p.prix_promo ? `<s class="muted">${fcfa(p.prix)}</s> ${fcfa(p.prix_promo)}` : fcfa(p.prix)}</td><td>${p.stock_total}</td>
      <td><span class="st ${p.actif ? 'livree' : 'annulee'}">${p.actif ? 'Actif' : 'Masqué'}</span></td>
      <td class="actions"><button class="btn small ghost" data-act="edit-product" data-id="${p.id}">Modifier</button><button class="btn small danger" data-act="del-product" data-id="${p.id}">Suppr.</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#psearch').addEventListener('input', e => { const q = e.target.value.toLowerCase(); document.querySelectorAll('#ptb tr').forEach(r => r.style.display = r.dataset.name.includes(q) ? '' : 'none'); });
  viewProducts.cache = list;
}

async function productModal(id) {
  const cats = await api('/categories');
  const p = id ? (viewProducts.cache || []).find(x => x.id === +id) : null;
  let kept = p ? [...p.images] : [];
  const draw = () => {
    $('#modal').innerHTML = `<div class="modal"><form class="box" id="pf"><h3>${p ? 'Modifier' : 'Nouveau'} produit</h3><div class="form-grid">
      <div class="full"><label>Nom *</label><input class="field" name="nom" required maxlength="200" value="${esc(p?.nom)}"></div>
      <div><label>Catégorie *</label><select class="field" name="categorie_id">${cats.map(c => `<option value="${c.id}" ${p?.categorie_id === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></div>
      <div><label>Prix (FCFA) *</label><input class="field" name="prix" type="number" min="1" required value="${p?.prix ?? ''}"></div>
      <div><label>Prix promo (FCFA)</label><input class="field" name="prix_promo" type="number" min="1" value="${p?.prix_promo ?? ''}"></div>
      ${p ? '' : '<div><label>Stock initial par variante</label><input class="field" name="stock_initial" type="number" min="0" value="10"></div>'}
      <div class="full"><label>Description</label><textarea class="field" name="description" rows="4" maxlength="5000">${esc(p?.description)}</textarea></div>
      <div><label>Tailles (séparées par des virgules)</label><input class="field" name="tailles" value="${esc((p?.tailles || ['Unique']).join(', '))}"><div class="hint">Ex : S, M, L ou 38, 40, 42</div></div>
      <div><label>Couleurs (séparées par des virgules)</label><input class="field" name="couleurs" value="${esc((p?.couleurs || ['Unique']).join(', '))}"></div>
      <div class="full"><label>Photos (JPG/PNG/WebP, 3 Mo max)</label>
        <div class="imgs">${kept.map((u, i) => `<div class="im"><img src="${esc(safeImg(u))}" alt=""><button type="button" data-act="rm-img" data-i="${i}">×</button></div>`).join('')}</div>
        <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple></div>
      <label><input type="checkbox" name="populaire" value="1" ${p?.populaire ? 'checked' : ''}> Produit populaire (page d'accueil)</label>
      <label><input type="checkbox" name="actif" value="1" ${!p || p.actif ? 'checked' : ''}> Visible dans la boutique</label>
      <div class="full actions" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="close-modal">Annuler</button><button class="btn">Enregistrer</button></div></div></form></div>`;
    $('#pf').addEventListener('submit', guard(async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      fd.set('populaire', e.target.populaire.checked ? '1' : '0');
      fd.set('actif', e.target.actif.checked ? '1' : '0');
      fd.set('images_existantes', JSON.stringify(kept));
      await api(p ? `/products/${p.id}` : '/products', { method: p ? 'PUT' : 'POST', body: fd });
      $('#modal').innerHTML = ''; toast('Produit enregistré ✓'); viewProducts();
    }));
  };
  draw();
  productModal.rm = i => { kept.splice(i, 1); const keepForm = $('#pf'); const snap = new FormData(keepForm); draw(); for (const [k, v] of snap) { const el = $('#pf').elements[k]; if (el && typeof v === 'string' && el.type !== 'checkbox') el.value = v; } };
}

/* ---------- Stocks ---------- */
async function viewStocks(selected) {
  const prods = await api('/products');
  const id = selected || (prods[0] && prods[0].id);
  $('#view').innerHTML = `<h1>Stocks</h1><div class="tools"><select class="field" id="sp">${prods.map(p => `<option value="${p.id}" ${p.id === +id ? 'selected' : ''}>${esc(p.nom)} (${p.stock_total})</option>`).join('')}</select></div><div id="st"></div>`;
  $('#sp').addEventListener('change', e => viewStocks(+e.target.value));
  if (!id) return;
  const rows = await api(`/products/${id}/stocks`);
  $('#st').innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Taille</th><th>Couleur</th><th>Quantité</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.taille)}</td><td>${esc(r.couleur)}</td>
    <td><input class="num" type="number" min="0" value="${r.quantite}" id="q${r.id}"></td><td><button class="btn small" data-act="save-stock" data-id="${r.id}">Enregistrer</button></td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Commandes ---------- */
async function viewOrders(statut = '') {
  const rows = await api('/orders' + (statut ? `?statut=${statut}` : ''));
  $('#view').innerHTML = `<h1>Commandes</h1><div class="tools"><select class="field" id="of"><option value="">Tous les statuts</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${k === statut ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="tbl-wrap"><table><thead><tr><th>Référence</th><th>Date</th><th>Client</th><th>Téléphone</th><th>Total</th><th>Paiement</th><th>Statut</th><th></th></tr></thead><tbody>
    ${rows.map(o => `<tr><td><strong>${esc(o.reference)}</strong></td><td>${dt(o.cree_le)}</td><td>${esc(o.prenom)} ${esc(o.nom)}</td><td>${esc(o.telephone)}</td><td>${fcfa(o.total)}</td>
      <td>${esc(MOY[o.moyen] || '')} <span class="st ${o.paiement_statut}">${esc({ en_attente: 'en attente', paye: 'payé', echoue: 'échoué' }[o.paiement_statut] || '')}</span></td>
      <td><span class="st ${o.statut}">${ST[o.statut]}</span></td><td><button class="btn small ghost" data-act="order" data-id="${o.id}">Détails</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Aucune commande.</td></tr>'}</tbody></table></div>`;
  $('#of').addEventListener('change', e => viewOrders(e.target.value));
}
async function orderModal(id) {
  const o = await api('/orders/' + id);
  $('#modal').innerHTML = `<div class="modal"><div class="box"><h3>Commande ${esc(o.reference)}</h3>
    <p><strong>${esc(o.prenom)} ${esc(o.nom)}</strong> — ${esc(o.telephone)}<br>${esc(o.adresse)}</p><p class="muted">${dt(o.cree_le)} · ${esc(MOY[o.moyen] || '')} (${esc(o.paiement_statut)})</p>
    <div class="tbl-wrap" style="margin:1rem 0"><table><tbody>${o.lignes.map(l => `<tr><td>${esc(l.nom_produit)}</td><td>${esc(l.taille)} / ${esc(l.couleur)}</td><td>× ${l.quantite}</td><td>${fcfa(l.prix_unitaire * l.quantite)}</td></tr>`).join('')}</tbody></table></div>
    <div class="sum-row"><span>Livraison</span><span>${fcfa(o.frais_livraison)}</span></div><div class="sum-row total"><span>Total</span><span>${fcfa(o.total)}</span></div>
    <div class="tools" style="margin-top:1rem"><label>Statut :</label><select class="field" id="ns">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${k === o.statut ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <button class="btn" data-act="set-status" data-id="${o.id}">Mettre à jour</button><button class="btn ghost" data-act="close-modal">Fermer</button></div>
    <p class="hint">Annuler une commande remet automatiquement les articles en stock.</p></div></div>`;
}

/* ---------- Clients ---------- */
async function viewCustomers() {
  const rows = await api('/customers');
  $('#view').innerHTML = `<h1>Clients</h1><div class="tbl-wrap"><table><thead><tr><th>Nom</th><th>Téléphone</th><th>Adresse</th><th>Commandes</th><th>Dépensé</th><th>Inscrit le</th></tr></thead><tbody>
    ${rows.map(c => `<tr><td>${esc(c.prenom)} ${esc(c.nom)}</td><td>${esc(c.telephone)}</td><td>${esc(c.adresse)}</td><td>${c.commandes}</td><td>${fcfa(c.depense)}</td><td>${dt(c.cree_le)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Aucun client.</td></tr>'}</tbody></table></div>`;
}

/* ---------- Promotions ---------- */
async function viewPromos() {
  const list = await api('/products');
  $('#view').innerHTML = `<h1>Promotions</h1><p class="muted" style="margin-bottom:1rem">Définissez un prix promo inférieur au prix normal. Laissez vide pour retirer la promotion.</p>
    <div class="tbl-wrap"><table><thead><tr><th>Produit</th><th>Prix</th><th>Prix promo</th><th></th></tr></thead><tbody>
    ${list.map(p => `<tr><td>${esc(p.nom)}</td><td>${fcfa(p.prix)}</td><td><input class="num" type="number" min="1" id="pr${p.id}" value="${p.prix_promo ?? ''}"></td><td><button class="btn small" data-act="save-promo" data-id="${p.id}">Appliquer</button></td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Zones de livraison ---------- */
async function viewZones() {
  const z = await api('/zones');
  $('#view').innerHTML = `<h1>Zones &amp; frais de livraison</h1><div class="tbl-wrap"><table><thead><tr><th>Zone</th><th>Frais (FCFA)</th><th>Délai</th><th></th></tr></thead><tbody>
    ${z.map(r => `<tr><td><input class="field" id="zn${r.id}" value="${esc(r.nom)}"></td><td><input class="num" type="number" min="0" id="zf${r.id}" value="${r.frais}"></td><td><input class="field" id="zd${r.id}" value="${esc(r.delai)}" style="width:110px"></td>
      <td class="actions"><button class="btn small" data-act="save-zone" data-id="${r.id}">Enregistrer</button><button class="btn small danger" data-act="del-zone" data-id="${r.id}">Suppr.</button></td></tr>`).join('')}
    <tr><td><input class="field" id="znn" placeholder="Nouvelle zone"></td><td><input class="num" type="number" min="0" id="znf" placeholder="Frais"></td><td><input class="field" id="znd" placeholder="Délai" style="width:110px"></td><td><button class="btn small" data-act="add-zone">Ajouter</button></td></tr></tbody></table></div>`;
}

/* ---------- Messages ---------- */
async function viewMessages() {
  const m = await api('/messages');
  $('#view').innerHTML = `<h1>Messages</h1>${m.map(x => `<div class="panel" style="margin-bottom:.8rem;${x.lu ? 'opacity:.65' : ''}"><strong>${esc(x.nom)}</strong> · ${esc(x.contact)} <span class="muted">· ${dt(x.cree_le)}</span>
    <p style="margin:.5rem 0;white-space:pre-line">${esc(x.message)}</p>${x.lu ? '' : `<button class="btn small ghost" data-act="read-msg" data-id="${x.id}">Marquer comme lu</button>`}</div>`).join('') || '<p class="muted">Aucun message.</p>'}`;
}

const views = { dash: viewDash, products: viewProducts, stocks: viewStocks, orders: viewOrders, customers: viewCustomers, promos: viewPromos, zones: viewZones, messages: viewMessages };

/* ---------- Actions ---------- */
document.addEventListener('click', guard(async e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t) return;
  if (t.dataset.tab) return setTab(t.dataset.tab);
  const id = t.dataset.id, a = t.dataset.act;
  if (a === 'logout') { await api('/logout', { method: 'POST' }); location.href = '/admin/login.html'; }
  else if (a === 'close-modal') $('#modal').innerHTML = '';
  else if (a === 'new-product') await productModal();
  else if (a === 'edit-product') await productModal(id);
  else if (a === 'rm-img') productModal.rm(+t.dataset.i);
  else if (a === 'del-product') { if (confirm('Supprimer définitivement ce produit ? (Les commandes passées sont conservées.)')) { await api('/products/' + id, { method: 'DELETE' }); toast('Produit supprimé'); viewProducts(); } }
  else if (a === 'save-stock') { await api('/stocks/' + id, { method: 'PUT', body: { quantite: $('#q' + id).value } }); toast('Stock mis à jour ✓'); }
  else if (a === 'order') await orderModal(id);
  else if (a === 'set-status') { await api(`/orders/${id}/status`, { method: 'PUT', body: { statut: $('#ns').value } }); $('#modal').innerHTML = ''; toast('Statut mis à jour ✓'); viewOrders(); }
  else if (a === 'save-promo') { await api(`/products/${id}/promo`, { method: 'PUT', body: { prix_promo: $('#pr' + id).value } }); toast('Promotion mise à jour ✓'); }
  else if (a === 'save-zone') { await api('/zones/' + id, { method: 'PUT', body: { nom: $('#zn' + id).value, frais: $('#zf' + id).value, delai: $('#zd' + id).value } }); toast('Zone enregistrée ✓'); }
  else if (a === 'del-zone') { if (confirm('Supprimer cette zone ?')) { await api('/zones/' + id, { method: 'DELETE' }); viewZones(); } }
  else if (a === 'add-zone') { await api('/zones', { method: 'POST', body: { nom: $('#znn').value, frais: $('#znf').value, delai: $('#znd').value } }); viewZones(); }
  else if (a === 'read-msg') { await api(`/messages/${id}/read`, { method: 'PUT' }); viewMessages(); }
}));

renderSide();
guard(views.dash)();
})();
