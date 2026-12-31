'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { mensajeDeStorage } from '@/lib/storage-errores'
import { createClient } from '@/lib/supabase/client'

/** Sube la foto de perfil ya encuadrada (cuadrada, 400×400). Devuelve la dirección a guardar y otra que obliga al navegador a refrescarla. */
export function useSubirFoto(clienteId: string, alSubir: (foto: { url: string; fresca: string }) => void, exito = 'Foto actualizada.') {
  const [subiendo, setSubiendo] = useState(false)

  async function subir(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Solo se aceptan imágenes JPG, PNG o WEBP.')
      return
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error('La imagen no puede superar 3 MB.')
      return
    }

    setSubiendo(true)
    try {
      const supabase = createClient()
      const path = `avatars/${clienteId}.${file.name.split('.').pop()}`
      const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true })
      if (error) throw error
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      alSubir({ url: data.publicUrl, fresca: `${data.publicUrl}?t=${Date.now()}` })
      toast.success(exito)
    } catch (err) {
      console.error('[avatar-upload]', err)
      toast.error(mensajeDeStorage(err, { maxMb: 3 }))
    } finally {
      setSubiendo(false)
    }
  }

  return { subiendo, subir }
}
