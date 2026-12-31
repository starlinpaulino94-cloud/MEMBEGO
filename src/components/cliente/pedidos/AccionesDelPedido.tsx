'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Star } from 'lucide-react'
import { toast } from 'sonner'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { Button } from '@/components/ui/button'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { createClient } from '@/lib/supabase/client'
import { cancelarMiPedido, confirmarMontoPedido, enviarComprobanteDePedido, renovarQrDeMiPedido } from '@/modules/orders/cliente-actions'
import { guardarResena } from '@/modules/resenas/actions'
import { pedirSubidaComprobante } from '@/modules/storage/comprobantes'

const SIN_CONEXION = 'No se pudo completar. Revisa tu conexión e intenta de nuevo.'

/** Ejecuta una acción del pedido y recarga: si algo cambió entretanto, la pantalla enseña lo nuevo. */
function useAccion() {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const hacer = (accion: () => Promise<{ ok: true } | { ok: false; error: string }>, exito: string, despues?: () => void) =>
    empezar(async () => {
      const r = await accion().catch(() => ({ ok: false as const, error: SIN_CONEXION }))
      if (r.ok) {
        toast.success(exito)
        despues?.()
      } else {
        toast.error(r.error)
      }
      router.refresh()
    })
  return { ocupado, hacer }
}

export function GenerarOtroQr({ pedidoId }: { pedidoId: string }) {
  const { ocupado, hacer } = useAccion()
  return (
    <button type="button" className="ini-lnk" disabled={ocupado} onClick={() => hacer(() => renovarQrDeMiPedido(pedidoId), 'QR nuevo listo')}>
      Generar otro QR
    </button>
  )
}

/** Confirmar no es pagar: deja constancia de que la persona está de acuerdo con el monto que tiene en pantalla. */
export function ConfirmarMonto({ pedidoId, total, texto, claro }: { pedidoId: string; total: string; texto: string; claro?: boolean }) {
  const { ocupado, hacer } = useAccion()
  return (
    <Button className={claro ? 'des-cta des-claro' : 'des-cta'} loading={ocupado} disabled={ocupado} onClick={() => hacer(() => confirmarMontoPedido({ pedidoId, montoVisto: total }), 'Monto confirmado')}>
      {texto}
    </Button>
  )
}

export function CopiarCuenta({ numero, banco }: { numero: string; banco: string | null }) {
  const { copy } = useCopyToClipboard()
  return (
    <button type="button" className="ini-lnk" onClick={() => copy(numero, { successMessage: 'Número copiado', errorMessage: 'No se pudo copiar el número.' })}>
      Copiar número de cuenta{banco ? <span className="sr-only"> de {banco}</span> : null}
    </button>
  )
}

const TIPOS = ['image/jpeg', 'image/png', 'application/pdf']
const MAX_MB = 5

/** Sube el archivo al almacén privado con un permiso de un solo uso y después se lo entrega a la tienda. */
async function subirYEnviar(pedidoId: string, archivo: File): Promise<{ ok: true } | { ok: false; error: string }> {
  const extension = archivo.type === 'application/pdf' ? 'pdf' : archivo.type === 'image/png' ? 'png' : 'jpg'
  const { subida, error } = await pedirSubidaComprobante('pedido-tienda', pedidoId, extension)
  if (!subida) return { ok: false, error: error ?? SIN_CONEXION }
  const r = await createClient().storage.from('comprobantes').uploadToSignedUrl(subida.path, subida.token, archivo, { contentType: archivo.type })
  if (r.error) return { ok: false, error: 'No se pudo subir el archivo. Intenta de nuevo.' }
  return enviarComprobanteDePedido({ pedidoId, ruta: subida.path })
}

