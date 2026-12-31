'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { BotonConfirmado } from '@/components/ui/boton-confirmado'
import { Button } from '@/components/ui/button'
import {
  borrarDatosDeIdentidadAction,
  cambiarDivulgacionAction,
  iniciarVerificacionAction,
  reportarProblemaAction,
  type IdentidadActionState,
} from '@/modules/identidad/clienteActions'
import type { PanelDeIdentidad } from '@/modules/identidad/identidadPuerta'
import type { ConsentimientoDePanel, TonoDeVista } from '@/modules/identidad/vistaCore'
import { Campo, Pantalla } from './piezas'

const inicial: IdentidadActionState = {}
const COLOR: Record<TonoDeVista, string> = { exito: 'des-aviso des-bien', aviso: 'des-aviso des-amarillo', peligro: 'des-aviso cue-mal', info: 'des-aviso des-amarillo', neutro: 'des-aviso' }
/** Cada 6 segundos, unos cinco minutos como mucho. */
const SONDEOS_MAXIMOS = 50

/**
 * «Verificar identidad» de la demo. No decide nada: el estado, los textos y qué se puede hacer vienen armados del servidor
 * (`panel.vista`), que repite todas las reglas. Los permisos que pide la ley salen antes del botón y cada uno se marca aparte.
 */
