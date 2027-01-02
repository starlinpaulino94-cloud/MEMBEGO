import { Badge } from '@/components/ui/badge'
import { Tabla } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { leerPaginacion } from '@/lib/paginacion'
import { direccion, texto, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes, type ContextoDeReporte } from '@/modules/admin/reportes/contexto'
import { DETALLES, type Columna, type FilaDeDetalle, type QueDetalle, type Valor } from '@/modules/admin/reportes/detalles'
import { cuantos, ordenPedido, ORDENES, PERIODOS, uno, vistaPedida } from '@/modules/admin/reportes/nucleo'
import { Cabecera, CampoOpciones, CampoTexto, Filtros, Paginas, POR_PAGINA, SinNada } from '../diario/piezas'
import { CamposDelPeriodo } from './CamposDelPeriodo'
import { AvisosDelReporte, ExportarReporte, Persona } from './piezas'

const DENSIDAD = [
  ['', 'Cómoda'],
  ['compacta', 'Compacta'],
] as const

function escribir(ctx: ContextoDeReporte, tipo: Columna['tipo'], v: Valor | Date): React.ReactNode {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return tipo === 'fecha' ? ctx.fechaLarga(v) : ctx.fechaHora(v)
  if (typeof v === 'object') return <Badge variant={v.tono}>{v.texto}</Badge>
  if (typeof v === 'number') return tipo === 'dinero' ? <b>{ctx.dinero(v)}</b> : cuantos(v)
  return v
}

/** Las filas que hay detrás de una cifra: la misma pantalla para los cuatro reportes que tienen detalle. */
export async function Detalle({ que, companyId, sp }: { que: QueDetalle; companyId: string; sp: Parametros }) {
  const { titulo, vistas, leer } = DETALLES[que]
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  const reporte = `/admin/reportes/${que}`
  const ruta = `${reporte}/detalle`
  // «tipo» es como se llamaba en los enlaces de siempre del detalle de membresías.
  const vista = vistaPedida<string>(vistas, uno(sp, 'vista') || uno(sp, 'tipo'))
  const filtro = { sucursal: uno(sp, 'sucursal') || undefined, empleado: puede.empleados ? uno(sp, 'empleado') || undefined : undefined, servicio: uno(sp, 'servicio') || undefined, plan: uno(sp, 'plan') || undefined }
  const buscar = texto(sp.q, 80) ?? ''
  const orden = ordenPedido(sp)
  const densidad = uno(sp, 'densidad') === 'compacta' ? 'compacta' : ''
  const viaja = { ...ctx.periodo, ...filtro, vista, q: buscar || undefined, orden: orden === 'nuevas' ? undefined : orden, densidad: densidad || undefined }
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={ruta} destino={`${ruta}/export`} filtro={{ vista, q: buscar || undefined, orden, ...filtro }} />

  const paginacion = leerPaginacion(sp, POR_PAGINA)
  const d = await leer(companyId, ctx.rango, { vista, buscar, orden, sucursalId: filtro.sucursal, empleadoId: filtro.empleado, servicio: filtro.servicio, plan: filtro.plan, verEmpleados: puede.empleados }, paginacion)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={titulo} volver={direccion(reporte, { ...ctx.periodo, ...filtro })}>
        {puede.exportar ? <Ir href={direccion(ruta, { ...viaja, ver: 'exportar' })}>Exportar Excel</Ir> : null}
      </Cabecera>
      <Filtros ruta={ruta} etiqueta="Buscar en el detalle" hay={Boolean(buscar || densidad || orden !== 'nuevas')} guardar={{ ...filtro }}>
        <CampoTexto nombre="q" etiqueta="Buscar por cliente" valor={buscar} />
        <CampoOpciones nombre="vista" etiqueta="Ver" valor={vista} opciones={vistas} />
        <CampoOpciones nombre="orden" etiqueta="Ordenar" valor={orden} opciones={ORDENES} />
        <CampoOpciones nombre="densidad" etiqueta="Densidad de la tabla" valor={densidad} opciones={DENSIDAD} />
        <CamposDelPeriodo periodos={PERIODOS} periodo={ctx.rango.preset} desde={ctx.rango.desdeDia} hasta={ctx.rango.hastaDia} />
      </Filtros>
      <AvisosDelReporte ctx={{ ...ctx, rango: { ...ctx.rango, serieRecortada: false } }} incompleto={false} filtro={[filtro.sucursal || filtro.empleado || filtro.servicio || filtro.plan ? 'el mismo filtro del reporte' : undefined]} />
      <Tarjeta>
        {d.monto !== undefined && d.total > 0 ? (
          <p className="emp-mut" role="status">
            {cuantos(d.total)} {d.total === 1 ? 'fila' : 'filas'}, {ctx.dinero(d.monto)} en total.
          </p>
        ) : null}
        {d.filas.length ? (
          <div data-densidad={densidad || undefined}>
            <Tabla
              caption={titulo}
              filas={d.filas}
              claveDe={(f) => f.id}
              columnas={d.columnas.map((c) => ({
                clave: c.clave,
                encabezado: c.encabezado,
                ...(c.tipo === 'dinero' || c.tipo === 'numero' ? { alineacion: 'derecha' as const } : {}),
                celda: (f: FilaDeDetalle) => (c.clave === 'cliente' ? <Persona persona={f.cliente} abre={puede.clientes} /> : escribir(ctx, c.tipo, f.valores[c.clave] ?? null)),
              }))}
            />
          </div>
        ) : (
          <SinNada>{buscar ? 'No hay nada con esa búsqueda.' : 'No hay nada en este periodo.'}</SinNada>
        )}
      </Tarjeta>
      <Paginas ruta={ruta} parametros={viaja} paginacion={paginacion} total={d.total} que="filas" />
    </div>
  )
}
