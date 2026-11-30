SET NAMES utf8mb4;

INSERT INTO categories (id, nom, slug) VALUES
(1,'Vêtements hommes','hommes'),
(2,'Vêtements femmes','femmes'),
(3,'Vêtements enfants','enfants'),
(4,'Chaussures','chaussures'),
(5,'Sacs et accessoires','sacs-accessoires'),
(6,'Montres et bijoux','montres-bijoux'),
(7,'Articles de beauté','beaute'),
(8,'Autres produits','autres');

INSERT INTO zones_livraison (id, nom, frais, delai) VALUES
(1,'Dakar centre (Plateau, Médina, Fann)',1500,'24h'),
(2,'Dakar banlieue (Pikine, Guédiawaye, Parcelles)',2000,'24h'),
(3,'Rufisque / Diamniadio / Bargny',2500,'24-48h'),
(4,'Thiès / Mbour / Saly',3500,'48h'),
(5,'Autres régions du Sénégal',5000,'2-4 jours');

-- Photos de démonstration (picsum.photos) : à remplacer par vos vraies photos via l'admin
INSERT INTO produits (id, categorie_id, nom, description, prix, prix_promo, images, tailles, couleurs, populaire, ventes) VALUES
(1,1,'Chemise lin Dakar','Chemise en lin léger, coupe droite, idéale pour la chaleur. Lavable en machine à 30°C.',15000,NULL,
 '["https://picsum.photos/seed/chemise1/700/800","https://picsum.photos/seed/chemise2/700/800"]','["S","M","L","XL"]','["Blanc","Bleu ciel","Beige"]',1,42),
(2,1,'Boubou moderne brodé','Boubou homme en bazin riche avec broderies, pour cérémonies et fêtes.',45000,39000,
 '["https://picsum.photos/seed/boubou1/700/800","https://picsum.photos/seed/boubou2/700/800"]','["M","L","XL","XXL"]','["Bleu nuit","Blanc","Bordeaux"]',1,31),
(3,1,'Jean slim stretch','Jean coupe slim, coton stretch confortable.',18000,NULL,
 '["https://picsum.photos/seed/jean1/700/800"]','["38","40","42","44"]','["Bleu","Noir"]',0,18),
(4,2,'Robe wax élégante','Robe longue en tissu wax, coupe évasée, finitions soignées.',28000,NULL,
 '["https://picsum.photos/seed/robe1/700/800","https://picsum.photos/seed/robe2/700/800"]','["S","M","L","XL"]','["Orange","Vert","Jaune"]',1,55),
(5,2,'Ensemble pagne deux pièces','Haut + jupe assortis en pagne, parfait pour le quotidien chic.',32000,26000,
 '["https://picsum.photos/seed/ensemble1/700/800"]','["S","M","L"]','["Multicolore"]',1,27),
(6,2,'Top satin','Top satiné fluide, bretelles réglables.',12000,NULL,
 '["https://picsum.photos/seed/top1/700/800"]','["S","M","L"]','["Noir","Rose","Blanc"]',0,12),
(7,3,'Ensemble enfant coton','T-shirt et short en coton doux pour enfant.',9000,NULL,
 '["https://picsum.photos/seed/enfant1/700/800"]','["4 ans","6 ans","8 ans","10 ans"]','["Bleu","Rouge"]',0,20),
(8,3,'Robe fillette fleurie','Robe légère à motifs fleuris pour fillette.',11000,8500,
 '["https://picsum.photos/seed/fillette1/700/800"]','["4 ans","6 ans","8 ans"]','["Rose","Jaune"]',1,16),
(9,4,'Baskets urbaines','Baskets confortables, semelle amortissante.',25000,NULL,
 '["https://picsum.photos/seed/basket1/700/800","https://picsum.photos/seed/basket2/700/800"]','["39","40","41","42","43","44"]','["Blanc","Noir"]',1,47),
(10,4,'Sandales cuir femme','Sandales en cuir véritable, fabrication artisanale.',14000,NULL,
 '["https://picsum.photos/seed/sandale1/700/800"]','["36","37","38","39","40"]','["Marron","Noir"]',0,22),
(11,5,'Sac à main cuir','Sac à main spacieux avec bandoulière amovible.',22000,18000,
 '["https://picsum.photos/seed/sac1/700/800","https://picsum.photos/seed/sac2/700/800"]','["Unique"]','["Noir","Camel","Rouge"]',1,38),
(12,5,'Casquette brodée','Casquette ajustable en coton.',6000,NULL,
 '["https://picsum.photos/seed/casquette1/700/800"]','["Unique"]','["Noir","Blanc","Bleu"]',0,25),
(13,6,'Montre classique homme','Montre à quartz, bracelet acier, étanche 30 m.',35000,NULL,
 '["https://picsum.photos/seed/montre1/700/800"]','["Unique"]','["Argent","Doré"]',1,19),
(14,6,'Collier perles dorées','Collier élégant, plaqué or, fermoir sécurisé.',10000,7500,
 '["https://picsum.photos/seed/collier1/700/800"]','["Unique"]','["Doré"]',0,14),
(15,7,'Beurre de karité pur 250g','Beurre de karité naturel pour la peau et les cheveux.',4500,NULL,
 '["https://picsum.photos/seed/karite1/700/800"]','["Unique"]','["Unique"]',1,60),
(16,7,'Parfum floral 50ml','Eau de parfum aux notes florales et boisées.',20000,NULL,
 '["https://picsum.photos/seed/parfum1/700/800"]','["Unique"]','["Unique"]',0,13),
(17,8,'Écharpe en soie','Écharpe légère, multi-usages.',8000,NULL,
 '["https://picsum.photos/seed/echarpe1/700/800"]','["Unique"]','["Rouge","Bleu","Vert"]',0,9);
