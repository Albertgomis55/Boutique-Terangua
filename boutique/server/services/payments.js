const crypto = require('crypto');

const PUBLIC_URL = () => (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');

const waveEnabled = () => !!process.env.WAVE_API_KEY;
const omEnabled = () => !!(process.env.OM_CLIENT_ID && process.env.OM_CLIENT_SECRET && process.env.OM_MERCHANT_KEY);

/* ---------- Wave Checkout API ----------
   Doc : https://docs.wave.com/checkout
   Crée une session ; le client est redirigé vers wave_launch_url. */
async function waveCreateSession({ amount, reference }) {
  const res = await fetch('https://api.wave.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WAVE_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      amount: String(amount),
      currency: 'XOF',
      client_reference: reference,
      success_url: `${PUBLIC_URL()}/suivi.html?ref=${encodeURIComponent(reference)}&paiement=ok`,
      error_url: `${PUBLIC_URL()}/suivi.html?ref=${encodeURIComponent(reference)}&paiement=echec`
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Wave: ' + (data.message || res.status));
  return { url: data.wave_launch_url, externalId: data.id };
}

/* Vérifie la signature du webhook Wave (en-tête Wave-Signature: t=...,v1=...) */
function waveVerifySignature(rawBody, header) {
  const secret = process.env.WAVE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')));
  if (!parts.t || !parts.v1) return false;
  const expected = crypto.createHmac('sha256', secret).update(parts.t + rawBody).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(parts.v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- Orange Money Web Payment ----------
   Doc : https://developer.orange.com (API Orange Money Webpay Sénégal) */
let omToken = { value: null, exp: 0 };
async function omGetToken() {
  if (omToken.value && Date.now() < omToken.exp) return omToken.value;
  const basic = Buffer.from(`${process.env.OM_CLIENT_ID}:${process.env.OM_CLIENT_SECRET}`).toString('base64');
  const res = await fetch('https://api.orange.com/oauth/v3/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error('Orange Money: authentification refusée');
  omToken = { value: data.access_token, exp: Date.now() + (data.expires_in - 60) * 1000 };
  return omToken.value;
}

async function omCreatePayment({ amount, reference }) {
  const token = await omGetToken();
  const env = process.env.OM_ENV === 'sn' ? 'sn' : 'dev';
  const res = await fetch(`https://api.orange.com/orange-money-webpay/${env}/v1/webpayment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      merchant_key: process.env.OM_MERCHANT_KEY,
      currency: env === 'dev' ? 'OUV' : 'XOF',
      order_id: reference,
      amount,
      return_url: `${PUBLIC_URL()}/suivi.html?ref=${encodeURIComponent(reference)}&paiement=ok`,
      cancel_url: `${PUBLIC_URL()}/suivi.html?ref=${encodeURIComponent(reference)}&paiement=echec`,
      notif_url: `${PUBLIC_URL()}/api/payments/orange/notify`,
      lang: 'fr',
      reference
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.payment_url) throw new Error('Orange Money: ' + (data.message || res.status));
  return { url: data.payment_url, externalId: data.pay_token, notifToken: data.notif_token };
}

module.exports = { waveEnabled, omEnabled, waveCreateSession, waveVerifySignature, omCreatePayment };
