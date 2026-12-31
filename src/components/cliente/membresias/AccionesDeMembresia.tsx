'use client'

import { useId, useState } from 'react'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { dibujarQrParaCompartir, vigenciaLabel } from '@/components/qr/imagen-del-qr'
import { Button } from '@/components/ui/button'
import { NativeShareButton } from '@/components/wallet/NativeShareButton'
import { compartirQrToken } from '@/modules/cliente/qrActions'
import { cancelarMiMembresia } from '@/modules/membresia/actions'
import { ponerPlacaEnMembresia } from '@/modules/membresia/placa-actions'
import { etiquetaTarjeta } from '@/modules/pagos/avisosRenovacionCore'
import { RUTA_POLITICA_RENOVACION, TEXTO_VERSION_RENOVACION, partirTexto, renderizarTexto } from '@/modules/pagos/consentimientosCore'
import { activarRenovacionAction, desactivarRenovacionAction } from '@/modules/pagos/renovacionActions'
import type { TarjetaDePantalla } from '@/modules/pagos/renovacionFormato'
import { formulario, useAccion } from './usarAccion'

/** Comparte la misma imagen que el diseño de siempre y lo deja anotado en el historial. */
export function CompartirQr({ qr, negocio, dias, ilimitada, restantes }: { qr: { id: string; token: string }; negocio: string; dias: number | null; ilimitada: boolean; restantes: number }) {
  const vigencia = vigenciaLabel(dias)
  return (
    <NativeShareButton
      title={`QR de ${negocio}`}
      text={`Mi código de ${negocio} · ${vigencia.texto}. Preséntalo en el negocio para canjear.`}
      className="ini-pill des-claro mem-compartir"
      getFile={async () => {
        const imagen = await dibujarQrParaCompartir({ token: qr.token, companyName: negocio, vigencia, esIlimitado: ilimitada, lavadosRestantes: restantes })
        return imagen && new File([imagen], 'mi-qr-membresia.png', { type: 'image/png' })
      }}
      onShared={async () => {
        await compartirQrToken(qr.id)
      }}
    >
      Compartir
    </NativeShareButton>
  )
}

/** La placa que falta: sin ella no hay primera visita. */
export function PonerLaPlaca({ membershipId }: { membershipId: string }) {
  const { ocupado, hacer } = useAccion()
  const [placa, setPlaca] = useState('')
  return (
    <form
      className="des-c mem-caja"
      aria-label="Agregar la placa"
      onSubmit={(e) => {
        e.preventDefault()
        hacer(() => ponerPlacaEnMembresia({}, formulario({ membershipId, placa })), 'Placa guardada')
      }}
    >
      <label className="pag-campo">
        Placa de tu vehículo
        <input value={placa} required maxLength={14} placeholder="A123456" autoCapitalize="characters" autoComplete="off" onChange={(e) => setPlaca(e.target.value.toUpperCase())} />
      </label>
      <p className="ini-mut">Hace falta antes de tu primera visita.</p>
      <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado}>
        Guardar placa
      </Button>
    </form>
  )
}

export interface DatosDeRenovacion {
  readonly membershipId: string
  readonly negocio: string
  /** «RD$1,600», el precio vigente. */
  readonly monto: string
  readonly periodo: string | null
  /** «17 ene»: cuándo vence y, por tanto, cuándo se cobraría. */
  readonly vence: string | null
  readonly puedeActivar: boolean
  readonly activa: boolean
  /** Se encendió antes de que se registrara la autorización: se ofrece confirmarla. */
  readonly heredada: boolean
  readonly tarjeta: { readonly id: string; readonly marca: string | null; readonly ultimos4: string | null } | null
  readonly tarjetas: readonly TarjetaDePantalla[]
}

function porQueNoSePuede(r: DatosDeRenovacion): string | null {
  if (r.activa) return null
  if (!r.puedeActivar) return 'Este negocio no cobra la renovación con tarjeta por ahora. Puedes renovar tú cuando venza.'
  if (r.tarjetas.length === 0) return 'Para encenderla, paga una vez con tarjeta y marca que quieres guardarla.'
  return r.tarjetas.every((t) => t.vencida) ? 'Tus tarjetas guardadas están vencidas. Paga con una vigente y guárdala para encenderla.' : null
}

/**
 * La renovación automática. Apagarla se confirma; encenderla es autorizar un cobro, así que el interruptor abre la hoja con la
 * tarjeta, el texto que se registra y una casilla sin marcar. Si hoy no se puede encender, se dice por qué y no hay interruptor.
 */
