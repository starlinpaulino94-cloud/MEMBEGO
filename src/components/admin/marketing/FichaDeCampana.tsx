import { Badge } from '@/components/ui/badge'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { personas } from '@/modules/admin/clientela/nucleo'
import { aQuien } from '@/modules/admin/marketing/campanas'
import { canalesEnFrase, PASOS_DE_CAMPANA, SELLO_DE_CAMPANA, vecesPor, type PasoDeCampana } from '@/modules/admin/marketing/nucleo'
import { activarCampanaAction, estimarCampanaAction, finalizarCampanaAction, pausarCampanaAction, programarCampanaAction } from '@/modules/geo/segmentacion/actions'
import type { CampanaDirigidaService } from '@/modules/geo/segmentacion/campanas'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera, Cifras } from '../diario/piezas'
import { CamposDeFecha, fechaDelFormulario } from './FormularioDeCampana'
import { Confirmar } from './piezas'
import { envio, RUTA_CAMPANAS } from './rutas'

export type Campana = NonNullable<Awaited<ReturnType<typeof CampanaDirigidaService.obtener>>>

const PASO: Record<PasoDeCampana, { boton: string; pregunta: string; dice: string; si: string; exito: string }> = {
  programar: { boton: 'Programar', pregunta: '¿Para cuándo?', dice: 'Sale sola ese día, dentro de la media hora siguiente a la hora que elijas.', si: 'Programar', exito: 'Campaña programada.' },
  enviar: { boton: 'Activar y enviar', pregunta: '¿Enviarla ahora?', dice: 'Le llega a todas las personas del grupo que aceptaron recibir promociones. Un envío no se puede deshacer.', si: 'Sí, enviar', exito: 'Campaña enviada.' },
  pausar: { boton: 'Pausar', pregunta: '¿Pausar esta campaña?', dice: 'Deja de enviarse. Lo que ya llegó, llegó. La puedes volver a activar cuando quieras.', si: 'Sí, pausar', exito: 'Campaña en pausa.' },
  finalizar: { boton: 'Finalizar', pregunta: '¿Finalizar esta campaña?', dice: 'Queda guardada con sus resultados y ya no se puede volver a enviar.', si: 'Sí, finalizar', exito: 'Campaña finalizada.' },
}
const ACCION = { programar: programarCampanaAction, enviar: activarCampanaAction, pausar: pausarCampanaAction, finalizar: finalizarCampanaAction }
export const esPasoDeCampana = (v: unknown): v is PasoDeCampana => typeof v === 'string' && Object.hasOwn(PASO, v)

const ENTREGAS = [
  ['PENDIENTE', 'Pendientes'],
  ['ENVIADA', 'Enviadas'],
  ['FALLIDA', 'Fallidas'],
  ['EXCLUIDA', 'Excluidas'],
] as const

