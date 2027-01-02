import { Tabla } from '@/components/ui/tabla'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { conEmpresa } from '@/lib/tenant'
import { getReporteMembresias } from '@/modules/reportes/membresias'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { membresiasPorMes } from '@/modules/admin/reportes/extras'
import { cuantos, diaCorto, enPorcentaje, mesCorto, uno } from '@/modules/admin/reportes/nucleo'
import { CampoOpciones, SinNada } from '../diario/piezas'
import { AvisosDelReporte, Barras, Botones, CifrasConCambio, Datos, DiaADia, EnColumnas, ExportarReporte, FiltroDelPeriodo, Grupos, MarcoDeReporte, Ojo, QueMide } from './piezas'

const RUTA = '/admin/reportes/membresias'

export async function Membresias({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  const planes = await conEmpresa(companyId, (tx) => tx.plan.findMany({ where: { companyId }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } })).catch(() => [])
  const plan = planes.find((p) => p.id === uno(sp, 'plan'))
  const viaja = { ...ctx.periodo, plan: plan?.id }
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} filtro={{ plan: plan?.id }} />

  const [r, meses] = await Promise.all([getReporteMembresias(companyId, ctx.rango, ctx.timeZone, { planId: plan?.id }), membresiasPorMes(companyId, ctx.timeZone, plan?.id)])
  const detalle = (vista: string) => direccion(`${RUTA}/detalle`, { ...viaja, vista })
  return (
    <MarcoDeReporte ctx={ctx} titulo="Ciclo de vida de membresías" exportar={puede.exportar ? direccion(RUTA, { ...viaja, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Qué pasó con las membresías"
        datos={[
          ['Nuevas', cuantos(r.activadas.valor), r.activadas],
          ['Renovadas', cuantos(r.renovadas.valor), r.renovadas],
          ['Canceladas', cuantos(r.canceladas.valor), r.canceladas],
          ['Vencidas', cuantos(r.vencidas.valor), r.vencidas],
          ['Tasa de renovación', enPorcentaje(r.tasaRenovacion)],
          ['Renovaciones automáticas', cuantos(r.renovadasAutomaticas)],
          ['Creadas, pendientes de pago', cuantos(r.creadas.valor), r.creadas],
          ['Pagos rechazados', cuantos(r.rechazadas.valor), r.rechazadas],
          ['Ajustes manuales', cuantos(r.ajustadas.valor), r.ajustadas],
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp}>
        <CampoOpciones nombre="plan" etiqueta="Plan" valor={plan?.id} todas="Todos" opciones={planes.map((p) => [p.id, p.nombre] as const)} />
      </FiltroDelPeriodo>
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto} filtro={[plan?.nombre]} />
      {r.corte.rangoIncompleto ? (
        <Ojo titulo="Parte de este periodo es anterior al registro">
          {r.corte.desdeDia
            ? `El historial completo empieza el ${diaCorto(r.corte.desdeDia)} de ${r.corte.desdeDia.slice(0, 4)}. De antes solo se recuperaron renovaciones y cancelaciones: las altas y los cambios de plan pueden salir en cero sin serlo.`
            : 'Todavía no hay movimientos registrados. Lo que sale aquí es lo que se pudo recuperar: renovaciones y cancelaciones.'}
        </Ojo>
      ) : null}
      {meses ? <EnColumnas id="por-mes" titulo="Membresías activas por mes" datos={meses.map((m) => ({ texto: mesCorto(m.mes), n: m.n }))} /> : null}
      <Grupos>
        <Datos
          id="cambios"
          titulo="Cambios de plan"
          datos={[
            ['Subieron', cuantos(r.cambiosDePlan.subida)],
            ['Bajaron', cuantos(r.cambiosDePlan.bajada)],
            ['Mismo precio', cuantos(r.cambiosDePlan.lateral)],
            ['Sin precio guardado', cuantos(r.cambiosDePlan.desconocido)],
          ]}
        />
        <Barras id="motivos" titulo="Motivos de cancelación" vacio="Nadie dejó un motivo en este periodo." datos={r.motivos.map((m) => [m.motivo, m.total] as const)} />
      <DiaADia
        ctx={ctx}
        id="altas-bajas"
        titulo="Altas y bajas, día a día"
        serie={r.serie}
        valor={(p) => p.activadas + p.renovadas + p.bajas}
        detalle={(p) => `${cuantos(p.activadas)} nuevas, ${cuantos(p.renovadas)} renovadas, ${cuantos(p.bajas)} bajas`}
        nota="Cada columna suma nuevas, renovadas y bajas. En «Ver los datos» van por separado."
      />
      </Grupos>
      <Tarjeta id="planes" titulo="Qué planes se mueven">
        {r.porPlan.length ? (
          <Tabla
            caption="Qué planes se mueven"
            filas={r.porPlan}
            claveDe={(p) => p.plan}
            columnas={[
              { clave: 'plan', encabezado: 'Plan' },
              { clave: 'activadas', encabezado: 'Nuevas', alineacion: 'derecha', celda: (p) => cuantos(p.activadas) },
              { clave: 'renovadas', encabezado: 'Renovadas', alineacion: 'derecha', celda: (p) => cuantos(p.renovadas) },
              { clave: 'canceladas', encabezado: 'Canceladas', alineacion: 'derecha', celda: (p) => cuantos(p.canceladas) },
              { clave: 'vencidas', encabezado: 'Vencidas', alineacion: 'derecha', celda: (p) => cuantos(p.vencidas) },
            ]}
          />
        ) : (
          <SinNada>Ningún plan se movió en este periodo.</SinNada>
        )}
      </Tarjeta>
      <Grupos>
      <Botones
        id="detalle"
        titulo="Abre el detalle"
        enlaces={[
          ['Activaciones', detalle('ACTIVADA')],
          ['Renovaciones', detalle('RENOVADA')],
          ['Cancelaciones', detalle('CANCELADA')],
          ['Vencimientos', detalle('VENCIDA')],
          ['Cambios de plan', detalle('CAMBIO_PLAN')],
        ]}
      />
      <QueMide datos={[['Tasa de renovación', 'Renovaciones entre renovaciones y bajas']]} />
      </Grupos>
    </MarcoDeReporte>
  )
}
