'use client'

import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Campo, Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { formulario, SIN_CONEXION, useAccion } from '@/components/cliente/membresias/usarAccion'
import { Button } from '@/components/ui/button'
import { montosDeUnToque } from '@/modules/cliente/ganado-nucleo'
import { precioDePlan } from '@/modules/membresia/pantalla-nueva'
import { enviarTransferencia, regalarMembresia, regalarPromocion } from '@/modules/regalos/actions'
import { comprarGiftCard } from '@/modules/regalos/giftcard-actions'
import { ParaQuien, type Recibe } from './ParaQuien'
import { RegaloCreado } from './RegalosNuevos'

export interface Regalable {
  readonly id: string
  readonly titulo: string
  readonly precio: number
}
export interface UsosPropios {
  readonly id: string
  readonly origen: 'COMPRA' | 'MEMBRESIA'
  readonly titulo: string
  readonly quedan: number
}

export interface DatosDeRegalar {
  readonly negocio: string
  /** Lo que el negocio acepta como tarjeta de regalo; `null` = no las tiene. */
  readonly montos: { readonly min: number; readonly max: number } | null
  readonly planes: readonly Regalable[]
  readonly promociones: readonly Regalable[]
  readonly usos: readonly UsosPropios[]
  readonly plazo: string
}

export type QueRegala = 'monto' | 'plan' | 'promo' | 'usos'
/** Lo elegido: un monto de un toque (`m500`), «Otro monto», o una de las listas del negocio. */
type Eleccion = `m${number}` | 'otro' | 'plan' | 'promo' | 'usos'
const MAX_USOS = 20

function primera(d: DatosDeRegalar, abre: QueRegala): Eleccion | null {
  const montos = d.montos ? montosDeUnToque(d.montos.min, d.montos.max) : []
  const de: Record<QueRegala, Eleccion | null> = {
    monto: d.montos ? (montos.length > 0 ? `m${montos[0]}` : 'otro') : null,
    plan: d.planes.length > 0 ? 'plan' : null,
    promo: d.promociones.length > 0 ? 'promo' : null,
    usos: d.usos.length > 0 ? 'usos' : null,
  }
  return de[abre] ?? de.monto ?? de.promo ?? de.plan ?? de.usos
}