export function IdentidadNueva({ panel, retorno }: { panel: PanelDeIdentidad; retorno: boolean }) {
  const router = useRouter()
  const { vista } = panel
  const [reportando, setReportando] = useState(false)

  useEffect(() => {
    if (!vista.sondear && !retorno) return
    let n = 0
    const id = setInterval(() => {
      if (++n > SONDEOS_MAXIMOS) clearInterval(id)
      else router.refresh()
    }, 6_000)
    return () => clearInterval(id)
  }, [vista.sondear, retorno, router])

  const empieza = vista.accion === 'verificar' || vista.accion === 'continuar' || vista.accion === 'reintentar'
  const divulgacion = panel.consentimientos.find((c) => c.tipo === 'IDENTIDAD_DIVULGACION_EMPRESAS')

  return (
    <Pantalla clave="identidad" titulo="Verificar identidad" volver="/cliente/ajustes">
      {vista.tono === 'neutro' ? (
        <div className="cue-presenta" aria-live="polite">
          <h2 className="ini-g">{vista.titulo}</h2>
          <p>{vista.descripcion}</p>
        </div>
      ) : (
        <div className={COLOR[vista.tono]} aria-live="polite">
          <h2>{vista.titulo}</h2>
          <p>{vista.descripcion}</p>
        </div>
      )}
      {vista.aviso ? <p className={COLOR[vista.aviso.tono]}>{vista.aviso.texto}</p> : null}
      {retorno && vista.estado !== 'verificada' ? <p className="ini-mut">Estamos comprobando el resultado. Esta pantalla se actualiza sola.</p> : null}

      {empieza ? <Empezar panel={panel} /> : null}
      {vista.accion === 'contactar' ? (
        <button type="button" className="des-cta" onClick={() => setReportando(true)}>
          {vista.textoAccion ?? 'Contar mi problema'}
        </button>
      ) : null}

      {vista.accion === 'verificar' ? (
        <section className="cue-grupo" aria-labelledby="identidad-como">
          <h2 id="identidad-como" className="des-sec">
            Cómo funciona
          </h2>
          <ol className="des-c cue-pasos">
            {panel.pasos.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="cue-grupo" aria-labelledby="identidad-privacidad">
        <h2 id="identidad-privacidad" className="des-sec">
          Tu privacidad
        </h2>
        <ul className="cue-puntos ini-mut">
          {panel.privacidad.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <a href={panel.urlCondiciones} target="_blank" rel="noopener noreferrer" className="ini-lnk">
          Leer la política completa
        </a>
        {vista.mostrarDivulgacion && divulgacion ? <Divulgacion c={divulgacion} /> : null}
      </section>

      {panel.incidenciasAbiertas.map((i) => (
        <p key={i.id} className="des-aviso des-amarillo">
          <b>{i.etiqueta}.</b> Lo estamos revisando desde el {i.desde}.
        </p>
      ))}
      {vista.puedeReportar || panel.incidenciasAbiertas.length > 0 ? (
        <button type="button" className="ini-lnk cue-izquierda" onClick={() => setReportando(true)}>
          Tengo un problema con la verificación
        </button>
      ) : null}
      {vista.puedeBorrar ? <Borrar /> : null}
      {reportando ? <Problema panel={panel} cerrar={() => setReportando(false)} /> : null}
    </Pantalla>
  )
}

function Empezar({ panel }: { panel: PanelDeIdentidad }) {
  const { vista } = panel
  const [estado, enviar, pendiente] = useActionState(iniciarVerificacionAction, inicial)
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({})
  // Con la dirección ya recibida la persona se va a la verificación: el botón sigue ocupado hasta que cambie de página.
  const yendose = Boolean(estado.url)
  const pedir = vista.requiereConsentimientos ? panel.consentimientos.filter((c) => !c.vigente) : []
  const faltan = pedir.some((c) => c.obligatorio && !marcadas[c.tipo])

  useEffect(() => {
    if (estado.error) toast.error(estado.error)
    if (estado.url) window.location.assign(estado.url)
  }, [estado])

  return (
    <form action={enviar} className="ped-comprobante">
      {pedir.map((c) => (
        <Permiso key={c.tipo} c={c} marcado={!!marcadas[c.tipo]} alCambiar={(v) => setMarcadas((m) => ({ ...m, [c.tipo]: v }))} />
      ))}
      <Button type="submit" className="des-cta" loading={pendiente || yendose} disabled={faltan || pendiente || yendose}>
        {yendose ? 'Abriendo la verificación…' : vista.textoAccion}
      </Button>
      <p className="ini-mut">Te llevaremos a {panel.proveedor}, nuestro proveedor de verificación, y volverás aquí al terminar.</p>
    </form>
  )
}

/** El texto exacto que se registra y la versión que la persona vio. */
function Permiso({ c, marcado, alCambiar }: { c: ConsentimientoDePanel; marcado: boolean; alCambiar: (v: boolean) => void }) {
  return (
    <label className="des-c cue-permiso">
      <input type="hidden" name={`version:${c.tipo}`} value={c.textoVersion} />
      <input name={`acepta:${c.tipo}`} type="checkbox" checked={marcado} onChange={(e) => alCambiar(e.target.checked)} />
      <span className="des-x">
        <b>
          {c.titulo}
          {c.obligatorio ? null : ' (opcional)'}
        </b>
        {c.detalle ? <span className="ini-mut">{c.detalle}</span> : null}
      </span>
    </label>
  )
}

function Divulgacion({ c }: { c: ConsentimientoDePanel }) {
  const router = useRouter()
  const [estado, enviar, ocupado] = useActionState(cambiarDivulgacionAction, inicial)
  useEffect(() => {
    if (estado.error) toast.error(estado.error)
    if (estado.success) router.refresh()
  }, [estado, router])
  return (
    <form action={enviar} className="des-c cue-vehiculo">
      <input type="hidden" name="accion" value={c.vigente ? 'retirar' : 'aceptar'} />
      <input type="hidden" name="version" value={c.textoVersion} />
      <p>
        {c.vigente
          ? 'Los negocios donde eres cliente ven que estás verificado y desde cuándo. No ven tu documento ni tu foto.'
          : 'Los negocios donde eres cliente no ven nada de tu verificación. Puedes dejar que vean solo que estás verificado y desde cuándo.'}
      </p>
      <button type="submit" className="ini-pill des-claro cue-izquierda" disabled={ocupado}>
        {c.vigente ? 'Dejar de mostrarlo' : 'Permitir que lo vean'}
      </button>
    </form>
  )
}

function Problema({ panel, cerrar }: { panel: PanelDeIdentidad; cerrar: () => void }) {
  const router = useRouter()
  const [estado, enviar, ocupado] = useActionState(reportarProblemaAction, inicial)
  const [texto, setTexto] = useState('')
  useEffect(() => {
    if (estado.error) toast.error(estado.error)
    if (!estado.success) return
    toast.success('Recibimos tu reporte. Lo revisaremos y te escribiremos.')
    cerrar()
    router.refresh()
    // Solo reacciona el estado de la acción.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado])
  return (
    <Hoja titulo="¿Qué pasa?" cerrar={cerrar}>
      <form action={enviar} className="ped-formulario">
        {panel.intentoId ? <input type="hidden" name="intentoId" value={panel.intentoId} /> : null}
        <label className="pag-campo">
          Tema
          <span className="pag-lista">
            <select name="tipo" required defaultValue={panel.tiposDeIncidencia[0]?.valor}>
              {panel.tiposDeIncidencia.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.etiqueta}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden />
          </span>
        </label>
        <Campo etiqueta="Cuéntanos más">
          <textarea name="mensaje" required rows={3} maxLength={panel.maxMensajeIncidencia} value={texto} onChange={(e) => setTexto(e.target.value)} aria-describedby="identidad-aviso" />
        </Campo>
        <p id="identidad-aviso" className="ini-mut">
          {panel.avisoDeIncidencia} ({texto.length}/{panel.maxMensajeIncidencia})
        </p>
        <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado || texto.trim().length === 0}>
          Enviar
        </Button>
        <p className="ini-mut">
          O escríbenos a <a href={`mailto:${panel.soporte.email}`}>{panel.soporte.email}</a> o por WhatsApp al {panel.soporte.whatsapp}.
        </p>
      </form>
    </Hoja>
  )
}

function Borrar() {
  const router = useRouter()
  return (
    <BotonConfirmado
      accion={borrarDatosDeIdentidadAction}
      estadoInicial={inicial}
      variant="link"
      className="cue-quitar cue-izquierda"
      alExito={() => {
        toast.success('Borramos tus datos de verificación.')
        router.refresh()
      }}
      confirmacion={{
        titulo: '¿Borrar tus datos de verificación?',
        descripcion: 'Perderás tu verificación y no se puede deshacer. Podrás verificarte de nuevo cuando quieras.',
        textoConfirmar: 'Sí, borrar',
        textoCancelar: 'Conservarlos',
        peligrosa: true,
      }}
    >
      Borrar mis datos de verificación
    </BotonConfirmado>
  )
}
