-- Boutique Teranga — schéma MySQL
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  image VARCHAR(500) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS utilisateurs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  prenom VARCHAR(100) NOT NULL,
  telephone VARCHAR(30) NOT NULL UNIQUE,
  email VARCHAR(150) NULL,
  adresse VARCHAR(255) NULL,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS administrateurs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  mot_de_passe VARCHAR(255) NOT NULL,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS produits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  categorie_id INT NOT NULL,
  nom VARCHAR(200) NOT NULL,
  description TEXT,
  prix INT NOT NULL,                 -- en FCFA
  prix_promo INT NULL,               -- prix remisé (NULL = pas de promo)
  images JSON NOT NULL,              -- tableau d'URLs
  tailles JSON NOT NULL,             -- ex ["S","M","L"]
  couleurs JSON NOT NULL,            -- ex ["Noir","Blanc"]
  populaire TINYINT(1) DEFAULT 0,
  ventes INT DEFAULT 0,
  actif TINYINT(1) DEFAULT 1,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (categorie_id) REFERENCES categories(id),
  INDEX idx_nom (nom)
) ENGINE=InnoDB;

-- Un stock par variante (taille + couleur)
CREATE TABLE IF NOT EXISTS stocks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  produit_id INT NOT NULL,
  taille VARCHAR(30) NOT NULL DEFAULT 'Unique',
  couleur VARCHAR(50) NOT NULL DEFAULT 'Unique',
  quantite INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_variante (produit_id, taille, couleur),
  FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS zones_livraison (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  frais INT NOT NULL,
  delai VARCHAR(50) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS commandes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reference VARCHAR(20) NOT NULL UNIQUE,
  utilisateur_id INT NULL,
  nom VARCHAR(100) NOT NULL,
  prenom VARCHAR(100) NOT NULL,
  telephone VARCHAR(30) NOT NULL,
  adresse VARCHAR(255) NOT NULL,
  sous_total INT NOT NULL,
  frais_livraison INT NOT NULL,
  total INT NOT NULL,
  statut ENUM('en_attente','confirmee','expediee','livree','annulee') DEFAULT 'en_attente',
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE SET NULL,
  INDEX idx_tel (telephone)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS details_commandes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  commande_id INT NOT NULL,
  produit_id INT NULL,
  nom_produit VARCHAR(200) NOT NULL,
  taille VARCHAR(30) NOT NULL,
  couleur VARCHAR(50) NOT NULL,
  prix_unitaire INT NOT NULL,
  quantite INT NOT NULL,
  FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE CASCADE,
  FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS paiements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  commande_id INT NOT NULL,
  moyen ENUM('livraison','wave','orange_money') NOT NULL,
  montant INT NOT NULL,
  statut ENUM('en_attente','paye','echoue') DEFAULT 'en_attente',
  reference_externe VARCHAR(150) NULL,
  jeton VARCHAR(150) NULL,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS livraisons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  commande_id INT NOT NULL,
  zone_id INT NULL,
  mode ENUM('domicile','retrait') NOT NULL DEFAULT 'domicile',
  frais INT NOT NULL,
  FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE CASCADE,
  FOREIGN KEY (zone_id) REFERENCES zones_livraison(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS messages_contact (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  contact VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  lu TINYINT(1) DEFAULT 0,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
