import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { getReporteFinanzas } from '@/modules/reportes/finanzas'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, getEquipo, getSucursales, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { ESTADO_INTENTO } from '@/modules/admin/reportes/detalles'
import { getCobradoPorDia, getCobros, getDinero } from '@/modules/admin/reportes/dinero'
import { cuantos, dineroEnColumnas, enPorcentaje, ingresosDel, porcentajes, uno } from '@/modules/admin/reportes/nucleo'
import { fichaDeCliente } from '../clientela/rutas'
import { Avatar, FilaDeLista, SinNada } from '../diario/piezas'
import { AvisosDelReporte, Barras, Botones, CampoEmpleado, CampoSucursal, CifrasConCambio, Datos, DiaADia, ExportarReporte, FiltroDelPeriodo, MarcoDeReporte, Ojo, QueMide } from './piezas'

const RUTA = '/admin/reportes/finanzas'

export async function Finanzas({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  const [sucursales, equipo] = [await getSucursales(companyId), puede.empleados ? await getEquipo(companyId) : []]
  const sucursal = sucursales.find((s) => s.id === uno(sp, 'sucursal'))
  const empleado = equipo.find((e) => e.id === uno(sp, 'empleado'))
  const filtro = { sucursal: sucursal?.id, empleado: empleado?.id }
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} filtro={filtro} />

  const deDinero = { sucursalId: sucursal?.id, empleadoId: empleado?.id }
  const [d, serie, r, ultimos] = await Promise.all([
    getDinero(companyId, ctx.rango, deDinero),
    getCobradoPorDia(companyId, ctx.rango, ctx.timeZone, { ...deDinero, soloCaja: true }),
    getReporteFinanzas(companyId, ctx.rango, ctx.timeZone, new Date(), { filtro: { sucursalId: sucursal?.id } }),
    getCobros(companyId, ctx.rango, { ...deDinero, verEmpleados: false }, { saltar: 0, tomar: 5 }),
  ])
  const detalle = (vista: string) => direccion(`${RUTA}/detalle`, { ...ctx.periodo, ...filtro, vista })
  const enColumnas = dineroEnColumnas(serie.map((p) => p.monto), ctx.dinero)
  const partes = porcentajes(d.porMetodo.map((m) => m.monto))
  // Un pago en línea no es de una sucursal ni de un empleado: con esos filtros no se enseñan, para no mezclar lo de todo el negocio.
  const completo = !sucursal && !empleado

  return (
    <MarcoDeReporte ctx={ctx} titulo="Finanzas" exportar={puede.exportar ? direccion(RUTA, { ...ctx.periodo, ...filtro, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Lo que entró"
        datos={[
          [ingresosDel(ctx.rango), ctx.dinero(d.total.valor), d.total],
          ['Membresías', ctx.dinero(d.membresias.valor), d.membresias],
          ['Ventas directas', ctx.dinero(d.directas.valor), d.directas],
          ['Promociones', ctx.dinero(d.promociones.valor), d.promociones],
          ['Ingreso de caja', ctx.dinero(d.caja.valor), d.caja],
          ['Operaciones', cuantos(d.operaciones.valor), d.operaciones],
          ['Descuentos aplicados', ctx.dinero(d.descuentos)],
          completo ? ['Tasa de aprobación', enPorcentaje(r.tasaAprobacion)] : null,
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp}>
        <CampoSucursal sucursales={sucursales} valor={sucursal?.id} />
        {puede.empleados ? <CampoEmpleado equipo={equipo} valor={empleado?.id} /> : null}
      </FiltroDelPeriodo>
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto} filtro={[sucursal?.nombre, empleado?.name]} />
      {r.cobradoSinEntregar.total > 0 ? (
        <Ojo titulo={`${cuantos(r.cobradoSinEntregar.total)} ${r.cobradoSinEntregar.total === 1 ? 'pago cobrado' : 'pagos cobrados'} sin entregar`} href={detalle('SIN_ENTREGAR')} ver="Ver cuáles son">
          {ctx.dinero(r.cobradoSinEntregar.monto)} que tus clientes pagaron en línea y todavía no recibieron. Es de ahora mismo, de todo el negocio, no del periodo que elegiste.
        </Ojo>
      ) : null}
      <div className="emp-cols">
        <Barras id="forma-de-pago" titulo="Por forma de pago" datos={d.porMetodo.map((m, i) => [m.nombre, partes[i]] as const)} escrito={(n) => `${n} %`} />
        <Barras id="por-sucursal" titulo="Por sucursal" datos={d.porSucursal.map((s) => [s.nombre, s.monto] as const)} escrito={ctx.dinero} />
      </div>
      <Tarjeta>
        {ultimos.filas.length ? (
          <ul aria-label="Últimos cobros">
            {ultimos.filas.map((c) => (
              <FilaDeLista
                key={c.id}
                delante={<Avatar nombre={c.cliente?.nombre ?? 'Mostrador'} />}
                titulo={c.cliente?.nombre ?? 'Cliente de mostrador'}
                href={c.cliente && puede.clientes ? fichaDeCliente(c.cliente.id) : undefined}
                detalle={[c.que, c.sucursal].filter(Boolean).join(', ') || ctx.fecha(c.fecha)}
                dato={ctx.dinero(c.monto)}
                sello={{ texto: 'Pagado', tono: 'success' }}
              />
            ))}
          </ul>
        ) : (
          <SinNada>Nadie ha pagado en este periodo.</SinNada>
        )}
      </Tarjeta>
      <DiaADia ctx={ctx} id="dia-a-dia" titulo="El ingreso de caja, día a día" serie={serie} valor={(p) => p.monto} escrito={enColumnas.escrito} nota={enColumnas.nota} detalle={(p) => `${ctx.dinero(p.monto)}, ${cuantos(p.operaciones)} ${p.operaciones === 1 ? 'operación' : 'operaciones'}`} />
      {completo ? (
        <div className="emp-cols">
          <Barras id="intentos" titulo="Intentos de pago en línea" vacio="Nadie intentó pagar en línea en este periodo." datos={r.intentos.map((i) => [ESTADO_INTENTO[i.estado] ?? i.estado, i.total] as const)} />
          {r.motivosRechazo.length ? (
            <Tarjeta id="rechazos" titulo="Por qué se rechazaron">
              <ul>
                {r.motivosRechazo.map((m) => (
                  <FilaDeLista key={m.motivo} titulo={m.motivo} detalle={`${cuantos(m.total)} ${m.total === 1 ? 'intento' : 'intentos'}`} />
                ))}
              </ul>
            </Tarjeta>
          ) : null}
        </div>
      ) : (
        <p className="emp-mut">Los pagos en línea y la estimación son de todo el negocio. Quita el filtro para verlos.</p>
      )}
      <div className="emp-cols">
        {empleado ? null : (
          <Datos
            id="deshechas"
            titulo="Operaciones deshechas"
            datos={[
              ['Anuladas y revertidas', cuantos(r.deshechas.total)],
              ['Monto implicado', ctx.dinero(r.deshechas.monto)],
            ]}
          />
        )}
        {completo ? (
          <Datos
            id="estimacion"
            titulo="Estimación a 30 días"
            datos={[
              ['Recurrente estimado', `${ctx.dinero(r.recurrenteEstimado.monto)}, no es dinero cobrado`],
              ['Membresías vigentes', cuantos(r.recurrenteEstimado.membresias)],
            ]}
          />
        ) : null}
      </div>
      <Botones
        id="detalle"
        titulo="Abre el detalle"
        enlaces={[
          ['Ingreso de caja', detalle('CAJA')],
          ['Cobros de membresías', detalle('MEMBRESIAS')],
          ['Anuladas y revertidas', detalle('DESHECHAS')],
          ['Intentos en línea', detalle('INTENTOS')],
        ]}
      />
      <QueMide
        datos={[
          [ingresosDel(ctx.rango), 'Todo lo cobrado, cada cobro una sola vez: membresías, ventas directas y promociones'],
          ['Ingreso de caja', 'La parte que quedó registrada como venta'],
          ['Cobros de membresías', 'Activaciones y renovaciones, también las que se cobraron sin registrar la venta'],
          ['Tasa de aprobación', 'Aprobados entre aprobados y rechazados'],
        ]}
      />
    </MarcoDeReporte>
  )
}
