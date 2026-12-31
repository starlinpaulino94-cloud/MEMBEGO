'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { solicitarRecuperacion } from '@/modules/auth/recuperarActions'
import { Pantalla } from './piezas'

export function ContrasenaNueva({ correo }: { correo: string }) {
  const [enviado, setEnviado] = useState(false)
  const [ocupado, empezar] = useTransition()
  const enviar = () =>
    empezar(async () => {
      const r = await solicitarRecuperacion(correo).catch(() => ({ error: 'No se pudo enviar. Revisa tu conexión.' }))
      if (r.error) return void toast.error(r.error)
      setEnviado(true)
      toast.success('Enlace enviado')
    })
  return (
    <Pantalla clave="contrasena" titulo="Contraseña" volver="/cliente/ajustes">
      <div className="des-c" aria-live="polite">
        {enviado ? (
          <p>
            Te enviamos el enlace a <b>{correo}</b>. Si no lo ves, revisa el correo no deseado.
          </p>
        ) : (
          <p>
            Te enviamos un enlace a {correo} para crear una contraseña nueva.
          </p>
        )}
      </div>
      <Button className="des-cta" loading={ocupado} disabled={ocupado} onClick={enviar}>
        {enviado ? 'Enviar otra vez' : 'Enviar enlace'}
      </Button>
    </Pantalla>
  )
}
