require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcryptjs');
const pool = require('../server/config/db');

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(r => rl.question(q, a => { rl.close(); r(a.trim()); }));
}

(async () => {
  const email = process.env.ADMIN_EMAIL || await ask('Email admin : ');
  const password = process.env.ADMIN_PASSWORD || await ask('Mot de passe (min. 10 caractères) : ');
  const nom = process.env.ADMIN_NAME || 'Administrateur';
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Email invalide');
  if (password.length < 10) throw new Error('Mot de passe trop court (min. 10 caractères)');
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO administrateurs (nom, email, mot_de_passe) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE mot_de_passe = VALUES(mot_de_passe), nom = VALUES(nom)`,
    [nom, email, hash]
  );
  console.log('Administrateur enregistré :', email);
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });
