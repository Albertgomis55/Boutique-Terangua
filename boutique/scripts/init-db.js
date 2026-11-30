require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

(async () => {
  const name = process.env.DB_NAME || 'boutique_teranga';
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error('DB_NAME invalide');
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: +(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    charset: 'utf8mb4'
  });
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await conn.query(`USE \`${name}\``);
  await conn.query(fs.readFileSync(path.join(__dirname, '../database/schema.sql'), 'utf8'));

  const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM produits');
  if (n === 0) {
    await conn.query(fs.readFileSync(path.join(__dirname, '../database/seed.sql'), 'utf8'));
    // Génère un stock (10) pour chaque variante taille x couleur
    const [prods] = await conn.query('SELECT id, tailles, couleurs FROM produits');
    for (const p of prods) {
      const t = typeof p.tailles === 'string' ? JSON.parse(p.tailles) : p.tailles;
      const c = typeof p.couleurs === 'string' ? JSON.parse(p.couleurs) : p.couleurs;
      for (const taille of t) for (const couleur of c) {
        await conn.query('INSERT IGNORE INTO stocks (produit_id, taille, couleur, quantite) VALUES (?,?,?,10)', [p.id, taille, couleur]);
      }
    }
    console.log('Données de démonstration insérées.');
  } else {
    console.log('La base contient déjà des produits : démo non réinsérée.');
  }
  await conn.end();
  console.log(`Base "${name}" prête.`);
})().catch(e => { console.error(e.message); process.exit(1); });
