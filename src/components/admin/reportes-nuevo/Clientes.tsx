import { Tabla } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { requireSection } from '@/lib/auth/guards'
import { getReporteClientes } from '@/modules/reportes/clientes'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { getDinero } from '@/modules/admin/reportes/dinero'
import { clientesActivos, visitasPorPersona } from '@/modules/admin/reportes/extras'
import { cuantos, enPorcentaje, uno, vecesAlMes } from '@/modules/admin/reportes/nucleo'
import { AvisosDelReporte, Barras, CifrasConCambio, Datos, DiaADia, ExportarReporte, FiltroDelPeriodo, Grupos, MarcoDeReporte, Persona, QueMide } from './piezas'

const RUTA = '/admin/reportes/clientes'

export async function Clientes({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} />

  const nombres = puede.datos && puede.dinero
  const [riesgo, r, dinero, veces, top] = await Promise.all([
    requireSection('riesgo'),
    getReporteClientes(companyId, ctx.rango, ctx.timeZone, { verFinancieros: puede.dinero, verDatosPersonales: false }),
    puede.dinero ? getDinero(companyId, ctx.rango).catch(() => null) : null,
    visitasPorPersona(companyId, ctx.rango),
    nombres ? clientesActivos(companyId, ctx.rango, true, { orden: 'dejo' }) : null,
  ])
  const dejaron = top?.filter((c) => (c.compro ?? 0) > 0)
  return (
    <MarcoDeReporte ctx={ctx} titulo="Reporte de clientes" exportar={puede.exportar ? direccion(RUTA, { ...ctx.periodo, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Tus clientes"
        datos={[
          ['Clientes', cuantos(r.base)],
          ['Nuevos', cuantos(r.nuevos.valor), r.nuevos],
          ['Recurrentes', cuantos(Math.max(0, r.conActividad.valor - r.nuevosQueVolvieron))],
          dinero && dinero.operaciones.valor > 0 ? ['Compra promedio', ctx.dinero(dinero.total.valor / dinero.operaciones.valor)] : null,
          ['Con actividad', cuantos(r.conActividad.valor), r.conActividad],
          ['Con algún cobro', cuantos(r.quePagaron.valor), r.quePagaron],
          dinero ? ['Valor generado', ctx.dinero(dinero.total.valor), dinero.total] : null,
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp} />
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto || (puede.dinero && !dinero)} />
      {veces ? <Barras id="veces" titulo="Cuántas veces vienen al mes" vacio="Nadie vino en este periodo." datos={vecesAlMes(veces, ctx.rango.dias)} /> : null}
      <Grupos>
        <Datos
          id="volvieron"
          titulo="¿Los nuevos volvieron?"
          datos={[
            ['Altas del periodo', cuantos(r.nuevos.valor)],
            ['De esos, vinieron', cuantos(r.nuevosQueVolvieron)],
            ['Tasa de activación', enPorcentaje(r.tasaActivacion)],
          ]}
        />
        <Datos
          id="hoy"
          titulo="Foto de hoy"
          datos={[
            ['Clientes en total', cuantos(r.base)],
            ['Con membresía vigente', cuantos(r.conMembresiaVigente)],
            ['Nunca tuvieron membresía', cuantos(r.sinMembresiaNunca)],
            ['Aceptan promociones', cuantos(r.consentimiento.promos)],
          ]}
        />
      <DiaADia ctx={ctx} id="altas" titulo="Altas, día a día" serie={r.serie} valor={(p) => p.nuevos} />
      </Grupos>
      <div className="emp-cols">
        <Barras id="llegaron" titulo="Por dónde llegaron" datos={r.porCanal.map((f) => [f.nombre, f.clientes] as const)} />
        <Barras id="de-donde" titulo="De dónde son" datos={r.porCiudad.map((f) => [f.nombre, f.clientes] as const)} />
      </div>
      {dejaron?.length ? (
        <Tarjeta id="dejaron" titulo="Los que más dejaron">
          <Tabla
            caption="Los que más dejaron"
            filas={dejaron}
            claveDe={(c) => c.id}
            columnas={[
              { clave: 'cliente', encabezado: 'Cliente', celda: (c) => <Persona persona={c} abre={puede.clientes} /> },
              { clave: 'operaciones', encabezado: 'Operaciones', alineacion: 'derecha', celda: (c) => cuantos(c.operaciones) },
              { clave: 'dejo', encabezado: 'Dejó', alineacion: 'derecha', celda: (c) => <b>{ctx.dinero(c.compro ?? 0)}</b> },
            ]}
          />
        </Tarjeta>
      ) : nombres ? null : (
        <p className="emp-mut">Para ver quién dejó más hacen falta dos permisos: ver dinero y ver datos personales.</p>
      )}
      <Grupos>
      {riesgo ? (
        <Tarjeta id="como-estan" titulo="¿Cuáles están activos, en riesgo o dormidos?">
          <div className="emp-acciones print:hidden">
            <Ir href="/admin/riesgo" variante="default">
              Ver en Riesgo
            </Ir>
            <Ir href="/admin/retencion">Ver en Retención</Ir>
          </div>
        </Tarjeta>
      ) : null}
      <QueMide
        datos={[
          ['Recurrentes', 'Vinieron o compraron en el periodo y ya eran clientes de antes'],
          ['Cuántas veces vienen al mes', 'Las visitas de cada persona, llevadas a 30 días cuando miras un periodo más largo'],
          ...(dinero ? [['Compra promedio', 'Lo cobrado entre la cantidad de cobros'] as const] : []),
        ]}
      />
      </Grupos>
    </MarcoDeReporte>
  )
}
