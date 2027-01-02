import { confirmarImagenCatalogo, prepararSubidaImagenCatalogo } from '@/modules/catalog/actions'
import type { Encuadre } from '@/lib/imagen/formatos'
import { createClient } from '@/lib/supabase/client'
import { mensajeDeStorage } from '@/lib/storage-errores'

export const IMAGENES_ACEPTADAS = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_MB_IMAGEN = 5
const BUCKET = 'promociones'

/** Comprobación de cortesía (tipo y tamaño); la que vale la hace el servidor, por la firma del archivo. */
export function motivoParaNoSubir(file: File): string | null {
  if (!IMAGENES_ACEPTADAS.includes(file.type)) return 'Formato no permitido. Usa JPG, PNG o WebP.'
  if (file.size > MAX_MB_IMAGEN * 1024 * 1024) return `La imagen no puede superar ${MAX_MB_IMAGEN} MB.`
  return null
}

/**
 * Tres pasos (ver `prepararSubidaImagenCatalogo`): el servidor decide la ruta y firma una URL de un solo uso; el archivo va
 * DIRECTO a Storage desde aquí, sin pasar por la Server Action (y sin su límite de cuerpo); el servidor comprueba el archivo
 * subido, genera las versiones con el encuadre elegido y registra la fila. Devuelve el motivo si no se pudo, o `null`.
 */
export async function subirImagenDeCatalogo(itemId: string, file: File, encuadre: Encuadre): Promise<string | null> {
  try {
    const permiso = await prepararSubidaImagenCatalogo(itemId, file.type)
    if (!permiso.ok) return permiso.error
    const { error } = await createClient()
      .storage.from(BUCKET)
      .uploadToSignedUrl(permiso.path, permiso.token, file, { contentType: file.type, upsert: false })
    if (error) {
      console.error('[catalogo-imagen] uploadToSignedUrl:', error.message)
      return mensajeDeStorage(error, { maxMb: MAX_MB_IMAGEN })
    }
    const r = await confirmarImagenCatalogo(itemId, permiso.path, encuadre)
    return r.ok ? null : r.error
  } catch (e) {
    console.error('[catalogo-imagen]', e)
    return mensajeDeStorage(e, { maxMb: MAX_MB_IMAGEN })
  }
}