export function FichaDeCampana({ c, cuando }: { c: Campana; cuando: (d: Date) => string }) {
  const sello = SELLO_DE_CAMPANA[c.estado]
  const pasos = PASOS_DE_CAMPANA[c.estado]
  const principal = pasos.find((p) => p === 'enviar') ?? pasos[0]
  const foto = c.snapshots[0]
  const canales = canalesEnFrase(c.canales)
  const limite = [vecesPor(c.maxPorDia, 'día'), vecesPor(c.maxPorSemana, 'semana')].filter(Boolean).join(', ')
  const id = c.id
  const estimar: Accion = async () => {
    'use server'
    const f = new FormData()
    f.set('campanaId', id)
    return estimarCampanaAction({}, f)
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c.nombre} volver={RUTA_CAMPANAS}>
        <Badge variant={sello.tono}>{sello.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="camp-datos" titulo="Datos">
          <p>{[aQuien({ segment: c.segment, sucursal: c.sucursal, radioKm: c.radioKm }), canales].filter(Boolean).join(', ')}</p>
          {foto ? (
            <p>
              <b>{personas(foto.totalElegibles)}</b>
            </p>
          ) : null}
          <p className="emp-aviso">{c.mensaje}</p>
        </Tarjeta>
        {principal || c.estado === 'BORRADOR' ? (
          <Tarjeta id="camp-acciones" titulo="Acciones">
            <div className="emp-acciones">
              {principal ? (
                <Ir href={envio(id, principal)} variante="default">
                  {PASO[principal].boton}
                </Ir>
              ) : null}
              {c.estado === 'BORRADOR' ? <Ir href={`${envio(id)}/editar`}>Editar</Ir> : null}
            </div>
          </Tarjeta>
        ) : null}
      </div>
      <Cifras etiqueta="Entregas" datos={ENTREGAS.map(([estado, texto]) => [texto, (c.entregasPorEstado.find((e) => e.estado === estado)?.n ?? 0).toLocaleString('en-US')])} />
      <div className="emp-cols" data-dos>
        <Tarjeta id="camp-audiencia" titulo="Última audiencia estimada">
          {foto ? (
            <dl className="emp-lineas">
              <Dato etiqueta="Elegibles">{foto.totalElegibles.toLocaleString('en-US')}</Dato>
              <Dato etiqueta="Sin consentimiento">{foto.sinConsentimiento.toLocaleString('en-US')}</Dato>
              <Dato etiqueta="Calculada">{cuando(foto.calculadaAt)}</Dato>
            </dl>
          ) : (
            <p className="emp-mut">Todavía no se ha calculado.</p>
          )}
          {Array.isArray(foto?.advertencias) ? foto.advertencias.map((a) => <p key={String(a)} className="emp-aviso" data-tono="ojo">{String(a)}</p>) : null}
          {c.estado === 'FINALIZADA' ? null : <FormAccion accion={estimar} exito="Audiencia calculada." boton="Estimar audiencia" suave className="emp-anotar" />}
        </Tarjeta>
        <Tarjeta id="camp-detalles" titulo="Detalles">
          <dl className="emp-lineas">
            <Dato etiqueta="Canales">{canales.charAt(0).toUpperCase() + canales.slice(1)}</Dato>
            <Dato etiqueta="Frecuencia">{limite}</Dato>
            <Dato etiqueta="Prioridad">{c.prioridad}</Dato>
            {c.programadaEn ? <Dato etiqueta="Programada para">{cuando(c.programadaEn)}</Dato> : null}
          </dl>
          {pasos.length ? (
            <div className="emp-acciones">
              {pasos.map((p) => (
                <Ir key={p} href={envio(id, p)}>
                  {PASO[p].boton}
                </Ir>
              ))}
            </div>
          ) : null}
        </Tarjeta>
      </div>
    </div>
  )
}

export function CambiarCampana({ c, paso, fecha }: { c: Campana; paso: PasoDeCampana; fecha: { dia: string; hora: string } }) {
  const p = PASO[paso]
  const id = c.id
  const hacer: Accion = async (_, datos) => {
    'use server'
    if (!esPasoDeCampana(paso)) return { error: 'No se pudo.' }
    const f = new FormData()
    f.set('campanaId', id)
    if (paso === 'programar') {
      const cuando = fechaDelFormulario(datos)
      if ('error' in cuando) return cuando
      f.set('programadaEn', cuando.valor)
    }
    return ACCION[paso]({}, f)
  }
  const foto = c.snapshots[0]
  return (
    <Confirmar titulo={c.nombre} volver={envio(id)} pregunta={p.pregunta} dice={p.dice} boton={p.si} exito={p.exito} accion={hacer}>
      {paso === 'programar' ? <CamposDeFecha {...fecha} obligatoria /> : null}
      {paso === 'enviar' && foto ? <p className="emp-mut">La última vez que se contó eran {personas(foto.totalElegibles)}.</p> : null}
    </Confirmar>
  )
}
