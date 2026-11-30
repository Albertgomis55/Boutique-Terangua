const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../config/db');
const pay = require('../services/payments');
const notify = require('../services/notify');

const router = express.Router();

const pj = v => (typeof v === 'string' ? JSON.parse(v) : v) || [];
const fmtProduct = p => ({ ...p, images: pj(p.images), tailles: pj(p.tailles), couleurs: pj(p.couleurs) });
const clean = (s, max) => String(s ?? '').trim().slice(0, max);

router.get('/config', (req, res) => {
  res.json({
    nom: process.env.SHOP_NAME || 'Boutique',
    telephone: process.env.SHOP_PHONE || '',
    whatsapp: (process.env.SHOP_WHATSAPP || '').replace(/\D/g, ''),
    adresse: process.env.SHOP_ADDRESS || '',
    paiements: [
      { id: 'livraison', label: 'Paiement à la livraison' },
      ...(pay.waveEnabled() ? [{ id: 'wave', label: 'Wave' }] : []),
      ...(pay.omEnabled() ? [{ id: 'orange_money', label: 'Orange Money' }] : [])
    ]
  });
});

router.get('/categories', async (req, res) => {
  const [rows] = await pool.query('SELECT id, nom, slug FROM categories ORDER BY id');
  res.json(rows);
});

router.get('/zones', async (req, res) => {
  const [rows] = await pool.query('SELECT id, nom, frais, delai FROM zones_livraison ORDER BY frais');
  res.json(rows);
});

router.get('/products', async (req, res) => {
  const where = ['p.actif = 1'];
  const params = [];
  const q = clean(req.query.q, 100);
  if (q) { where.push('p.nom LIKE ?'); params.push(`%${q}%`); }
  if (req.query.cat) { where.push('c.slug = ?'); params.push(clean(req.query.cat, 100)); }
  const effective = 'COALESCE(p.prix_promo, p.prix)';
  if (req.query.min) { where.push(`${effective} >= ?`); params.push(parseInt(req.query.min) || 0); }
  if (req.query.max) { where.push(`${effective} <= ?`); params.push(parseInt(req.query.max) || 0); }
  if (req.query.taille) {
    where.push('EXISTS (SELECT 1 FROM stocks s WHERE s.produit_id = p.id AND s.taille = ? AND s.quantite > 0)');
    params.push(clean(req.query.taille, 30));
  }
  if (req.query.couleur) {
    where.push('EXISTS (SELECT 1 FROM stocks s WHERE s.produit_id = p.id AND s.couleur = ? AND s.quantite > 0)');
    params.push(clean(req.query.couleur, 50));
  }
  if (req.query.promo === '1') where.push('p.prix_promo IS NOT NULL');
  if (req.query.populaire === '1') where.push('p.populaire = 1');

  const orders = {
    prix_asc: `${effective} ASC`, prix_desc: `${effective} DESC`,
    populaire: 'p.ventes DESC', nouveau: 'p.cree_le DESC, p.id DESC'
  };
  const order = orders[req.query.tri] || 'p.id DESC';
  const limit = Math.min(parseInt(req.query.limit) || 60, 100);

  const [rows] = await pool.query(
    `SELECT p.*, c.nom AS categorie, c.slug AS categorie_slug,
            (SELECT COALESCE(SUM(quantite),0) FROM stocks s WHERE s.produit_id = p.id) AS stock_total
     FROM produits p JOIN categories c ON c.id = p.categorie_id
     WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ?`,
    [...params, limit]
  );
  res.json(rows.map(fmtProduct));
});

