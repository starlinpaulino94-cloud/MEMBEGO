import { Badge } from '@/components/ui/badge'
import { Tabla } from '@/components/ui/tabla'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { campanaEstadoUi, CAMPANA_ESTADO } from '@/lib/estados'
import type { getResumenDeInvitaciones, Invitacion, PremioDeInvitacion } from '@/modules/admin/marketing/invitaciones'
import { metaDeInvitacion, PASOS_DEL_ENLACE, tasa } from '@/modules/admin/marketing/nucleo'
import { cambiarEstadoCampana, eliminarCampana } from '@/modules/invitaciones/adminActions'
import { Copiar } from '../clientela/Copiar'
import type { Accion } from '../diario/FormAccion'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Avatar, Cabecera, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, SinNada } from '../diario/piezas'
import { Confirmar, Tramos } from './piezas'
import { invitacion, RUTA_INVITACIONES, RUTA_RENDIMIENTO } from './rutas'

type Resumen = Awaited<ReturnType<typeof getResumenDeInvitaciones>>
const n = (x: number) => x.toLocaleString('en-US')
const TONOS = { ACTIVA: 'success', BORRADOR: 'warning' } as const
const sello = (estado: string) => ({ texto: campanaEstadoUi(estado).label, tono: TONOS[estado as keyof typeof TONOS] ?? ('secondary' as const) })
/** Lo que se le puede hacer: una finalizada no vuelve. */
const paso = (estado: string) => (estado === 'FINALIZADA' ? null : estado === 'ACTIVA' ? (['pausar', 'Pausar'] as const) : (['activar', 'Activar'] as const))

export function InvitacionesNuevas({ datos, filtros, puedeVerRendimiento }: { datos: Resumen; filtros: { q?: string; estado?: string }; puedeVerRendimiento: boolean }) {
  const { hechos, participantes, metas, campanas } = datos
  const de = (tipo: string) => hechos[tipo] ?? 0
  const hay = Boolean(filtros.q || filtros.estado)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Invita y gana">
        {puedeVerRendimiento ? <Ir href={RUTA_RENDIMIENTO}>Rendimiento</Ir> : null}
        <Ir href={`${RUTA_INVITACIONES}/nueva`} variante="default">
          Crear campaña
        </Ir>
      </Cabecera>
      <Cifras
        etiqueta="Invita y gana en cifras"
        datos={[
          ['Compartidas', n(de('COMPARTIDA'))],
          ['Registros', n(de('REGISTRO_COMPLETADO'))],
          ['Conversión', tasa(de('MEMBRESIA_ADQUIRIDA'), de('REGISTRO_COMPLETADO'))],
          ['Participantes', n(participantes)],
          ['Metas alcanzadas', n(metas)],
          ['Tasa de meta', tasa(metas, participantes)],
          ['Membresías adquiridas', n(de('MEMBRESIA_ADQUIRIDA'))],
        ]}
      />
      <Filtros ruta={RUTA_INVITACIONES} etiqueta="Buscar campañas de invitación" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre" />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={Object.entries(CAMPANA_ESTADO).map(([v, e]) => [v, e.label] as const)} />
      </Filtros>
      <Tarjeta id="inv-embudo" titulo="Del enlace al canje">
        <Tramos datos={PASOS_DEL_ENLACE.map(([tipo, texto]) => [texto, de(tipo)])} />
      </Tarjeta>
      <Tarjeta>
        {campanas.length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no tienes campañas. Crea la primera para que tus clientes traigan amigos.'}</SinNada>
        ) : (
          <ul>
            {campanas.map((c) => {
              const p = paso(c.estado)
              const foto = c.imagenUrl ?? c.bannerUrl
              return (
                <FilaDeLista
                  key={c.id}
                  delante={foto ? <FotoProducto src={foto} nombre={c.nombre} sizes="49px" className="emp-mini" /> : <Avatar nombre={c.nombre} />}
                  titulo={c.nombre}
                  href={invitacion(c.id)}
                  detalle={metaDeInvitacion(c.metaRegistros, c.premio)}
                  dato={`${n(c.premios)} ${c.premios === 1 ? 'premio' : 'premios'}`}
                  sello={sello(c.estado)}
                  acciones={
                    p ? (
                      <Ir href={invitacion(c.id, p[0])} etiqueta={`${p[1]} ${c.nombre}`}>
                        {p[1]}
                      </Ir>
                    ) : null
                  }
                />
              )
            })}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}

export function FichaDeInvitacion({ d, enlace, fecha }: { d: Invitacion; enlace: string; fecha: (x: Date) => string }) {
  const { campana: c } = d
  const s = sello(c.estado)
  const p = paso(c.estado)
  const foto = c.imagenUrl ?? c.bannerUrl
  const premio = c.beneficioInvitante as PremioDeInvitacion | null
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c.nombre} volver={RUTA_INVITACIONES}>
        <Badge variant={s.tono}>{s.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        {foto ? <FotoProducto src={foto} nombre={c.nombre} sizes="(max-width: 640px) 90vw, 360px" className="emp-foto" /> : null}
        <Tarjeta id="inv-datos" titulo="Datos">
          <p>{metaDeInvitacion(c.metaRegistros, premio?.descripcion)}</p>
          <p>
            <b>
              {n(d.premios)} {d.premios === 1 ? 'premio' : 'premios'}
            </b>
          </p>
          <dl className="emp-lineas">
            <Dato etiqueta="Empieza">{fecha(c.fechaInicio)}</Dato>
            <Dato etiqueta="Termina">{fecha(c.fechaFin)}</Dato>
          </dl>
        </Tarjeta>
        <Tarjeta id="inv-acciones" titulo="Acciones">
          <div className="emp-acciones">
            {p ? (
              <Ir href={invitacion(c.id, p[0])} variante="default">
                {p[1]}
              </Ir>
            ) : null}
            <Ir href={`${invitacion(c.id)}/editar`}>Editar</Ir>
            <Copiar texto={enlace}>Copiar enlace</Copiar>
          </div>
        </Tarjeta>
      </div>
      <Tarjeta id="inv-embudo" titulo="Del enlace al canje">
        <Tramos datos={PASOS_DEL_ENLACE.map(([tipo, texto]) => [texto, d.hechos[tipo] ?? 0])} />
      </Tarjeta>
      {d.comparten.length ? (
        <Tarjeta id="inv-comparten" titulo="Quién más comparte">
          <Tabla
            caption="Quién más comparte"
            claveDe={(t) => t.id}
            filas={d.comparten}
            columnas={[
              { clave: 'cliente', encabezado: 'Cliente', valor: (t) => t.nombre },
              { clave: 'compartidos', encabezado: 'Compartidos', tipo: 'numero', valor: (t) => t.compartidas },
              { clave: 'registros', encabezado: 'Registros', tipo: 'numero', valor: (t) => t.registros },
              { clave: 'compraron', encabezado: 'Compraron', tipo: 'numero', valor: (t) => t.compraron },
            ]}
          />
        </Tarjeta>
      ) : null}
      <Tarjeta>
        <div className="emp-acciones">
          {p ? (
            <Ir href={invitacion(c.id, p[0])} variante="default">
              {p[1]}
            </Ir>
          ) : null}
          <Peligro href={invitacion(c.id, 'eliminar')}>Eliminar campaña</Peligro>
        </div>
      </Tarjeta>
    </div>
  )
}

