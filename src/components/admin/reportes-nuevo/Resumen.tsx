import { Tabla } from '@/components/ui/tabla'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { Columnas } from '@/components/admin/marketing/piezas'
import { getReporte, type Kpi } from '@/modules/reportes/queries'
import { calcularInsights } from '@/modules/reportes/insights'
import { resolverCifras } from '@/modules/reportes/preferencias'
import { misPreferenciasReportes } from '@/modules/reportes/preferenciasActions'
import { limiteDiaLocal, diaLocal, sumarDias } from '@/modules/reportes/rango'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, getSucursales, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { getCobradoPorDia, getDinero } from '@/modules/admin/reportes/dinero'
import { clientesActivos, masVendidos, vuelvenAComprar } from '@/modules/admin/reportes/extras'
import { cuantos, diaDeSemana, dineroEnColumnas, enPorcentaje, trabajoPorTipo, uno } from '@/modules/admin/reportes/nucleo'
import { FilaDeLista } from '../diario/piezas'
import { Cifras, NOMBRE_DE_CIFRA } from './Cifras'
import { AvisosDelReporte, Barras, Botones, CampoSucursal, CifrasConCambio, ExportarReporte, FiltroDelPeriodo, MarcoDeReporte, Persona } from './piezas'

const RUTA = '/admin/reportes'
const TONO = { bueno: 'Buena señal', malo: 'Atención', neutro: 'Dato' } as const
const DONDE = { finanzas: 'finanzas', clientes: 'clientes', operacion: 'operacion', membresias: 'membresias' } as const

