// WhatsApp is the only conversation channel (fixed decision). Bruno's business number.
export const WHATSAPP = '5554996863991'

export const waLink = (text) => `https://wa.me/${WHATSAPP}${text ? `?text=${encodeURIComponent(text)}` : ''}`
