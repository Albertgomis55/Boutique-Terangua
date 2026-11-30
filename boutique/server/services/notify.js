// Notifications de commande : journal serveur + lien WhatsApp pour le vendeur.
// Pour l'envoi automatique de SMS/WhatsApp, branchez ici le prestataire de votre choix.
function waLink(text) {
  const num = (process.env.SHOP_WHATSAPP || '').replace(/\D/g, '');
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

function newOrder(order) {
  const msg = `Nouvelle commande ${order.reference} — ${order.prenom} ${order.nom} (${order.telephone}) — ${order.total} FCFA`;
  console.log('[COMMANDE]', msg);
  return waLink(msg);
}

module.exports = { newOrder, waLink };
