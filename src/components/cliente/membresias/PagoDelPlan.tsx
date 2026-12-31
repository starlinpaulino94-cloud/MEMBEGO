'use client'

import { useActionState, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { PagoTokenCardnet } from '@/components/membresia/PagoTokenCardnet'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { CopiarCuenta } from '@/components/cliente/pedidos/AccionesDelPedido'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { avisarPagoPresencial, cancelarPago, enviarComprobante } from '@/modules/membresia/actions'
import { continuarPagoEnSuEmpresa } from '@/modules/membresia/compra-directa-actions'
import { enviarComprobanteCompra } from '@/modules/promociones/compraActions'
import { pedirSubidaComprobante } from '@/modules/storage/comprobantes'
import { SIN_CONEXION, formulario, useAccion } from './usarAccion'

export interface CuentaDelNegocio {
  readonly id: string
  readonly nombre: string
  readonly titular: string | null
  readonly numeroCuenta: string | null
  readonly tipoCuenta: string | null
  readonly instrucciones: string | null
}

/** Lo que se paga: una membresía o un beneficio. Las dos usan estas mismas pantallas; solo cambia a qué acción le llegan. */
export type Objetivo = { readonly membershipId: string } | { readonly compraId: string }
export const rutaDelPago = (o: Objetivo): string => ('compraId' in o ? `/cliente/mis-promociones/${o.compraId}` : `/membresia/${o.membershipId}`)

export interface DatosDePago {
  readonly objetivo: Objetivo
  readonly negocio: string
  readonly logo: string | null
  readonly total: string
  readonly transferencias: readonly CuentaDelNegocio[]
  readonly sucursales: readonly { readonly id: string; readonly nombre: string; readonly direccion: string | null }[]
  readonly presencial: { readonly id: string; readonly instrucciones: string | null } | null
  /** Ya avisó que paga en la sucursal, y con qué referencia. */
  readonly avisado: boolean
  readonly referencia: string | null
  readonly sucursalElegida: string | null
  readonly ofrece: { readonly tarjeta: boolean; readonly transferencia: boolean; readonly sucursal: boolean }
  readonly tokens: { readonly publicKey: string; readonly captureUrl: string; readonly scriptUrl: string; readonly ambiente?: 'pruebas' | 'produccion' } | null
}

type Forma = 'tarjeta' | 'transferencia' | 'sucursal'
const FORMAS: Record<Forma, readonly [string, string]> = {
  tarjeta: ['Tarjeta', 'Se activa al instante'],
  transferencia: ['Transferencia', 'Transfiere y sube el comprobante'],
  sucursal: ['En la sucursal', 'Paga en efectivo al llegar'],
}

/** «¿Cómo quieres pagar?» de la demo. La tarjeta es la misma pieza de siempre: aquí solo cambia lo que la rodea. */
export function FormasDePago({ d }: { d: DatosDePago }) {
  // Sin una cuenta de banco no hay a dónde transferir: esa forma no se ofrece.
  const formas = (['tarjeta', 'transferencia', 'sucursal'] as const).filter((f) => d.ofrece[f] && (f !== 'transferencia' || d.transferencias.length > 0))
  const [forma, setForma] = useState<Forma | undefined>(d.avisado && d.ofrece.sucursal ? 'sucursal' : formas[0])
  if (!forma) return <p className="des-aviso des-amarillo">Ahora mismo {d.negocio} no tiene una forma de pago disponible. Escríbele para completar tu {'compraId' in d.objetivo ? 'compra' : 'plan'}.</p>
  return (
    <>
      <fieldset className="mem-formas">
        <legend>¿Cómo quieres pagar?</legend>
        {formas.map((f) => (
          <label key={f} className="des-op">
            <input type="radio" name="forma" className="sr-only" checked={f === forma} onChange={() => setForma(f)} />
            <b>{FORMAS[f][0]}</b>
            <span>{FORMAS[f][1]}</span>
          </label>
        ))}
      </fieldset>
      {forma === 'tarjeta' && d.tokens ? (
        <div className="mem-tarjeta">
          <PagoTokenCardnet
            objetivo={d.objetivo}
            montoTexto={d.total}
            publicKey={d.tokens.publicKey}
            captureUrl={d.tokens.captureUrl}
            scriptUrl={d.tokens.scriptUrl}
            ambiente={d.tokens.ambiente}
            companyName={d.negocio}
            logoUrl={d.logo}
            onElegirOtroMetodo={() => {
              const otra = formas.find((f) => f !== 'tarjeta')
              if (otra) setForma(otra)
            }}
          />
        </div>
      ) : null}
      {forma === 'transferencia' ? <Transferencia d={d} /> : null}
      {forma === 'sucursal' ? <EnLaSucursal d={d} /> : null}
    </>
  )
}

const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }
const MAX_MB = 5