/** El paso que se puede pedir por la dirección, según cómo está la campaña. */
export const pasoDeInvitacion = (ver: unknown, estado: string) => (ver === 'eliminar' || (ver && ver === paso(estado)?.[0]) ? (ver as 'eliminar' | 'pausar' | 'activar') : null)

export function CambiarInvitacion({ id, nombre, ver }: { id: string; nombre: string; ver: 'eliminar' | 'pausar' | 'activar' }) {
  const hacer: Accion = async () => {
    'use server'
    return ver === 'eliminar' ? eliminarCampana(id) : cambiarEstadoCampana(id, ver === 'activar' ? 'ACTIVA' : 'PAUSADA')
  }
  const t = {
    eliminar: ['¿Eliminar esta campaña?', 'Se borra con sus resultados y los enlaces que ya compartieron dejan de funcionar. No se puede deshacer.', 'Sí, eliminar campaña', 'Campaña eliminada.'],
    pausar: ['¿Pausar esta campaña?', 'Mientras está en pausa, nadie gana por invitar. La puedes volver a activar cuando quieras.', 'Sí, pausar', 'Campaña en pausa.'],
    activar: ['¿Activar esta campaña?', 'Tus clientes la ven en «Invita y gana» y pueden compartir su enlace.', 'Sí, activar', 'Campaña activada.'],
  }[ver]
  return <Confirmar titulo={nombre} volver={invitacion(id)} despues={ver === 'eliminar' ? RUTA_INVITACIONES : undefined} pregunta={t[0]!} dice={t[1]} boton={t[2]!} exito={t[3]!} peligro={ver === 'eliminar'} accion={hacer} />
}