/** «Regalar a alguien» de la demo: qué, a quién y un mensaje. Siempre es de un negocio: lo que se regala se usa allí. */
export function RegalarNuevo({ d, abre }: { d: DatosDeRegalar; abre: QueRegala }) {
  const { ocupado, hacer, router } = useAccion()
  const [que, setQue] = useState<Eleccion | null>(() => primera(d, abre))
  const [otro, setOtro] = useState('')
  const [cual, setCual] = useState<Partial<Record<Eleccion, string>>>({})
  const [cuantos, setCuantos] = useState(1)
  const [recibe, setRecibe] = useState<Recibe | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [creado, setCreado] = useState<{ codigo: string; total: string; tarjeta: boolean } | null>(null)

  if (creado) {
    return (
      <Pantalla clave="regalar" titulo="Regalar a alguien" volver="/cliente/regalos">
        <RegaloCreado negocio={d.negocio} {...creado} />
      </Pantalla>
    )
  }
  if (!que) {
    return (
      <Pantalla clave="regalar" titulo="Regalar a alguien" volver="/cliente/regalos">
        <Vacio texto={`${d.negocio} no tiene nada para regalar ahora mismo`} href="/cliente/regalos" accion="Ver mis regalos" />
      </Pantalla>
    )
  }

  const lista = que === 'plan' ? d.planes : que === 'promo' ? d.promociones : que === 'usos' ? d.usos : []
  const elegido = lista.find((x) => x.id === cual[que]) ?? lista[0] ?? null
  const usos = que === 'usos' ? ((elegido as UsosPropios | null) ?? null) : null
  const tope = Math.min(usos?.quedan ?? 1, MAX_USOS)
  const monto = que === 'otro' ? Number(otro) : que.startsWith('m') ? Number(que.slice(1)) : null
  const montoBueno = monto === null || (d.montos !== null && monto >= d.montos.min && monto <= d.montos.max)
  const total = monto ?? (elegido && 'precio' in elegido ? elegido.precio : null)
  // Un teléfono o correo sin cuenta solo puede recibir lo que se guarda aparte: una tarjeta o usos de un beneficio.
  const sinCuenta = monto !== null || usos?.origen === 'COMPRA'
  const listo = recibe !== null && montoBueno && (sinCuenta || 'destinatarioId' in recibe) && (monto !== null || elegido !== null)

  const enviar = () => {
    if (!recibe) return
    const comun = { ...recibe, mensaje: mensaje.trim() }
    if (usos) {
      return hacer(() => enviarTransferencia({}, formulario({ ...comun, origen: usos.origen, origenId: usos.id, usos: String(Math.min(cuantos, tope)) })), 'Regalo enviado', () => router.push('/cliente/regalos?ver=enviados'))
    }
    let codigo: string | undefined
    let compra: string | undefined
    hacer(
      async () => {
        if (monto !== null) {
          const r = await comprarGiftCard({}, formulario({ ...comun, monto: String(monto) }))
          codigo = r.codigo
          return r
        }
        if (que === 'plan') {
          const r = await regalarMembresia({}, formulario({ ...comun, planId: elegido?.id }))
          codigo = r.referencia
          return r
        }
        const r = await regalarPromocion({}, formulario({ ...comun, promocionId: elegido?.id }))
        compra = r.compraId
        return r
      },
      'Regalo creado. Falta tu pago.',
      () => {
        if (compra) router.push(`/cliente/mis-promociones/${compra}?pagar=1`)
        else if (codigo) setCreado({ codigo, total: precioDePlan(total ?? 0, 'DOP'), tarjeta: monto !== null })
        else toast.error(SIN_CONEXION)
      },
    )
  }

  const chip = (id: Eleccion, texto: string) => (
    <label key={id} className="des-chip">
      <input type="radio" name="que" className="sr-only" checked={que === id} onChange={() => setQue(id)} />
      {texto}
    </label>
  )
  const una = (de: readonly { readonly titulo: string }[], varias: string) => (de.length === 1 ? de[0].titulo : varias)

  return (
    <Pantalla clave="regalar" titulo="Regalar a alguien" volver="/cliente/regalos">
      <form
        className="gan-regalar"
        onSubmit={(e) => {
          e.preventDefault()
          if (listo) enviar()
        }}
      >
        <h2 className="des-sec" id="gan-que">
          Qué regalas
        </h2>
        <p className="ini-mut des-texto">Se usa en {d.negocio}.</p>
        <div className="des-opciones" role="radiogroup" aria-labelledby="gan-que">
          {d.montos ? montosDeUnToque(d.montos.min, d.montos.max).map((m) => chip(`m${m}`, precioDePlan(m, 'DOP'))) : null}
          {d.montos ? chip('otro', 'Otro monto') : null}
          {d.planes.length > 0 ? chip('plan', una(d.planes, 'Una membresía')) : null}
          {d.promociones.length > 0 ? chip('promo', una(d.promociones, 'Una promoción')) : null}
          {d.usos.length > 0 ? chip('usos', 'Mis usos') : null}
        </div>

        {que === 'otro' && d.montos ? (
          <Campo etiqueta="Monto">
            <input
              type="number"
              inputMode="decimal"
              min={d.montos.min}
              max={d.montos.max}
              step="0.01"
              required
              value={otro}
              onChange={(e) => setOtro(e.target.value)}
              placeholder={`Entre ${d.montos.min.toLocaleString('en-US')} y ${d.montos.max.toLocaleString('en-US')}`}
            />
          </Campo>
        ) : null}
        {lista.length > 1 && elegido ? (
          <Campo etiqueta={que === 'plan' ? 'Cuál membresía' : que === 'promo' ? 'Cuál promoción' : 'De cuál beneficio'}>
            <span className="pag-lista">
              <select aria-label={que === 'plan' ? 'Cuál membresía' : que === 'promo' ? 'Cuál promoción' : 'De cuál beneficio'} value={elegido.id} onChange={(e) => setCual({ ...cual, [que]: e.target.value })}>
                {lista.map((x) => (
                  <option key={x.id} value={x.id}>
                    {'precio' in x ? `${x.titulo}, ${precioDePlan(x.precio, 'DOP')}` : x.titulo}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden />
            </span>
          </Campo>
        ) : null}
        {usos ? (
          <Campo etiqueta={lista.length === 1 ? `Cuántos usos de ${usos.titulo}` : 'Cuántos usos'}>
            <span className="pag-lista">
              <select aria-label={lista.length === 1 ? `Cuántos usos de ${usos.titulo}` : 'Cuántos usos'} value={Math.min(cuantos, tope)} onChange={(e) => setCuantos(Number(e.target.value))}>
                {Array.from({ length: tope }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden />
            </span>
            <span className="ini-mut">Tienes {usos.quedan}</span>
          </Campo>
        ) : null}

        <h2 className="des-sec">Para quién</h2>
        <ParaQuien sinCuenta={sinCuenta} alCambiar={setRecibe} />
        {usos?.origen === 'MEMBRESIA' ? <p className="ini-mut des-texto">Quien lo recibe necesita una membresía activa en {d.negocio}.</p> : null}
        <Campo etiqueta="Mensaje">
          <input value={mensaje} maxLength={200} placeholder="Opcional" onChange={(e) => setMensaje(e.target.value)} />
        </Campo>

        {total !== null && total > 0 && montoBueno ? (
          <dl className="des-c des-caja mem-total">
            <div>
              <dt>Pagas</dt>
              <dd className="ini-pr">{precioDePlan(total, 'DOP')}</dd>
            </div>
          </dl>
        ) : null}
        <Button type="submit" className="des-cta" loading={ocupado} disabled={!listo || ocupado}>
          {usos ? 'Enviar regalo' : 'Continuar al pago'}
        </Button>
        <p className="ini-mut des-texto">{usos ? `Si no lo acepta en ${d.plazo}, vuelve a tu cuenta.` : 'Le llega cuando se confirme tu pago.'}</p>
      </form>
    </Pantalla>
  )
}
