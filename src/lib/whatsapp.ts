/** Enlace de WhatsApp desde un teléfono local (es-DO: antepone 1 si falta). `null` si no hay un número utilizable. */
export function enlaceWhatsApp(telefono: string | null, mensaje: string): string | null {
  if (!telefono) return null
  let digits = telefono.replace(/\D/g, '')
  if (digits.length === 10 && !digits.startsWith('1')) digits = `1${digits}`
  if (digits.length < 10) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(mensaje)}`
}