router.get('/products/:id', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, c.nom AS categorie, c.slug AS categorie_slug FROM produits p
     JOIN categories c ON c.id = p.categorie_id WHERE p.id = ? AND p.actif = 1`, [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Produit introuvable' });
  const [stocks] = await pool.query('SELECT taille, couleur, quantite FROM stocks WHERE produit_id = ?', [req.params.id]);
  res.json({ ...fmtProduct(rows[0]), stocks });
});

/* ---------- Commande ---------- */
const orderLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

router.post('/orders', orderLimiter, async (req, res) => {
  const b = req.body || {};
  const nom = clean(b.nom, 100), prenom = clean(b.prenom, 100);
  const telephone = clean(b.telephone, 30).replace(/[^\d+ ]/g, '');
  const adresse = clean(b.adresse, 255);
  const mode = b.mode === 'retrait' ? 'retrait' : 'domicile';
  const moyen = ['livraison', 'wave', 'orange_money'].includes(b.paiement) ? b.paiement : null;
  const items = Array.isArray(b.items) ? b.items.slice(0, 50) : [];

  if (!nom || !prenom || telephone.replace(/\D/g, '').length < 9 || (mode === 'domicile' && !adresse))
    return res.status(400).json({ error: 'Veuillez remplir tous les champs obligatoires.' });
  if (!moyen) return res.status(400).json({ error: 'Moyen de paiement invalide.' });
  if (moyen === 'wave' && !pay.waveEnabled()) return res.status(400).json({ error: 'Wave indisponible.' });
  if (moyen === 'orange_money' && !pay.omEnabled()) return res.status(400).json({ error: 'Orange Money indisponible.' });
  if (!items.length) return res.status(400).json({ error: 'Panier vide.' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let frais = 0, zoneId = null;
    if (mode === 'domicile') {
      const [z] = await conn.query('SELECT id, frais FROM zones_livraison WHERE id = ?', [parseInt(b.zone_id) || 0]);
      if (!z.length) throw Object.assign(new Error('Zone de livraison invalide.'), { status: 400 });
      frais = z[0].frais; zoneId = z[0].id;
    }

    let sousTotal = 0;
    const lignes = [];
    for (const it of items) {
      const qte = parseInt(it.quantite);
      if (!(qte > 0) || qte > 20) throw Object.assign(new Error('Quantité invalide.'), { status: 400 });
      const [st] = await conn.query(
        `SELECT s.id, s.quantite, p.id AS pid, p.nom, COALESCE(p.prix_promo, p.prix) AS prix
         FROM stocks s JOIN produits p ON p.id = s.produit_id
         WHERE s.produit_id = ? AND s.taille = ? AND s.couleur = ? AND p.actif = 1 FOR UPDATE`,
        [parseInt(it.produit_id) || 0, clean(it.taille, 30), clean(it.couleur, 50)]);
      if (!st.length) throw Object.assign(new Error('Article indisponible.'), { status: 400 });
      if (st[0].quantite < qte)
        throw Object.assign(new Error(`Stock insuffisant pour « ${st[0].nom} » (${st[0].quantite} restant).`), { status: 409 });
      await conn.query('UPDATE stocks SET quantite = quantite - ? WHERE id = ?', [qte, st[0].id]);
      sousTotal += st[0].prix * qte;
      lignes.push({ pid: st[0].pid, nom: st[0].nom, taille: clean(it.taille, 30), couleur: clean(it.couleur, 50), prix: st[0].prix, qte });
    }
    const total = sousTotal + frais;

    // client (créé ou retrouvé via le téléphone)
    await conn.query(
      `INSERT INTO utilisateurs (nom, prenom, telephone, adresse) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE nom = VALUES(nom), prenom = VALUES(prenom), adresse = VALUES(adresse)`,
      [nom, prenom, telephone, adresse]);
    const [[u]] = await conn.query('SELECT id FROM utilisateurs WHERE telephone = ?', [telephone]);

    const reference = 'CMD' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 100);
    const [r] = await conn.query(
      `INSERT INTO commandes (reference, utilisateur_id, nom, prenom, telephone, adresse, sous_total, frais_livraison, total)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [reference, u.id, nom, prenom, telephone, mode === 'retrait' ? 'Retrait en boutique' : adresse, sousTotal, frais, total]);
    const cid = r.insertId;
    for (const l of lignes) {
      await conn.query(
        `INSERT INTO details_commandes (commande_id, produit_id, nom_produit, taille, couleur, prix_unitaire, quantite)
         VALUES (?,?,?,?,?,?,?)`, [cid, l.pid, l.nom, l.taille, l.couleur, l.prix, l.qte]);
      await conn.query('UPDATE produits SET ventes = ventes + ? WHERE id = ?', [l.qte, l.pid]);
    }
    await conn.query('INSERT INTO livraisons (commande_id, zone_id, mode, frais) VALUES (?,?,?,?)', [cid, zoneId, mode, frais]);
    const [p] = await conn.query('INSERT INTO paiements (commande_id, moyen, montant) VALUES (?,?,?)', [cid, moyen, total]);
    await conn.commit();

    notify.newOrder({ reference, nom, prenom, telephone, total });

    const out = { reference, total };
    if (moyen === 'wave' || moyen === 'orange_money') {
      try {
        const s = moyen === 'wave'
          ? await pay.waveCreateSession({ amount: total, reference })
          : await pay.omCreatePayment({ amount: total, reference });
        await pool.query('UPDATE paiements SET reference_externe = ?, jeton = ? WHERE id = ?',
          [s.externalId || null, s.notifToken || null, p.insertId]);
        out.paymentUrl = s.url;
      } catch (e) {
        console.error('[PAIEMENT]', e.message);
        out.paymentError = 'Le paiement en ligne est momentanément indisponible. Votre commande est enregistrée : nous vous contacterons.';
      }
    }
    res.status(201).json(out);
  } catch (e) {
    await conn.rollback();
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: 'Erreur serveur.' });
  } finally {
    conn.release();
  }
});

router.get('/orders/track', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }), async (req, res) => {
  const ref = clean(req.query.ref, 20);
  const tel = clean(req.query.tel, 30).replace(/\D/g, '');
  if (!ref || tel.length < 9) return res.status(400).json({ error: 'Référence et téléphone requis.' });
  const [rows] = await pool.query(
    `SELECT c.id, c.reference, c.statut, c.sous_total, c.frais_livraison, c.total, c.cree_le, c.telephone,
            pa.moyen, pa.statut AS paiement_statut
     FROM commandes c LEFT JOIN paiements pa ON pa.commande_id = c.id WHERE c.reference = ?`, [ref]);
  // le téléphone doit correspondre (sinon même message que « introuvable »)
  if (!rows.length || rows[0].telephone.replace(/\D/g, '').slice(-9) !== tel.slice(-9))
    return res.status(404).json({ error: 'Commande introuvable.' });
  const [lignes] = await pool.query(
    'SELECT nom_produit, taille, couleur, prix_unitaire, quantite FROM details_commandes WHERE commande_id = ?', [rows[0].id]);
  const { id, telephone, ...order } = rows[0];
  res.json({ ...order, lignes });
});

router.post('/contact', rateLimit({ windowMs: 60 * 60 * 1000, limit: 10 }), async (req, res) => {
  const nom = clean(req.body.nom, 100), contact = clean(req.body.contact, 150), message = clean(req.body.message, 2000);
  if (!nom || !contact || message.length < 5) return res.status(400).json({ error: 'Champs requis manquants.' });
  await pool.query('INSERT INTO messages_contact (nom, contact, message) VALUES (?,?,?)', [nom, contact, message]);
  res.status(201).json({ ok: true });
});

module.exports = router;
