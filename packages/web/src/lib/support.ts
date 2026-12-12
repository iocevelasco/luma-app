/** WhatsApp de soporte, en formato internacional sin el `+` (wa.me). */
export const SUPPORT_WHATSAPP_NUMBER = '584129176403';

export function supportWhatsAppUrl(message: string): string {
  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
