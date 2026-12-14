export const YEMMA_WHATSAPP_NUMBER = '21693080722';

export type WhatsAppOrderItem = {
  productName: string;
  variantName: string;
  quantity: number;
};

export type WhatsAppOrderSummary = {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  zoneName?: string | null;
  deliveryAddress?: string | null;
  desiredDate?: string | null;
  notes?: string | null;
  items: WhatsAppOrderItem[];
};

export function buildOrderWhatsAppMessage(order: WhatsAppOrderSummary): string {
  const lines: string[] = [
    'Bonjour l’équipe YEMMA,',
    '',
    'Je viens de passer une commande sur votre site. Pourriez-vous confirmer sa bonne réception et sa prise en charge, s’il vous plaît ?',
    '',
    `Référence de commande : ${order.orderNumber}`,
    `Client : ${order.customerName.trim()}`,
    `Téléphone : ${order.customerPhone.trim()}`,
  ];

  if (order.items.length > 0) {
    lines.push('', 'Articles à préparer :');
    for (const item of order.items) {
      lines.push(
        `- ${item.quantity} × ${item.productName}${item.variantName ? ` (${item.variantName})` : ''}`,
      );
    }
  }

  if (order.zoneName) {
    lines.push('', `Zone de livraison : ${order.zoneName}`);
  }
  if (order.deliveryAddress?.trim()) {
    lines.push(`Adresse : ${order.deliveryAddress.trim()}`);
  }
  if (order.desiredDate) {
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(order.desiredDate);
    const formatted = new Intl.DateTimeFormat('fr-TN', {
      dateStyle: 'medium',
      ...(dateOnly ? { timeZone: 'UTC' } : { timeStyle: 'short', timeZone: 'Africa/Tunis' }),
    }).format(new Date(order.desiredDate));
    lines.push(`${dateOnly ? 'Date souhaitée' : 'Date et heure souhaitées'} : ${formatted}`);
  }
  if (order.notes?.trim()) {
    lines.push(`Précisions pour la préparation : ${order.notes.trim()}`);
  }

  lines.push(
    '',
    'Merci de me confirmer la disponibilité ainsi que l’horaire de livraison.',
    '',
    'Bien cordialement,',
    order.customerName.trim(),
  );

  return lines.join('\n');
}

export function buildOrderWhatsAppUrl(order: WhatsAppOrderSummary): string {
  return `https://wa.me/${YEMMA_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    buildOrderWhatsAppMessage(order),
  )}`;
}
