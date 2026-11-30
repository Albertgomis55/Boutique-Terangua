const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const { sign, requireAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();
const pj = v => (typeof v === 'string' ? JSON.parse(v) : v) || [];
const clean = (s, max) => String(s ?? '').trim().slice(0, max);
const list = s => [...new Set(String(s || '').split(',').map(x => x.trim()).filter(Boolean))].slice(0, 30);
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ---------- Authentification ---------- */
router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }),
  wrap(async (req, res) => {
    const email = clean(req.body.email, 150), password = String(req.body.password || '');
    const [rows] = await pool.query('SELECT * FROM administrateurs WHERE email = ?', [email]);
    // comparaison toujours effectuée pour limiter les écarts de temps de réponse
    const hash = rows[0]?.mot_de_passe || '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
    const ok = await bcrypt.compare(password, hash) && rows.length;
    if (!ok) return res.status(401).json({ error: 'Identifiants incorrects.' });
    res.cookie('admin_token', sign(rows[0]), {
      httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 3600 * 1000
    });
    res.json({ ok: true, nom: rows[0].nom });
  }));

router.post('/logout', (req, res) => { res.clearCookie('admin_token'); res.json({ ok: true }); });

router.use(requireAdmin);

router.get('/me', (req, res) => res.json({ nom: req.admin.nom, email: req.admin.email }));

/* ---------- Statistiques ---------- */
router.get('/stats', wrap(async (req, res) => {
  const [[tot]] = await pool.query(
    `SELECT COUNT(*) AS commandes, COALESCE(SUM(total),0) AS chiffre FROM commandes WHERE statut <> 'annulee'`);
  const [[att]] = await pool.query("SELECT COUNT(*) AS n FROM commandes WHERE statut = 'en_attente'");
  const [[cli]] = await pool.query('SELECT COUNT(*) AS n FROM utilisateurs');
  const [[bas]] = await pool.query(
    `SELECT COUNT(*) AS n FROM stocks s JOIN produits p ON p.id = s.produit_id WHERE s.quantite <= 3 AND p.actif = 1`);
  const [jours] = await pool.query(
    `SELECT DATE(cree_le) AS jour, COUNT(*) AS commandes, SUM(total) AS chiffre FROM commandes
     WHERE statut <> 'annulee' AND cree_le >= DATE_SUB(CURDATE(), INTERVAL 29 DAY) GROUP BY DATE(cree_le) ORDER BY jour`);
  const [top] = await pool.query(
    `SELECT nom_produit, SUM(quantite) AS qte, SUM(quantite * prix_unitaire) AS chiffre
     FROM details_commandes d JOIN commandes c ON c.id = d.commande_id WHERE c.statut <> 'annulee'
     GROUP BY nom_produit ORDER BY qte DESC LIMIT 5`);
  const [statuts] = await pool.query('SELECT statut, COUNT(*) AS n FROM commandes GROUP BY statut');
  res.json({ ...tot, en_attente: att.n, clients: cli.n, stock_bas: bas.n, jours, top, statuts });
}));

/* ---------- Catégories & zones ---------- */
router.get('/categories', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT id, nom FROM categories ORDER BY id');
  res.json(rows);
}));