export async function Resumen({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  const sucursales = await getSucursales(companyId)
  const sucursal = sucursales.find((s) => s.id === uno(sp, 'sucursal'))
  const viaja = { ...ctx.periodo, sucursal: sucursal?.id }
  const a = (ruta: string) => direccion(ruta, ctx.periodo)
  const { pref, disponible } = await misPreferenciasReportes()

  const ver = uno(sp, 'ver')
  if (ver === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} filtro={{ sucursal: sucursal?.id }} />
  if (ver === 'cifras' && disponible) return <Cifras pref={pref} verFinancieros={puede.dinero} volver={direccion(RUTA, viaja)} />

  const hoy = diaLocal(new Date(), ctx.timeZone)
  const semana = { desdeDia: sumarDias(hoy, -6), dias: 7, desde: limiteDiaLocal(sumarDias(hoy, -6), ctx.timeZone), hasta: limiteDiaLocal(sumarDias(hoy, 1), ctx.timeZone) }
  const sinFallar = <T,>(p: Promise<T>) => p.catch(() => null)
  const [r, dinero, siete, vendidos, activos, vuelven] = await Promise.all([
    getReporte(companyId, ctx.rango, ctx.timeZone, { verFinancieros: puede.dinero, sucursalId: sucursal?.id }),
    puede.dinero ? sinFallar(getDinero(companyId, ctx.rango, { sucursalId: sucursal?.id })) : null,
    puede.dinero ? sinFallar(getCobradoPorDia(companyId, semana, ctx.timeZone, { sucursalId: sucursal?.id })) : null,
    masVendidos(companyId, ctx.rango, sucursal?.id),
    clientesActivos(companyId, ctx.rango, puede.dinero, { sucursalId: sucursal?.id }),
    vuelvenAComprar(companyId, ctx.rango, sucursal?.id),
  ])

  const valores: Record<string, readonly [React.ReactNode, Kpi] | null> = {
    ingresosCaja: dinero ? [ctx.dinero(dinero.caja.valor), dinero.caja] : null,
    cobrosMembresias: dinero ? [ctx.dinero(dinero.membresias.valor), dinero.membresias] : null,
    ventas: [cuantos(r.operaciones.valor), r.operaciones],
    entregas: [cuantos(r.entregas.valor), r.entregas],
  }
  const elegidas = resolverCifras(pref, { verFinancieros: puede.dinero }).map((c) => c.clave)
  const mejor = siete?.reduce((m, d) => (d.monto > m.monto ? d : m), siete[0])
  const nombreDelDia = (dia: string) => (dia === hoy ? 'Hoy' : diaDeSemana(dia))
  const columnas = dineroEnColumnas(siete?.map((d) => d.monto) ?? [], ctx.dinero)
  const frases = calcularInsights({ ...r, ingresosCaja: dinero?.caja ?? null })

  return (
    <MarcoDeReporte
      ctx={ctx}
      titulo="Reportes"
      antes={disponible ? <Ir href={direccion(RUTA, { ...viaja, ver: 'cifras' })}>Personalizar</Ir> : null}
      exportar={puede.exportar ? direccion(RUTA, { ...viaja, ver: 'exportar' }) : null}
      despues={puede.dinero ? <Ir href="/admin/facturacion-membego">Ver dinero</Ir> : null}
    >
      <CifrasConCambio ctx={ctx} etiqueta="Resumen del periodo" datos={elegidas.map((clave) => (valores[clave] ? ([NOMBRE_DE_CIFRA[clave], ...valores[clave]] as const) : null))} />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp}>
        <CampoSucursal sucursales={sucursales} valor={sucursal?.id} />
      </FiltroDelPeriodo>
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto || (puede.dinero && !dinero)} filtro={[sucursal?.nombre]} />
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Los últimos días"
        datos={[
          siete ? ['Ventas en 7 días', ctx.dinero(siete.reduce((s, d) => s + d.monto, 0))] : null,
          mejor && mejor.monto > 0 ? ['Mejor día', nombreDelDia(mejor.dia)] : null,
          elegidas.includes('clientesNuevos') ? ['Clientes nuevos', cuantos(r.clientesNuevos.valor), r.clientesNuevos] : null,
          vuelven !== null ? ['Vuelven a comprar', enPorcentaje(vuelven)] : null,
        ]}
      />
      {siete ? (
        <Tarjeta id="ventas-por-dia" titulo="Ventas por día">
          <Columnas datos={siete.map((d) => ({ texto: nombreDelDia(d.dia), pie: nombreDelDia(d.dia), n: d.monto, arriba: d.monto > 0 ? columnas.escrito(d.monto) : '', detalle: ctx.dinero(d.monto) }))} />
          {columnas.nota ? <p className="emp-mut">{columnas.nota}</p> : null}
        </Tarjeta>
      ) : null}
      {vendidos?.length ? (
        <Tarjeta id="mas-vendidos" titulo="Lo que más se vende">
          <ul>
            {vendidos.map((p) => (
              <FilaDeLista key={p.id} delante={<FotoProducto src={p.foto} nombre="" sizes="49px" className="emp-mini" />} titulo={p.nombre} href={`/admin/catalogo/${p.id}`} dato={`${cuantos(p.n)} ${p.n === 1 ? 'venta' : 'ventas'}`} />
            ))}
          </ul>
        </Tarjeta>
      ) : null}
      <div className="emp-cols">
        {dinero ? (
          <Barras
            id="de-donde"
            titulo="De dónde viene el dinero"
            escrito={ctx.dinero}
            datos={[
              ['Ventas', dinero.directas.valor],
              ['Membresías', dinero.membresias.valor],
              ['Promociones', dinero.promociones.valor],
            ]}
          >
            <div className="emp-acciones print:hidden">
              <Ir href={a(`${RUTA}/finanzas`)}>Ver finanzas</Ir>
            </div>
          </Barras>
        ) : null}
        <Barras id="trabajo" titulo="En qué se va el trabajo" datos={trabajoPorTipo(r.porTipo)}>
          <div className="emp-acciones print:hidden">
            <Ir href={a(`${RUTA}/operacion`)}>Ver operación</Ir>
          </div>
        </Barras>
      </div>
      {activos?.length ? (
        <Tarjeta id="activos" titulo="Clientes más activos">
          <Tabla
            caption="Clientes más activos"
            filas={activos}
            claveDe={(c) => c.id}
            columnas={[
              { clave: 'cliente', encabezado: 'Cliente', celda: (c) => <Persona persona={c} abre={puede.clientes} /> },
              { clave: 'visitas', encabezado: 'Visitas', alineacion: 'derecha', celda: (c) => cuantos(c.visitas) },
              ...(puede.dinero ? [{ clave: 'compro', encabezado: 'Compró', alineacion: 'derecha' as const, celda: (c: (typeof activos)[number]) => <b>{ctx.dinero(c.compro ?? 0)}</b> }] : []),
            ]}
          />
        </Tarjeta>
      ) : null}
      <div className="emp-cols">
        <Barras id="por-plan" titulo="Membresías activas por plan" vacio="Nadie tiene una membresía activa." datos={r.activasPorPlan.map((p) => [p.plan, p.count] as const)} />
        {frases.length ? (
          <Tarjeta id="que-dicen" titulo="Qué dicen estos números">
            <ul>
              {frases.map((f) => (
                <FilaDeLista
                  key={f.texto}
                  titulo={TONO[f.tono]}
                  detalle={f.texto}
                  acciones={f.investigar ? <Ir href={a(`${RUTA}/${DONDE[f.investigar.destino]}`)}>{f.investigar.etiqueta}</Ir> : null}
                />
              ))}
            </ul>
          </Tarjeta>
        ) : null}
      </div>
      <Botones
        id="disponibles"
        titulo="Reportes disponibles"
        enlaces={[
          ...(puede.dinero ? [['Finanzas y cobros', a(`${RUTA}/finanzas`)] as const] : []),
          ['Operación y canjes', a(`${RUTA}/operacion`)],
          ['Citas y asistencia', a(`${RUTA}/citas`)],
          ['Clientes', a(`${RUTA}/clientes`)],
          ['Membresías', a(`${RUTA}/membresias`)],
          ['Promociones', a(`${RUTA}/promociones`)],
          ['Códigos y regalos', a(`${RUTA}/regalos`)],
          ['Crecimiento', a(`${RUTA}/crecimiento`)],
        ]}
      />
    </MarcoDeReporte>
  )
}
