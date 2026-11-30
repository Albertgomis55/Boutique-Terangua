const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET === 'changez-moi') {
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET doit être défini en production');
  console.warn('[!] JWT_SECRET non défini : définissez-le dans .env');
}
const key = SECRET || 'dev-only-insecure';

function sign(admin) {
  return jwt.sign({ id: admin.id, email: admin.email, nom: admin.nom }, key, { expiresIn: '8h' });
}

function requireAdmin(req, res, next) {
  const token = req.cookies && req.cookies.admin_token;
  if (!token) return res.status(401).json({ error: 'Non authentifié' });
  try {
    req.admin = jwt.verify(token, key);
    next();
  } catch {
    res.status(401).json({ error: 'Session expirée' });
  }
}

module.exports = { sign, requireAdmin };