router.get('/zones', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM zones_livraison ORDER BY frais');
  res.json(rows);
}));
router.put('/zones/:id', wrap(async (req, res) => {
  const frais = parseInt(req.body.frais);
  if (!(frais >= 0)) return res.status(400).json({ error: 'Frais invalides' });
  await pool.query('UPDATE zones_livraison SET frais = ?, delai = ?, nom = ? WHERE id = ?',
    [frais, clean(req.body.delai, 50), clean(req.body.nom, 100), req.params.id]);
  res.json({ ok: true });
}));
router.post('/zones', wrap(async (req, res) => {
  const frais = parseInt(req.body.frais);
  const nom = clean(req.body.nom, 100);
  if (!nom || !(frais >= 0)) return res.status(400).json({ error: 'Nom et frais requis' });
  await pool.query('INSERT INTO zones_livraison (nom, frais, delai) VALUES (?,?,?)', [nom, frais, clean(req.body.delai, 50)]);
  res.status(201).json({ ok: true });
}));
router.delete('/zones/:id', wrap(async (req, res) => {
  await pool.query('DELETE FROM zones_livraison WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

/* ---------- Produits ---------- */
router.get('/products', wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, c.nom AS categorie,
       (SELECT COALESCE(SUM(quantite),0) FROM stocks s WHERE s.produit_id = p.id) AS stock_total
     FROM produits p JOIN categories c ON c.id = p.categorie_id ORDER BY p.id DESC`);
  res.json(rows.map(p => ({ ...p, images: pj(p.images), tailles: pj(p.tailles), couleurs: pj(p.couleurs) })));
}));

router.get('/products/:id/stocks', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT id, taille, couleur, quantite FROM stocks WHERE produit_id = ? ORDER BY taille, couleur', [req.params.id]);
  res.json(rows);
}));

function parseProduct(req) {
  const prix = parseInt(req.body.prix);
  const promo = req.body.prix_promo === '' || req.body.prix_promo == null ? null : parseInt(req.body.prix_promo);
  const tailles = list(req.body.tailles), couleurs = list(req.body.couleurs);
  const nom = clean(req.body.nom, 200);
  if (!nom || !(prix > 0) || !parseInt(req.body.categorie_id)) throw Object.assign(new Error('Nom, catégorie et prix requis.'), { status: 400 });
  if (promo !== null && !(promo > 0 && promo < prix)) throw Object.assign(new Error('Le prix promo doit être inférieur au prix.'), { status: 400 });
  return {
    nom, prix, promo, categorie_id: parseInt(req.body.categorie_id),
    description: clean(req.body.description, 5000),
    tailles: tailles.length ? tailles : ['Unique'], couleurs: couleurs.length ? couleurs : ['Unique'],
    populaire: req.body.populaire === '1' || req.body.populaire === 'true' ? 1 : 0,
    actif: req.body.actif === '0' || req.body.actif === 'false' ? 0 : 1
  };
}

async function syncStocks(conn, id, tailles, couleurs, initial) {
  for (const t of tailles) for (const c of couleurs)
    await conn.query('INSERT IGNORE INTO stocks (produit_id, taille, couleur, quantite) VALUES (?,?,?,?)', [id, t, c, initial]);
  const [rows] = await conn.query('SELECT id, taille, couleur FROM stocks WHERE produit_id = ?', [id]);
  for (const r of rows) if (!tailles.includes(r.taille) || !couleurs.includes(r.couleur))
    await conn.query('DELETE FROM stocks WHERE id = ?', [r.id]);
}

function keptImages(req) {
  let kept = [];
  try { kept = JSON.parse(req.body.images_existantes || '[]'); } catch {}
  return kept.filter(u => typeof u === 'string' && (u.startsWith('/uploads/') || /^https:\/\//.test(u))).slice(0, 8);
}

router.post('/products', upload.array('images', 6), wrap(async (req, res) => {
  const p = parseProduct(req);
  const images = [...keptImages(req), ...req.files.map(f => '/uploads/' + f.filename)];
  const initial = Math.max(parseInt(req.body.stock_initial) || 0, 0);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query(
      `INSERT INTO produits (categorie_id, nom, description, prix, prix_promo, images, tailles, couleurs, populaire, actif)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [p.categorie_id, p.nom, p.description, p.prix, p.promo, JSON.stringify(images), JSON.stringify(p.tailles), JSON.stringify(p.couleurs), p.populaire, p.actif]);
    await syncStocks(conn, r.insertId, p.tailles, p.couleurs, initial);
    await conn.commit();
    res.status(201).json({ id: r.insertId });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

router.put('/products/:id', upload.array('images', 6), wrap(async (req, res) => {
  const p = parseProduct(req);
  const [old] = await pool.query('SELECT images FROM produits WHERE id = ?', [req.params.id]);
  if (!old.length) return res.status(404).json({ error: 'Produit introuvable' });
  const kept = keptImages(req);
  const images = [...kept, ...req.files.map(f => '/uploads/' + f.filename)];
  // supprime du disque les images locales retirées
  for (const u of pj(old[0].images)) if (u.startsWith('/uploads/') && !kept.includes(u)) {
    fs.unlink(path.join(__dirname, '../../public/uploads', path.basename(u)), () => {});
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `UPDATE produits SET categorie_id=?, nom=?, description=?, prix=?, prix_promo=?, images=?, tailles=?, couleurs=?, populaire=?, actif=? WHERE id=?`,
      [p.categorie_id, p.nom, p.description, p.prix, p.promo, JSON.stringify(images), JSON.stringify(p.tailles), JSON.stringify(p.couleurs), p.populaire, p.actif, req.params.id]);
    await syncStocks(conn, req.params.id, p.tailles, p.couleurs, 0);
    await conn.commit();
    res.json({ ok: true });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

router.delete('/products/:id', wrap(async (req, res) => {
  // les lignes de commande conservent le nom du produit (produit_id passe à NULL)
  await pool.query('DELETE FROM produits WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

/* Promotion rapide */
router.put('/products/:id/promo', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT prix FROM produits WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Produit introuvable' });
  let promo = null;
  if (req.body.prix_promo !== '' && req.body.prix_promo != null) {
    promo = parseInt(req.body.prix_promo);
    if (!(promo > 0 && promo < rows[0].prix)) return res.status(400).json({ error: 'Prix promo invalide' });
  }
  await pool.query('UPDATE produits SET prix_promo = ? WHERE id = ?', [promo, req.params.id]);
  res.json({ ok: true });
}));

/* ---------- Stocks ---------- */
router.put('/stocks/:id', wrap(async (req, res) => {
  const q = parseInt(req.body.quantite);
  if (!(q >= 0)) return res.status(400).json({ error: 'Quantité invalide' });
  await pool.query('UPDATE stocks SET quantite = ? WHERE id = ?', [q, req.params.id]);
  res.json({ ok: true });
}));

/* ---------- Commandes ---------- */
router.get('/orders', wrap(async (req, res) => {
  const statut = ['en_attente', 'confirmee', 'expediee', 'livree', 'annulee'].includes(req.query.statut) ? req.query.statut : null;
  const [rows] = await pool.query(
    `SELECT c.*, pa.moyen, pa.statut AS paiement_statut, l.mode AS mode_livraison
     FROM commandes c LEFT JOIN paiements pa ON pa.commande_id = c.id LEFT JOIN livraisons l ON l.commande_id = c.id
     ${statut ? 'WHERE c.statut = ?' : ''} ORDER BY c.id DESC LIMIT 200`, statut ? [statut] : []);
  res.json(rows);
}));

router.get('/orders/:id', wrap(async (req, res) => {
  const [[o]] = await pool.query(
    `SELECT c.*, pa.moyen, pa.statut AS paiement_statut FROM commandes c
     LEFT JOIN paiements pa ON pa.commande_id = c.id WHERE c.id = ?`, [req.params.id]);
  if (!o) return res.status(404).json({ error: 'Introuvable' });
  const [lignes] = await pool.query('SELECT * FROM details_commandes WHERE commande_id = ?', [o.id]);
  res.json({ ...o, lignes });
}));

router.put('/orders/:id/status', wrap(async (req, res) => {
  const statut = req.body.statut;
  if (!['en_attente', 'confirmee', 'expediee', 'livree', 'annulee'].includes(statut))
    return res.status(400).json({ error: 'Statut invalide' });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[o]] = await conn.query('SELECT statut FROM commandes WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!o) { await conn.rollback(); return res.status(404).json({ error: 'Introuvable' }); }
    if (statut === 'annulee' && o.statut !== 'annulee') {
      // remet le stock en place
      const [lignes] = await conn.query('SELECT produit_id, taille, couleur, quantite FROM details_commandes WHERE commande_id = ?', [req.params.id]);
      for (const l of lignes) if (l.produit_id)
        await conn.query('UPDATE stocks SET quantite = quantite + ? WHERE produit_id = ? AND taille = ? AND couleur = ?',
          [l.quantite, l.produit_id, l.taille, l.couleur]);
    }
    if (o.statut === 'annulee' && statut !== 'annulee') {
      await conn.rollback();
      return res.status(409).json({ error: 'Une commande annulée ne peut pas être rouverte.' });
    }
    await conn.query('UPDATE commandes SET statut = ? WHERE id = ?', [statut, req.params.id]);
    // paiement à la livraison : marqué payé à la livraison effective
    if (statut === 'livree')
      await conn.query("UPDATE paiements SET statut = 'paye' WHERE commande_id = ? AND moyen = 'livraison'", [req.params.id]);
    await conn.commit();
    res.json({ ok: true });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

/* ---------- Clients & messages ---------- */
router.get('/customers', wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.*, COUNT(c.id) AS commandes, COALESCE(SUM(CASE WHEN c.statut <> 'annulee' THEN c.total END),0) AS depense
     FROM utilisateurs u LEFT JOIN commandes c ON c.utilisateur_id = u.id GROUP BY u.id ORDER BY u.id DESC LIMIT 300`);
  res.json(rows);
}));

router.get('/messages', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM messages_contact ORDER BY id DESC LIMIT 100');
  res.json(rows);
}));
router.put('/messages/:id/read', wrap(async (req, res) => {
  await pool.query('UPDATE messages_contact SET lu = 1 WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