function Transferencia({ d }: { d: DatosDePago }) {
  const { ocupado, hacer, router } = useAccion()
  const [archivo, setArchivo] = useState<File | null>(null)
  const [cuenta, setCuenta] = useState(d.transferencias[0]?.id ?? '')
  const [nota, setNota] = useState('')
  const campo = useRef<HTMLInputElement>(null)

  const elegir = (f: File | undefined) => {
    if (!f) return
    const error = !TIPOS.includes(f.type) ? 'Ese archivo no sirve. Usa JPG, PNG o PDF.' : f.size > MAX_MB * 1024 * 1024 ? `El archivo pesa más de ${MAX_MB} MB.` : null
    if (error) toast.error(error)
    setArchivo(error ? null : f)
    // Vaciar el campo deja elegir otra vez el mismo archivo.
    if (error && campo.current) campo.current.value = ''
  }

  const enviar = async (f: File) => {
    const o = d.objetivo
    const { subida, error } = await ('compraId' in o ? pedirSubidaComprobante('compra', o.compraId, EXTENSION[f.type] ?? 'jpg') : pedirSubidaComprobante('membresia', o.membershipId, EXTENSION[f.type] ?? 'jpg'))
    if (!subida) return { error: error ?? SIN_CONEXION }
    const r = await createClient().storage.from('comprobantes').uploadToSignedUrl(subida.path, subida.token, f, { contentType: f.type })
    if (r.error) return { error: 'No se pudo subir el archivo. Intenta de nuevo.' }
    const datos = formulario({ ...o, comprobanteUrl: subida.path, metodoPagoId: cuenta, nota })
    return 'compraId' in o ? enviarComprobanteCompra({}, datos) : enviarComprobante({}, datos)
  }

  return (
    <form
      className="mem-pago"
      aria-label="Enviar el comprobante"
      onSubmit={(e) => {
        e.preventDefault()
        // Sin `?pagar=1`: enviado el comprobante, lo que toca ver es «Estamos revisando tu pago».
        if (archivo) hacer(() => enviar(archivo), 'Comprobante enviado', () => router.replace(rutaDelPago(d.objetivo)))
      }}
    >
      <section className="des-c mem-caja" aria-label="Cómo transferir">
        <h2>Cómo transferir</h2>
        <p>
          Transfiere <b>{d.total}</b>
          {d.referencia ? (
            <>
              {' '}
              y escribe <b>{d.referencia}</b> como concepto
            </>
          ) : null}
          .
        </p>
        {d.transferencias.map((c) => (
          <div key={c.id} className="mem-cuenta">
            <dl className="des-caja">
              <div>
                <dt>Banco</dt>
                <dd>{c.nombre}</dd>
              </div>
              {c.numeroCuenta ? (
                <div>
                  <dt>Cuenta</dt>
                  <dd>
                    {c.numeroCuenta}
                    {c.tipoCuenta ? `, ${c.tipoCuenta.toLowerCase()}` : ''}
                  </dd>
                </div>
              ) : null}
              {c.titular ? (
                <div>
                  <dt>A nombre de</dt>
                  <dd>{c.titular}</dd>
                </div>
              ) : null}
            </dl>
            {c.instrucciones ? <p className="ini-mut des-texto">{c.instrucciones}</p> : null}
            {c.numeroCuenta ? <CopiarCuenta numero={c.numeroCuenta} banco={d.transferencias.length > 1 ? c.nombre : null} /> : null}
          </div>
        ))}
      </section>
      <label className="des-op">
        <input ref={campo} type="file" className="sr-only" accept={TIPOS.join(',')} disabled={ocupado} onChange={(e) => elegir(e.target.files?.[0])} />
        <b>{archivo ? 'Archivo listo' : 'Subir comprobante'}</b>
        <span>{archivo ? 'Toca para cambiarlo' : `JPG, PNG o PDF, hasta ${MAX_MB} MB`}</span>
      </label>
      {d.transferencias.length > 1 ? (
        <label className="pag-campo">
          Cuenta a la que transferiste
          <span className="pag-lista">
            <select value={cuenta} onChange={(e) => setCuenta(e.target.value)}>
              {d.transferencias.map((c) => (
                <option key={c.id} value={c.id}>
                  {[c.nombre, c.numeroCuenta].filter(Boolean).join(', ')}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden />
          </span>
        </label>
      ) : null}
      <label className="pag-campo">
        Nota
        <input value={nota} maxLength={500} placeholder="Opcional" onChange={(e) => setNota(e.target.value)} />
      </label>
      <Button type="submit" className="des-cta" loading={ocupado} disabled={!archivo || ocupado}>
        Enviar comprobante
      </Button>
    </form>
  )
}

function EnLaSucursal({ d }: { d: DatosDePago }) {
  const { ocupado, hacer } = useAccion()
  const [sucursal, setSucursal] = useState(d.sucursalElegida ?? d.sucursales[0]?.id ?? '')
  const nombre = d.sucursales.find((s) => s.id === sucursal)?.nombre
  return (
    <div className="mem-pago">
      {d.sucursales.length > 1 ? (
        <label className="pag-campo">
          ¿En cuál sucursal pagarás?
          <span className="pag-lista">
            <select value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
              {d.sucursales.map((s) => (
                <option key={s.id} value={s.id}>
                  {[s.nombre, s.direccion].filter(Boolean).join(', ')}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden />
          </span>
        </label>
      ) : null}
      {d.presencial?.instrucciones ? <p className="ini-mut des-texto">{d.presencial.instrucciones}</p> : null}
      {d.avisado && d.referencia ? (
        <section className="ped-qr" aria-label="Tu referencia">
          <b className="mem-referencia">{d.referencia}</b>
          <span className="ini-mut">
            Muestra esta referencia al pagar en {d.negocio}
            {nombre ? `, ${nombre}` : ''}. Tu plan se activa cuando reciban el pago.
          </span>
        </section>
      ) : null}
      {d.avisado && sucursal === (d.sucursalElegida ?? sucursal) ? (
        <p className="des-aviso des-bien">Ya avisamos que vas a pagar.</p>
      ) : (
        <Button
          className="des-cta"
          loading={ocupado}
          disabled={ocupado}
          onClick={() => hacer(() => avisarPagoPresencial({}, formulario({ ...d.objetivo, metodoPagoId: d.presencial?.id, sucursalId: sucursal })), 'Aviso enviado. Te esperan en la sucursal.')}
        >
          Avisar que voy a pagar
        </Button>
      )}
    </div>
  )
}

/** «Cancelar este pago»: si era un cambio de plan, la membresía de hoy sigue; si era una compra, se vuelve a la lista. */
export function CancelarEstePago({ membershipId, esCambio }: { membershipId: string; esCambio: boolean }) {
  const { ocupado, hacer, router } = useAccion()
  const [abierta, setAbierta] = useState(false)
  const cerrar = () => setAbierta(false)
  return (
    <>
      <button type="button" className="ini-lnk mem-rojo" onClick={() => setAbierta(true)}>
        Cancelar este pago
      </button>
      {abierta ? (
        <Hoja titulo="¿Cancelar este pago?" cerrar={cerrar}>
          <div className="ped-formulario">
            <p>{esCambio ? 'Te quedas con tu plan de hoy. ' : ''}Podrás volver a pedirlo cuando quieras.</p>
            <Button
              className="des-cta car-rojo"
              loading={ocupado}
              disabled={ocupado}
              onClick={() => hacer(() => cancelarPago({}, formulario({ membershipId })), 'Pago cancelado', () => router.push(esCambio ? `/membresia/${membershipId}` : '/mis-membresias'))}
            >
              Sí, cancelar
            </Button>
            <button type="button" className="des-cta des-claro" onClick={cerrar}>
              No, seguir pagando
            </button>
          </div>
        </Hoja>
      ) : null}
    </>
  )
}

/** La compra es de un negocio que no es el activo: para pagarla hay que pasar a él, y la sesión se cambia con este botón. */
export function SeguirEnSuNegocio({ objetivo, negocio, pagar }: { objetivo: Objetivo; negocio: string; pagar: '1' | 'otro' }) {
  const [estado, accion, ocupado] = useActionState(continuarPagoEnSuEmpresa, {})
  return (
    <form action={accion} className="mem-pago">
      {'compraId' in objetivo ? <input type="hidden" name="compraId" value={objetivo.compraId} /> : <input type="hidden" name="membershipId" value={objetivo.membershipId} />}
      <input type="hidden" name="pagar" value={pagar} />
      <p className="des-aviso">
        {'compraId' in objetivo ? 'Este beneficio' : 'Este plan'} es de {negocio}. Pasa a ese negocio para elegir cómo pagarlo.
      </p>
      <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado}>
        Seguir con el pago
      </Button>
      {estado.error ? (
        <p role="alert" className="des-aviso des-amarillo">
          {estado.error}
        </p>
      ) : null}
    </form>
  )
}
