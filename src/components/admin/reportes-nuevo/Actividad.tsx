import { redirect } from 'next/navigation'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { leerPaginacion } from '@/lib/paginacion'
import { dia, direccion, texto, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte } from '@/modules/admin/reportes/contexto'
import { enClaro, queHizo, uno } from '@/modules/admin/reportes/nucleo'
import { cambiosDe, contarAuditoria, ENTIDAD_LABEL, getAuditoria, opcionesDeAccion } from '@/modules/auditoria/queries'
import { Avatar, Cabecera, CampoDia, CampoOpciones, CampoTexto, FilaDeLista, Filtros, Paginas, POR_PAGINA, SinNada } from '../diario/piezas'
import { Datos } from './piezas'

const RUTA = '/admin/actividad'

export async function Actividad({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, {})
  const filtros = { q: texto(sp.q, 80), accion: uno(sp, 'accion') || undefined, sobre: uno(sp, 'sobre') || undefined, desde: dia(sp.desde), hasta: dia(sp.hasta) }
  const paginacion = leerPaginacion(sp, POR_PAGINA)
  const volver = direccion(RUTA, { ...filtros, pagina: paginacion.pagina > 1 ? String(paginacion.pagina) : undefined })
  const cual = uno(sp, 'ver')
  if (cual) {
    const [x] = await getAuditoria(companyId, { id: cual }, 1)
    if (!x) redirect(volver)
    const cambios = cambiosDe(x.payload, x.entidadTipo)
    return (
      <div className="emp-pantalla">
        <Cabecera titulo={x.accionLabel} texto={x.detalle ? enClaro(x.detalle) : undefined} volver={volver} />
        <Datos
          id="que-cambio"
          titulo="Qué cambió"
          datos={[
            ['Sobre', ENTIDAD_LABEL[x.entidadTipo] ?? x.entidadTipo],
            ...cambios.flatMap((c) => [[`${c.campo ? `${c.campo}: a` : 'A'}ntes`, c.antes] as const, [`${c.campo ? `${c.campo}: d` : 'D'}espués`, c.despues] as const]),
            ['Quién', x.usuario ?? x.usuarioEmail ?? 'El sistema'],
            ['Cuándo', ctx.fechaHora(x.fecha)],
            x.ip ? ['Desde', x.ip] : null,
          ]}
        />
      </div>
    )
  }

  const filtro = { q: filtros.q, accion: filtros.accion, entidadTipo: filtros.sobre, desde: filtros.desde, hasta: filtros.hasta, zona: ctx.timeZone }
  const datos = await Promise.all([getAuditoria(companyId, filtro, paginacion.tomar, paginacion.saltar), contarAuditoria(companyId, filtro)]).catch((e) => {
    console.error('[actividad]', e)
    return null
  })
  const hay = Object.values(filtros).some(Boolean)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Actividad" texto="Todo lo que pasa en tu negocio, con fecha y hora.">
        <Ir href={direccion(`${RUTA}/export`, { ...filtros, formato: 'xlsx' })}>Exportar Excel</Ir>
      </Cabecera>
      <Filtros ruta={RUTA} etiqueta="Buscar en la actividad" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre o correo de quien lo hizo" />
        <CampoOpciones nombre="accion" etiqueta="Acción" valor={filtros.accion} todas="Todas" opciones={opcionesDeAccion().map((o) => [o.valor, o.label] as const)} />
        <CampoOpciones nombre="sobre" etiqueta="Sobre" valor={filtros.sobre} todas="Todo" opciones={Object.entries(ENTIDAD_LABEL).sort((a, b) => a[1].localeCompare(b[1], 'es'))} />
        <CampoDia nombre="desde" etiqueta="Desde" valor={filtros.desde} />
        <CampoDia nombre="hasta" etiqueta="Hasta" valor={filtros.hasta} />
      </Filtros>
      <Tarjeta>
        {!datos ? (
          <SinNada>No se pudo cargar la actividad. Intenta de nuevo en un momento.</SinNada>
        ) : datos[0].length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no hay nada. Los cobros, canjes y cambios aparecen aquí con su hora.'}</SinNada>
        ) : (
          <ul>
            {datos[0].map((x) => (
              <FilaDeLista
                key={x.id}
                delante={<Avatar nombre={x.usuario ?? 'El sistema'} />}
                titulo={queHizo(x.usuario ?? 'El sistema', x.accion, x.accionLabel)}
                href={direccion(RUTA, { ...filtros, pagina: paginacion.pagina > 1 ? String(paginacion.pagina) : undefined, ver: x.id })}
                detalle={x.detalle ? enClaro(x.detalle) : (ENTIDAD_LABEL[x.entidadTipo] ?? x.entidadTipo)}
                dato={ctx.fechaHora(x.fecha)}
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA} parametros={filtros} paginacion={paginacion} total={datos[1]} que="acciones" /> : null}
    </div>
  )
}
