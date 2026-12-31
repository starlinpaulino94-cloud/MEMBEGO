'use client'

import { useRef, useState } from 'react'
import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { miCodigoDeReferidoAction, reclamarRecompensaAction } from '@/modules/supply-v2/actions-fidelizacion'

/** «Cambiar» un premio por puntos. Si alcanza o no lo decide el servidor; un doble toque manda la misma clave y no gasta dos veces. */
export function CambiarPuntos({ premio, nombre, alcanza, faltan }: { premio: string; nombre: string; alcanza: boolean; faltan: number }) {
  const { ocupado, hacer } = useAccion()
  const clave = useRef<string | null>(null)
  if (!alcanza) {
    return (
      <button type="button" className="ini-pill des-claro" disabled>
        Te faltan {faltan.toLocaleString('en-US')}
      </button>
    )
  }
  const cambiar = () => {
    clave.current ??= `rec-${premio}-${crypto.randomUUID()}`
    const idempotencyKey = clave.current
    hacer(
      async () => {
        const r = await reclamarRecompensaAction({}, formulario({ rewardId: premio, idempotencyKey }))
        return { success: Boolean(r.success), error: r.error }
      },
      'Listo. Lo tienes en tu cuenta.',
      () => {
        clave.current = null
      },
    )
  }
  return (
    <button type="button" className="ini-pill" disabled={ocupado} onClick={cambiar} aria-label={`Cambiar mis puntos por ${nombre}`} data-testid="btn-reclamar-recompensa">
      Cambiar
    </button>
  )
}

/** El código para invitar a un programa de Membego. Lo da el servidor, y pedirlo dos veces devuelve el mismo. */
export function MiCodigo({ programa, codigo }: { programa: string; codigo: string | null }) {
  const { ocupado, hacer } = useAccion()
  const { copy } = useCopyToClipboard()
  const [nuevo, setNuevo] = useState<string | null>(null)
  const mio = nuevo ?? codigo
  if (mio) {
    return (
      <div className="des-entre-filas">
        <b className="mem-referencia" data-testid="mi-codigo-referido">
          {mio}
        </b>
        <button type="button" className="ini-lnk" onClick={() => copy(mio, { successMessage: 'Código copiado', errorMessage: 'No se pudo copiar el código.' })}>
          Copiar código
        </button>
      </div>
    )
  }
  const pedir = () =>
    hacer(async () => {
      const r = await miCodigoDeReferidoAction({}, formulario({ programId: programa }))
      if (r.id) setNuevo(r.id)
      return { success: Boolean(r.success), error: r.error }
    }, 'Este es tu código')
  return (
    <button type="button" className="ini-pill cue-izquierda" disabled={ocupado} onClick={pedir} data-testid="btn-pedir-codigo">
      Quiero mi código
    </button>
  )
}
