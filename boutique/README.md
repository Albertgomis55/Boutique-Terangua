# Boutique Teranga — Site e-commerce (Node.js + Express + MySQL)

Boutique en ligne de vêtements, chaussures, sacs, accessoires, montres/bijoux et beauté, adaptée au marché sénégalais (Wave, Orange Money, paiement à la livraison, frais de livraison par zone).

## 1. Architecture

```
boutique/
├── package.json
├── .env.example               # variables d'environnement (à copier en .env)
├── database/
│   ├── schema.sql             # tables + relations
│   └── seed.sql               # données de démonstration
├── scripts/
│   ├── init-db.js             # crée la base, applique schema.sql + seed.sql
│   └── create-admin.js        # crée / réinitialise un administrateur
├── server/
│   ├── app.js                 # point d'entrée Express (sécurité, routes, statique)
│   ├── config/db.js           # pool MySQL
│   ├── middleware/
│   │   ├── auth.js            # JWT admin (cookie httpOnly)
│   │   └── upload.js          # upload d'images (multer, contrôle de type/taille)
│   ├── services/
│   │   ├── payments.js        # Wave + Orange Money (API réelles, via .env)
│   │   └── notify.js          # notifications de commande (log + WhatsApp lien)
│   └── routes/
│       ├── public.js          # catalogue, zones, commande, suivi, contact
│       ├── payments.js        # webhooks Wave / Orange Money
│       └── admin.js           # API admin (produits, stocks, commandes...)
└── public/                    # frontend (HTML/CSS/JS, responsive)
    ├── index.html  boutique.html  produit.html  panier.html
    ├── commande.html  suivi.html  a-propos.html  contact.html
    ├── css/style.css   js/app.js
    └── admin/ login.html  index.html  admin.js
```

**Choix techniques** : frontend HTML/CSS/JS pur (pas d'étape de build), backend Node.js/Express, MySQL (mysql2, requêtes préparées), authentification admin par JWT en cookie httpOnly + bcrypt, Helmet, limitation de débit, validation côté serveur.

## 2. Installation

Prérequis : Node.js 18+ et MySQL 8 (ou MariaDB 10.5+).

```bash
cd boutique
npm install
cp .env.example .env          # puis éditez .env (identifiants MySQL, JWT_SECRET...)
npm run db:init               # crée la base + tables + données de démo
npm run admin:create          # crée l'administrateur (demande email / mot de passe)
npm start                     # http://localhost:3000
```

- Boutique : http://localhost:3000
- Admin : http://localhost:3000/admin/login.html
- Un compte admin de démonstration n'est PAS créé automatiquement : utilisez `npm run admin:create`
  (ou `ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create` en non-interactif).

## 3. Paiements (réels, pas de simulation)

- **Paiement à la livraison** : fonctionne sans configuration.
- **Wave** (Checkout API) : renseignez `WAVE_API_KEY` et `WAVE_WEBHOOK_SECRET` dans `.env` (compte Wave Business). Le client est redirigé vers la page de paiement Wave ; le webhook `POST /api/payments/wave/webhook` (signature HMAC vérifiée) confirme le paiement.
- **Orange Money** (Web Payment) : renseignez `OM_CLIENT_ID`, `OM_CLIENT_SECRET`, `OM_MERCHANT_KEY` (portail développeurs Orange). Le webhook `POST /api/payments/orange/notify` est vérifié par `notif_token`.
- Tant que les clés d'un prestataire ne sont pas renseignées, ce moyen de paiement est **automatiquement masqué** côté client (aucun faux paiement).
- Les webhooks doivent être joignables publiquement (HTTPS) : définissez `PUBLIC_URL` (ex. `https://votreboutique.sn`).
- **Important** : les formats d'API des prestataires évoluent. Vérifiez `server/services/payments.js` avec la documentation officielle Wave et Orange et testez en environnement sandbox avant la mise en production.

## 4. Sécurité

- Mots de passe hachés (bcrypt), JWT httpOnly + SameSite=Strict, `Secure` en production.
- Requêtes SQL préparées partout, échappement HTML côté client.
- Helmet (CSP), rate limiting sur la connexion et la commande.
- Upload limité à JPG/PNG/WebP, 3 Mo, noms de fichiers aléatoires.
- Mettez le site derrière HTTPS (Nginx/Caddy) en production et changez `JWT_SECRET`.

## 5. Photos de démonstration

Les produits de démo utilisent des images d'illustration aléatoires (picsum.photos), qui ne représentent pas les vrais articles. Remplacez-les par vos propres photos via l'admin (upload).