export function Renovacion({ r }: { r: DatosDeRenovacion }) {
  const [hoja, setHoja] = useState<'condiciones' | 'encender' | 'apagar' | null>(null)
  const cerrar = () => setHoja(null)
  const impedimento = porQueNoSePuede(r)
  const vigentes = r.tarjetas.filter((t) => !t.vencida)
  const confirmable = r.activa && r.heredada && r.puedeActivar && vigentes.some((t) => t.id === r.tarjeta?.id)
  return (
    <section className="des-c mem-renueva" aria-label="Renovación automática">
      <div className="des-entre-filas">
        <span className="des-x">
          <b>Renovación automática</b>
          <span className="ini-mut">
            {r.activa
              ? `Se renueva${r.vence ? ` antes del ${r.vence}` : ''}${r.tarjeta ? ` con ${etiquetaTarjeta(r.tarjeta.marca, r.tarjeta.ultimos4)}` : ''}, por ${r.monto}`
              : (impedimento ?? 'Apagada. Te avisamos antes de que venza.')}
          </span>
        </span>
        {impedimento ? null : (
          <button type="button" role="switch" className="mem-interruptor" aria-checked={r.activa} aria-label="Renovación automática" onClick={() => setHoja(r.activa ? 'apagar' : 'encender')} />
        )}
      </div>
      {confirmable ? (
        <button type="button" className="ini-lnk" onClick={() => setHoja('encender')}>
          Confirmar la renovación
        </button>
      ) : null}
      <button type="button" className="ini-lnk" onClick={() => setHoja('condiciones')}>
        Ver condiciones
      </button>
      {hoja === 'condiciones' ? (
        <Hoja titulo="Renovación automática" cerrar={cerrar}>
          <div className="ped-formulario">
            <p>Te cobramos el precio de tu plan en los días antes de que venza y te avisamos antes. Puedes apagarla cuando quieras y sigues usando lo que ya pagaste.</p>
            <a href={RUTA_POLITICA_RENOVACION} target="_blank" rel="noopener noreferrer" className="ini-lnk">
              Leer las condiciones completas
            </a>
            <button type="button" className="des-cta" onClick={cerrar}>
              Entendido
            </button>
          </div>
        </Hoja>
      ) : null}
      {hoja === 'encender' ? <Encender r={r} tarjetas={r.activa ? vigentes.filter((t) => t.id === r.tarjeta?.id) : vigentes} cerrar={cerrar} /> : null}
      {hoja === 'apagar' ? <Apagar r={r} cerrar={cerrar} /> : null}
    </section>
  )
}

function Encender({ r, tarjetas, cerrar }: { r: DatosDeRenovacion; tarjetas: readonly TarjetaDePantalla[]; cerrar: () => void }) {
  const { ocupado, hacer } = useAccion()
  const [tarjeta, setTarjeta] = useState(tarjetas[0]?.id ?? '')
  const [acepto, setAcepto] = useState(false)
  const detalle = useId()
  // El mismo texto que el servidor registra como aceptado: pantalla y registro leen de la misma fuente.
  const texto = partirTexto(renderizarTexto(TEXTO_VERSION_RENOVACION, { empresa: r.negocio, monto: r.monto, periodo: r.periodo }))
  return (
    <Hoja titulo={r.activa ? 'Confirmar la renovación' : 'Encender la renovación'} cerrar={cerrar}>
      <form
        className="ped-formulario"
        onSubmit={(e) => {
          e.preventDefault()
          hacer(
            () => activarRenovacionAction({}, formulario({ membershipId: r.membershipId, textoVersion: TEXTO_VERSION_RENOVACION, tarjetaId: tarjeta, acepto: acepto ? 'on' : null })),
            'Renovación automática encendida',
            cerrar
          )
        }}
      >
        <fieldset className="mem-formas">
          <legend>Con qué tarjeta</legend>
          {tarjetas.map((t) => (
            <label key={t.id} className="des-op">
              <input type="radio" name="tarjetaId" className="sr-only" checked={t.id === tarjeta} onChange={() => setTarjeta(t.id)} />
              <b>{etiquetaTarjeta(t.marca, t.ultimos4)}</b>
              {t.predeterminada ? <span>Principal</span> : null}
            </label>
          ))}
        </fieldset>
        <label className="cue-permiso">
          <input type="checkbox" checked={acepto} aria-describedby={texto.detalle ? detalle : undefined} onChange={(e) => setAcepto(e.target.checked)} />
          <span>
            <b>{texto.titulo}</b>
            {texto.detalle ? (
              <span id={detalle} className="ini-mut">
                {texto.detalle}
              </span>
            ) : null}
          </span>
        </label>
        <a href={RUTA_POLITICA_RENOVACION} target="_blank" rel="noopener noreferrer" className="ini-lnk">
          Leer las condiciones completas
        </a>
        <Button type="submit" className="des-cta" loading={ocupado} disabled={!acepto || !tarjeta || ocupado}>
          {r.activa ? 'Confirmar' : 'Encender'}
        </Button>
      </form>
    </Hoja>
  )
}

function Apagar({ r, cerrar }: { r: DatosDeRenovacion; cerrar: () => void }) {
  const { ocupado, hacer } = useAccion()
  return (
    <Hoja titulo="¿Apagar la renovación?" cerrar={cerrar}>
      <div className="ped-formulario">
        <p>Tu membresía sigue activa{r.vence ? ` hasta el ${r.vence}` : ' hasta que venza'}. Después tendrás que renovarla tú. Tu tarjeta sigue guardada.</p>
        <Button className="des-cta" loading={ocupado} disabled={ocupado} onClick={() => hacer(() => desactivarRenovacionAction({}, formulario({ membershipId: r.membershipId })), 'Renovación automática apagada', cerrar)}>
          Sí, apagar
        </Button>
        <button type="button" className="des-cta des-claro" onClick={cerrar}>
          Dejarla encendida
        </button>
      </div>
    </Hoja>
  )
}

export function CancelarPlan({ membershipId, plan }: { membershipId: string; plan: string }) {
  const { ocupado, hacer } = useAccion()
  const [abierta, setAbierta] = useState(false)
  const cerrar = () => setAbierta(false)
  return (
    <>
      <button type="button" className="ini-lnk mem-rojo" onClick={() => setAbierta(true)}>
        Cancelar plan
      </button>
      {abierta ? (
        <Hoja titulo={`¿Cancelar ${plan}?`} cerrar={cerrar}>
          <div className="ped-formulario">
            <p>Puedes seguir usando lo que te queda hasta que venza. Después no se renueva.</p>
            <Button className="des-cta car-rojo" loading={ocupado} disabled={ocupado} onClick={() => hacer(() => cancelarMiMembresia({}, formulario({ membershipId })), 'Plan cancelado', cerrar)}>
              Sí, cancelar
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
