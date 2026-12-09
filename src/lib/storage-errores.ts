/**
 * Traduce el error de Supabase Storage a un mensaje que diga QUÉ falló.
 *
 * «No se pudo subir la imagen. Intenta de nuevo.» servía para todo: bucket
 * inexistente, clave de servicio caducada, formato rechazado por el bucket o
 * archivo demasiado grande. El administrador reintentaba sin poder arreglar
 * nada, porque la causa solo salía en el log del servidor. Aquí cada causa
 * conocida recibe su frase; lo desconocido conserva el mensaje genérico.
 *
 * No filtra nada sensible: los mensajes de Storage describen el bucket o la
 * petición, nunca datos de otra empresa.
 */
export function mensajeDeStorage(error: unknown, opciones: { maxMb: number }): string {
  const original =
    typeof error === 'string' ? error : error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : ''
  const texto = original.toLowerCase()

  if (/bucket not found|bucket .* does not exist/.test(texto)) {
    return 'El almacenamiento de imágenes no está configurado (falta el bucket «promociones»). Avisa al administrador de la plataforma.'
  }
  if (/mime ?type .*not supported|invalid mime|mime type is not allowed/.test(texto)) {
    return 'El almacenamiento rechazó el formato. Usa JPG, PNG o WebP.'
  }
  if (/exceeded the maximum allowed size|payload too large|too large|entity too large|413/.test(texto)) {
    return `La imagen no puede superar ${opciones.maxMb} MB.`
  }
  // Sin sesión válida en el navegador la subida sale como «anon» y Storage responde con un error de RLS aunque
  // el usuario tenga permiso: ocurre cuando el token de renovación caducó o se invalidó (visto en producción).
  if (/row-level security|violates row.level/.test(texto)) {
    return 'Tu sesión caducó o no tienes permiso para subir aquí. Cierra sesión, vuelve a entrar e inténtalo de nuevo.'
  }
  if (/jwt|invalid signature|signature verification|unauthorized|invalid token|401|403|not authorized/.test(texto)) {
    return 'El servidor no tiene acceso al almacenamiento (clave de servicio de Supabase no válida). Avisa al administrador de la plataforma.'
  }
  if (/already exists|duplicate|resource already exists/.test(texto)) {
    return 'Ya existe un archivo con ese nombre. Intenta de nuevo.'
  }
  if (/fetch failed|network|econn|timed? ?out|failed to fetch|load failed/.test(texto)) {
    return 'No se pudo conectar con el almacenamiento. Revisa tu conexión e intenta de nuevo.'
  }
  // Causa desconocida: se muestra el motivo que dio Storage (recortado) para
  // que el aviso diga algo accionable en vez de obligar a abrir los logs.
  const detalle = original.replace(/\s+/g, ' ').trim().slice(0, 120)
  return detalle ? `No se pudo subir la imagen (${detalle}). Intenta de nuevo.` : 'No se pudo subir la imagen. Intenta de nuevo.'
}
