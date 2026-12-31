import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { estadoLabel } from '@/lib/soporte'
import type { PasoDeLaGuia } from '@/modules/cliente/cuenta-nucleo'
import type { misReportes } from '@/modules/cliente/cuenta-nueva'
import { Burbujas } from './Burbujas'
import { Pantalla } from './piezas'
import { ReportarNuevo } from './ReportarNuevo'

type Reporte = Awaited<ReturnType<typeof misReportes>>[number]

/** El sello dice el estado de verdad. «Esperando cliente» está escrito para quien atiende: a la persona se le dice qué le toca. */
export function SelloDeReporte({ estado }: { estado: string }) {
  const cerrado = estado === 'RESUELTO' || estado === 'CERRADO'
  return (
    <span className="ped-estado" data-tono={cerrado ? 'bien' : 'espera'}>
      {estado === 'ESPERANDO_CLIENTE' ? 'Te toca contestar' : estadoLabel(estado)}
    </span>
  )
}

export function AyudaNueva({ whatsapp, correo, pasos, preguntas, reportes, puedeReportar }: {
  whatsapp: { enlace: string; nota: string }
  correo: { enlace: string; direccion: string }
  pasos: readonly PasoDeLaGuia[]
  preguntas: readonly { id: string; pregunta: string; respuesta: string }[]
  reportes: readonly Reporte[]
  puedeReportar: boolean
}) {
  const faltan = pasos.filter((p) => !p.hecho).length
  return (
    <Pantalla clave="ayuda" titulo="Ayuda" volver="/cliente/menu/opciones">
      <div className="cue-dos">
        <a href={whatsapp.enlace} target="_blank" rel="noopener noreferrer" className="des-op cue-contacto">
          <b>WhatsApp</b>
          <span>{whatsapp.nota}</span>
        </a>
        <a href={correo.enlace} className="des-op cue-contacto">
          <b>Correo</b>
          <span>{correo.direccion}</span>
        </a>
      </div>
      {faltan > 0 ? (
        <Link href="/cliente/menu/primeros-pasos" className="des-c des-plan">
          <span className="des-x">
            <b>Primeros pasos</b>
            <span className="ini-mut">
              Te faltan {faltan} de {pasos.length}
            </span>
          </span>
          <ChevronRight className="des-flecha" aria-hidden />
        </Link>
      ) : null}
      {preguntas.length > 0 ? (
        <section className="cue-grupo" aria-label="Preguntas frecuentes">
          <h2 className="des-sec">Preguntas frecuentes</h2>
          <div className="des-c des-lista-enlaces">
            {preguntas.map((p) => (
              <details key={p.id} className="cue-pregunta">
                <summary>{p.pregunta}</summary>
                <p className="des-texto">{p.respuesta}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
      {reportes.length > 0 ? (
        <section className="cue-grupo" aria-label="Mis reportes">
          <h2 className="des-sec">Mis reportes</h2>
          <ul className="des-lista-c">
            {reportes.map((r) => (
              <li key={r.id}>
                <Link href={`/cliente/ayuda/${r.id}`} className="des-c cue-reporte">
                  <span className="des-entre-filas">
                    <b>{r.asunto}</b>
                    <SelloDeReporte estado={r.estado} />
                  </span>
                  <Burbujas mensajes={r.mensajes} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {puedeReportar ? <ReportarNuevo /> : null}
    </Pantalla>
  )
}
