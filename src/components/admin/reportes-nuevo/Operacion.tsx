import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { getReporteOperacion } from '@/modules/reportes/operacion'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, getEquipo, getSucursales, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { canjesPorBeneficio, tiempoPromedio, visitasEnPie, visitasRevertidas } from '@/modules/admin/reportes/extras'
import { cuantos, uno } from '@/modules/admin/reportes/nucleo'
import { fichaDeCliente } from '../clientela/rutas'
import { FilaDeLista, SinNada } from '../diario/piezas'
import { AvisosDelReporte, Barras, Botones, CampoEmpleado, CampoSucursal, CifrasConCambio, Datos, DiaADia, ExportarReporte, FiltroDelPeriodo, MarcoDeReporte, Ojo, QueMide } from './piezas'

const RUTA = '/admin/reportes/operacion'

export async function Operacion({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  const [sucursales, equipo] = [await getSucursales(companyId), puede.empleados ? await getEquipo(companyId) : []]
  const sucursal = sucursales.find((s) => s.id === uno(sp, 'sucursal'))
  const empleado = equipo.find((e) => e.id === uno(sp, 'empleado'))
  const filtro = { sucursal: sucursal?.id, empleado: empleado?.id }
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} filtro={filtro} />

  const ids = { sucursalId: sucursal?.id, empleadoId: empleado?.id }
  const [r, visitas, minutos, beneficios, revertidas] = await Promise.all([
    getReporteOperacion(companyId, ctx.rango, ctx.timeZone, { verEmpleados: puede.empleados, filtro: ids }),
    visitasEnPie(companyId, ctx.rango, ids.sucursalId, ids.empleadoId),
    tiempoPromedio(companyId, ctx.rango, ids.sucursalId, ids.empleadoId),
    canjesPorBeneficio(companyId, ctx.rango, ids.sucursalId, ids.empleadoId),
    visitasRevertidas(companyId, ctx.rango, puede.empleados, ids),
  ])
  const detalle = (vista: string) => direccion(`${RUTA}/detalle`, { ...ctx.periodo, ...filtro, vista })
  const filas = (x: { nombre: string; canjes: number }[]) => x.map((f) => [f.nombre, f.canjes] as const)
  return (
    <MarcoDeReporte ctx={ctx} titulo="Operación" exportar={puede.exportar ? direccion(RUTA, { ...ctx.periodo, ...filtro, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Cuánto se trabajó"
        datos={[
          visitas !== null ? ['Visitas', cuantos(visitas)] : null,
          ['Revertidas', cuantos(r.revertidas)],
          minutos !== null ? ['Tiempo promedio', `${cuantos(minutos)} min`] : null,
          ['Canjes', cuantos(r.canjes.valor), r.canjes],
          ['Descontaron un uso', cuantos(r.descontados.valor), r.descontados],
          ['Sin descontar', cuantos(r.sinDescontar)],
          ['Clientes atendidos', cuantos(r.clientesAtendidos)],
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp}>
        <CampoSucursal sucursales={sucursales} valor={sucursal?.id} />
        {puede.empleados ? <CampoEmpleado equipo={equipo} valor={empleado?.id} /> : null}
      </FiltroDelPeriodo>
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto} filtro={[sucursal?.nombre, empleado?.name]} />
      {r.cobertura.pendiente ? <Ojo titulo="Faltan visitas antiguas por sumar">Las visitas más viejas todavía se están ordenando por negocio. Las nuevas están completas; los periodos antiguos pueden salir por debajo de lo que fueron.</Ojo> : null}
      <div className="emp-cols">
        {r.porEmpleado ? <Barras id="por-persona" titulo="Por persona" datos={filas(r.porEmpleado)} /> : null}
        <Barras id="por-servicio" titulo="Por servicio" datos={filas(r.porServicio)} />
      </div>
      {r.porEmpleado ? null : <p className="emp-mut">Tu cuenta no puede ver el reparto por empleado. Lo demás está completo.</p>}
      <DiaADia ctx={ctx} id="canjes" titulo="Canjes, día a día" serie={r.serie} valor={(p) => p.canjes} detalle={(p) => `${cuantos(p.canjes)} canjes, ${cuantos(p.descontados)} descontaron un uso`} />
      <div className="emp-cols">
        <Barras id="donde" titulo="Dónde se canjea" datos={filas(r.porSucursal)} />
        {beneficios ? <Barras id="beneficio" titulo="Por beneficio" datos={beneficios} /> : null}
        {r.filtro ? null : (
          <Datos
            id="qr"
            titulo="Códigos QR"
            datos={[
              ['Generados', cuantos(r.qrGenerados)],
              ['Usados', cuantos(r.qrUsados)],
              ['Compartidos', cuantos(r.qrCompartidos)],
            ]}
          />
        )}
      </div>
      {revertidas ? (
        <Tarjeta id="revertidas" titulo="Visitas revertidas">
          {revertidas.length ? (
            <ul>
              {revertidas.map((v) => (
                <FilaDeLista
                  key={v.id}
                  titulo={v.cliente.nombre}
                  href={puede.clientes ? fichaDeCliente(v.cliente.id) : undefined}
                  detalle={[v.servicio, v.quien ? `la revirtió ${v.quien}` : null, ctx.fechaHora(v.cuando)].filter(Boolean).join(', ')}
                  sello={{ texto: 'Revertida', tono: 'warning' }}
                />
              ))}
            </ul>
          ) : (
            <SinNada>No se revirtió ninguna visita en este periodo.</SinNada>
          )}
        </Tarjeta>
      ) : null}
      <Botones
        id="detalle"
        titulo="Abre el detalle"
        enlaces={[
          ['Todos los canjes', detalle('TODOS')],
          ['Descontaron un uso', detalle('DESCONTADOS')],
          ['Sin descontar', detalle('SIN_DESCONTAR')],
          ['Revertidas', detalle('REVERTIDAS')],
        ]}
      />
      <QueMide
        datos={[
          ['Visitas', 'Las que siguen en pie: las revertidas no cuentan'],
          ['Canjes', 'Cada escaneo registrado, también los que se revirtieron después'],
          minutos !== null ? (['Tiempo promedio', 'De que se empieza un vehículo a que está listo, en la fila del día'] as const) : (['Por beneficio', 'El plan o la promoción con que se atendió'] as const),
        ]}
      />
    </MarcoDeReporte>
  )
}
