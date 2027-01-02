import { getReporteCitas } from '@/modules/reportes/citas'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { cuantos, enPorcentaje, porDiaDeSemana, uno } from '@/modules/admin/reportes/nucleo'
import { CampoOpciones } from '../diario/piezas'
import { AvisosDelReporte, Barras, Botones, CampoSucursal, CifrasConCambio, EnColumnas, ExportarReporte, FiltroDelPeriodo, Grupos, MarcoDeReporte, Ojo, QueMide } from './piezas'

const RUTA = '/admin/reportes/citas'

export async function Citas({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  const r = await getReporteCitas(companyId, ctx.rango, ctx.timeZone, { verEmpleados: puede.empleados, filtro: { servicio: uno(sp, 'servicio') || undefined, sucursalId: uno(sp, 'sucursal') || undefined } })
  const filtro = { servicio: r.filtro?.servicio, sucursal: r.filtro?.sucursal?.id }
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} filtro={filtro} />

  const detalle = (vista: string) => direccion(`${RUTA}/detalle`, { ...ctx.periodo, ...filtro, vista })
  const filas = (x: { nombre: string; agendadas: number }[]) => x.map((f) => [f.nombre, f.agendadas] as const)
  const cita = (n: number, una: string, varias: string) => `${cuantos(n)} ${n === 1 ? una : varias}`
  return (
    <MarcoDeReporte ctx={ctx} titulo="Reporte de citas" exportar={puede.exportar ? direccion(RUTA, { ...ctx.periodo, ...filtro, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Cómo quedó la agenda"
        datos={[
          ['Agendadas', cuantos(r.agendadas.valor), r.agendadas],
          ['Completadas', cuantos(r.completadas.valor), r.completadas],
          ['Canceladas', cuantos(r.canceladas.valor), r.canceladas],
          ['No asistieron', cuantos(r.noAsistio.valor), r.noAsistio],
          ['Tasa de asistencia', enPorcentaje(r.tasaAsistencia)],
          ['Tasa de cancelación', enPorcentaje(r.tasaCancelacion)],
          ['Reservadas en el periodo', cuantos(r.reservadas.valor), r.reservadas],
          ['Todavía abiertas', cuantos(r.abiertas)],
          ['Sin registrar', cuantos(r.sinCerrar)],
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp}>
        <CampoSucursal sucursales={r.sucursalesDisponibles} valor={filtro.sucursal} />
        <CampoOpciones nombre="servicio" etiqueta="Servicio" valor={filtro.servicio} todas="Todos los servicios" opciones={r.serviciosDisponibles.map((s) => [s, s] as const)} />
      </FiltroDelPeriodo>
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto} filtro={[r.filtro?.sucursal?.nombre, filtro.servicio]} />
      {r.porConfirmar > 0 ? (
        <Ojo titulo={`${cita(r.porConfirmar, 'cita pendiente', 'citas pendientes')} de confirmar`} href={detalle('POR_CONFIRMAR')} ver="Ver cuáles son">
          Son para una hora que todavía no llega. Salen aquí aunque mires otro periodo.
        </Ojo>
      ) : null}
      {r.sinCerrar > 0 ? (
        <Ojo titulo={`${cita(r.sinCerrar, 'cita ya pasó', 'citas ya pasaron')} sin cerrar`} href={detalle('SIN_CERRAR')} ver="Ver cuáles son">
          Nadie marcó si la persona vino o no, así que no entran en la tasa de asistencia.
        </Ojo>
      ) : null}
      <EnColumnas id="por-dia" titulo="Citas por día" datos={porDiaDeSemana(r.serie.map((p) => ({ dia: p.dia, n: p.agendadas })))} />
      <div className="emp-cols">
        <Barras
          id="quien-cancela"
          titulo="Quién cancela"
          datos={[
            ['Canceló el cliente', r.quienCancela.cliente] as const,
            ['Canceló el negocio', r.quienCancela.negocio] as const,
            ['Sin registrar', r.quienCancela.sinRegistrar] as const,
          ].filter(([, n]) => n > 0)}
          vacio="Nadie canceló en este periodo."
        />
        <Barras id="motivos" titulo="Motivos de cancelación" vacio="Nadie dejó un motivo en este periodo." datos={r.motivosCancelacion.map((m) => [m.motivo, m.total] as const)} />
        <Barras id="por-sucursal" titulo="Por sucursal" datos={filas(r.porSucursal)} />
        <Barras id="que-se-pide" titulo="Qué se pide" datos={filas(r.porServicio)} />
        {r.porEmpleado ? <Barras id="quien-atendio" titulo="Quién atendió" datos={filas(r.porEmpleado)} /> : null}
      </div>
      {r.porEmpleado ? null : <p className="emp-mut">Tu cuenta no puede ver el reparto por persona. Lo demás está completo.</p>}
      <Grupos>
      <Botones
        id="detalle"
        titulo="Abre el detalle"
        enlaces={[
          ['Todas las citas', detalle('TODAS')],
          ['No asistió', detalle('NO_ASISTIO')],
          ['Ya pasaron sin cerrar', detalle('SIN_CERRAR')],
          ['Reservadas en el periodo', detalle('RESERVADAS')],
        ]}
      />
      <QueMide
        datos={[
          ['Asistencia', 'Completadas entre completadas y no asistió'],
          ['Cancelación', 'Canceladas entre agendadas'],
          ['El estado', 'Es el de hoy: una cita cancelada después sale cancelada en el día para el que era'],
        ]}
      />
      </Grupos>
    </MarcoDeReporte>
  )
}