export function SubirComprobante({ pedidoId }: { pedidoId: string }) {
  const { ocupado, hacer } = useAccion()
  const [archivo, setArchivo] = useState<File | null>(null)
  const campo = useRef<HTMLInputElement>(null)

  const elegir = (f: File | undefined) => {
    if (!f) return
    const error = !TIPOS.includes(f.type) ? 'Ese archivo no sirve. Usa JPG, PNG o PDF.' : f.size > MAX_MB * 1024 * 1024 ? `El archivo pesa más de ${MAX_MB} MB.` : null
    if (error) toast.error(error)
    setArchivo(error ? null : f)
    // Vaciar el campo deja elegir otra vez el mismo archivo.
    if (error && campo.current) campo.current.value = ''
  }

  return (
    <form
      className="ped-comprobante"
      aria-label="Enviar el comprobante"
      onSubmit={(e) => {
        e.preventDefault()
        if (archivo) hacer(() => subirYEnviar(pedidoId, archivo), 'Comprobante enviado')
      }}
    >
      <label className="des-op">
        <input ref={campo} type="file" className="sr-only" accept={TIPOS.join(',')} disabled={ocupado} onChange={(e) => elegir(e.target.files?.[0])} />
        <b>{archivo ? 'Archivo listo' : 'Subir comprobante'}</b>
        <span className="ini-mut">{archivo ? 'Toca para cambiarlo' : `JPG, PNG o PDF, hasta ${MAX_MB} MB`}</span>
      </label>
      <Button type="submit" className="des-cta des-claro" loading={ocupado} disabled={!archivo || ocupado}>
        Enviar comprobante
      </Button>
    </form>
  )
}

const RAZONES = ['Ya no lo necesito', 'Me equivoqué', 'Tarda mucho', 'Otra razón']

export function CancelarPedido({ pedidoId }: { pedidoId: string }) {
  const { ocupado, hacer } = useAccion()
  const [abierta, setAbierta] = useState(false)
  const [motivo, setMotivo] = useState(RAZONES[0])
  const cerrar = () => setAbierta(false)
  return (
    <>
      <button type="button" className="des-cta car-rojo" onClick={() => setAbierta(true)}>
        Cancelar pedido
      </button>
      {abierta ? (
        <Hoja titulo="¿Por qué lo cancelas?" cerrar={cerrar}>
          <div className="ped-formulario">
            <div className="des-opciones" role="group" aria-label="Motivo">
              {RAZONES.map((r) => (
                <button key={r} type="button" className="des-chip" aria-pressed={motivo === r} onClick={() => setMotivo(r)}>
                  {r}
                </button>
              ))}
            </div>
            <Button className="des-cta car-rojo" loading={ocupado} disabled={ocupado} onClick={() => hacer(() => cancelarMiPedido({ pedidoId, motivo }), 'Pedido cancelado', cerrar)}>
              Cancelar pedido
            </Button>
            <button type="button" className="des-cta des-claro" onClick={cerrar}>
              No, dejarlo
            </button>
          </div>
        </Hoja>
      ) : null}
    </>
  )
}

/** La opinión es de la TIENDA y hay una sola por persona: es la misma de «Escribir una opinión», y aquí se abre con lo que ya decía. */
export function Calificar({ companyId, negocio, anterior }: { companyId: string; negocio: string; anterior: { rating: number; comment: string | null } | null }) {
  const { ocupado, hacer } = useAccion()
  const [abierta, setAbierta] = useState(false)
  const [estrellas, setEstrellas] = useState(anterior?.rating ?? 0)
  const [texto, setTexto] = useState(anterior?.comment ?? '')
  const cerrar = () => setAbierta(false)

  const publicar = async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    const datos = new FormData()
    datos.set('companyId', companyId)
    datos.set('rating', String(estrellas))
    datos.set('comment', texto)
    const r = await guardarResena({}, datos)
    return r.success ? { ok: true } : { ok: false, error: r.error ?? SIN_CONEXION }
  }

  return (
    <>
      <button type="button" className="des-cta" onClick={() => setAbierta(true)}>
        Calificar
      </button>
      {abierta ? (
        <Hoja titulo="¿Qué te pareció?" cerrar={cerrar}>
          <form
            className="ped-opinion"
            onSubmit={(e) => {
              e.preventDefault()
              if (estrellas > 0) hacer(publicar, 'Opinión publicada', cerrar)
            }}
          >
            <p>{negocio}</p>
            <div className="ped-estrellas" role="group" aria-label="Calificación">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`} aria-pressed={estrellas === n} data-llena={n <= estrellas ? '' : undefined} onClick={() => setEstrellas(n)}>
                  <Star aria-hidden />
                </button>
              ))}
            </div>
            <label className="des-fl">
              Cuéntale a otros
              <textarea rows={3} maxLength={600} placeholder="Opcional" value={texto} onChange={(e) => setTexto(e.target.value)} />
            </label>
            <Button type="submit" className="des-cta" loading={ocupado} disabled={estrellas === 0 || ocupado}>
              Publicar opinión
            </Button>
          </form>
        </Hoja>
      ) : null}
    </>
  )
}
