const express = require('express');
const pool = require('../config/db');
const pay = require('../services/payments');

const router = express.Router();

async function markPaid(paiementId, commandeId, paid) {
  const [r] = await pool.query(
    "UPDATE paiements SET statut = ? WHERE id = ? AND statut = 'en_attente'", [paid ? 'paye' : 'echoue', paiementId]);
  if (r.affectedRows && paid) {
    await pool.query("UPDATE commandes SET statut = 'confirmee' WHERE id = ? AND statut = 'en_attente'", [commandeId]);
  }
}

/* Wave : le corps brut (Buffer) est fourni par express.raw dans app.js */
router.post('/wave/webhook', async (req, res) => {
  const raw = req.body instanceof Buffer ? req.body.toString('utf8') : '';
  if (!pay.waveVerifySignature(raw, req.get('Wave-Signature'))) return res.status(401).end();
  let evt;
  try { evt = JSON.parse(raw); } catch { return res.status(400).end(); }
  const d = evt.data || {};
  if (evt.type === 'checkout.session.completed' || evt.type === 'checkout.session.payment_failed') {
    const [rows] = await pool.query(
      `SELECT pa.id, pa.commande_id, pa.montant FROM paiements pa JOIN commandes c ON c.id = pa.commande_id
       WHERE c.reference = ? AND pa.moyen = 'wave'`, [d.client_reference]);
    if (rows.length) {
      const ok = evt.type === 'checkout.session.completed' &&
        (d.payment_status === undefined || d.payment_status === 'succeeded') &&
        (d.amount === undefined || Number(d.amount) === rows[0].montant);
      await markPaid(rows[0].id, rows[0].commande_id, ok);
    }
  }
  res.status(200).json({ received: true });
});

/* Orange Money : notification avec notif_token (comparé au jeton stocké) */
router.post('/orange/notify', async (req, res) => {
  const { status, notif_token } = req.body || {};
  if (!notif_token) return res.status(400).end();
  const [rows] = await pool.query(
    "SELECT id, commande_id FROM paiements WHERE moyen = 'orange_money' AND jeton = ?", [String(notif_token)]);
  if (!rows.length) return res.status(404).end();
  await markPaid(rows[0].id, rows[0].commande_id, status === 'SUCCESS');
  res.status(200).json({ received: true });
});

module.exports = router;
