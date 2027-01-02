import { Badge } from '@/components/ui/badge'
import { BotonImprimir } from '@/components/ui/boton-imprimir'
import { Tabla } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { puedeFuncion, requireSection } from '@/lib/auth/guards'
import { leerPaginacion } from '@/lib/paginacion'
import type { Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { vuelvenEn30Dias } from '@/modules/admin/reportes/extras'
import { cuantos, enPorcentaje, mesCorto, parte, uno } from '@/modules/admin/reportes/nucleo'
import { getPanelMensual } from '@/modules/riesgo/panel-mensual'
import { getRetencion } from '@/modules/riesgo/retencion'
import { getUmbralesRetencion } from '@/modules/riesgo/umbrales'
import { Escribirle } from '../clientela/piezas'
import { fichaDeCliente } from '../clientela/rutas'
import { Cabecera, Cifras, Paginas, POR_PAGINA, SinNada } from '../diario/piezas'
import { Barras, Persona } from './piezas'
import { Umbrales } from './Umbrales'

const RUTA = '/admin/retencion'

export async function Retencion({ companyId, sp }: { companyId: string; sp: Parametros }) {
  if (uno(sp, 'ver') === 'umbrales') return <Umbrales umbrales={await getUmbralesRetencion(companyId)} volver={RUTA} />

  const ctx = await contextoDeReporte(companyId, {})
  const [puede, confirmar, riesgo] = [await permisosDeReportes(), await puedeFuncion('pagos', 'confirmar_pago'), await requireSection('riesgo')]
  const [r, panel, vuelven] = await Promise.all([getRetencion(companyId), getPanelMensual(companyId, ctx.timeZone), vuelvenEn30Dias(companyId)])
  const grupo = (...claves: string[]) => r.inactividad.filter((t) => claves.includes(t.clave)).reduce((s, t) => s + t.clientes, 0)
  const vendidos = r.porPlan.reduce((s, p) => s + p.usosIncluidos, 0)
  const sinConsumir = r.porPlan.reduce((s, p) => s + p.usosRestantes, 0)
  const nunca = grupo('nunca')
  const paginacion = leerPaginacion(sp, POR_PAGINA)
  const contactar = panel.sinRenovar.slice(paginacion.saltar, paginacion.saltar + paginacion.tomar)
  // De antes del registro de movimientos no se sabe cuántos renovaron: esos meses no salen, en vez de salir en cero.
  const meses = panel.meses.filter((m) => panel.renovacionesDesde && m.mes >= panel.renovacionesDesde).reverse().map((m) => ({ ...m, sinRenovar: panel.sinRenovarPorMes.get(m.mes) ?? 0 }))
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Retención">
        <Ir href={`${RUTA}/export?formato=xlsx`}>Exportar Excel</Ir>
        <Ir href={`${RUTA}?ver=umbrales`}>Umbrales</Ir>
        <BotonImprimir label="Imprimir" icono={false} />
      </Cabecera>
      <Cifras
        etiqueta="Cómo va la retención"
        datos={[
          ['Renuevan', enPorcentaje(r.vencidas > 0 ? parte(r.renovadas, r.vencidas) : null)],
          ...(vuelven !== null ? [['Vuelven en 30 días', enPorcentaje(vuelven)] as const] : []),
          ['Servicio pagado sin prestar', ctx.dinero(r.valorPendiente)],
          ['Vencen en 7 días', cuantos(panel.porVencer7)],
          ['Se vencieron este mes', cuantos(panel.vencidasEsteMes)],
          ['Usos vendidos', cuantos(vendidos)],
          ['Consumidos', cuantos(Math.max(0, vendidos - sinConsumir))],
          ['Sin consumir', cuantos(sinConsumir)],
        ]}
      />
      <Barras
        id="cuanto-hace"
        titulo="Hace cuánto no vienen"
        vacio="Nadie tiene una membresía vigente."
        datos={[
          ['Menos de 15 días', grupo('0-7', '8-15')],
          ['15 a 30 días', grupo('16-30')],
          ['30 a 60 días', grupo('31-60')],
          ['Más de 60 días', grupo('60+')],
          ...(nunca > 0 ? [['Nunca han venido', nunca] as const] : []),
        ]}
      >
        {riesgo ? (
          <nav className="emp-acciones print:hidden" aria-label="Quiénes son">
            <Ir href="/admin/riesgo?sinVisitas=15&vence=0">Más de 15 días</Ir>
            <Ir href="/admin/riesgo?sinVisitas=30&vence=0">Más de 30</Ir>
            <Ir href="/admin/riesgo?sinVisitas=60&vence=0">Más de 60</Ir>
            <Ir href="/admin/riesgo?sinVisitas=0&vence=7">Vencen en 7 días</Ir>
          </nav>
        ) : null}
      </Barras>
      <Tarjeta id="contactar" titulo="A quién contactar">
        {contactar.length ? (
          <Tabla
            caption="A quién contactar"
            filas={contactar}
            claveDe={(f) => f.clienteId}
            columnas={[
              { clave: 'cliente', encabezado: 'Cliente', celda: (f) => <Persona persona={{ id: f.clienteId, nombre: f.nombre }} abre={puede.clientes} /> },
              { clave: 'situacion', encabezado: 'Situación', celda: (f) => (f.pagoPorRevisar ? <Badge variant="warning">Envió un pago, revísalo antes</Badge> : 'Sin renovar') },
              { clave: 'plan', encabezado: 'Plan' },
              { clave: 'vencio', encabezado: 'Venció', celda: (f) => ctx.fecha(f.vencio) },
              { clave: 'telefono', encabezado: 'Teléfono', celda: (f) => f.telefono ?? '' },
              {
                clave: 'hacer',
                encabezado: 'Qué hacer',
                soloLector: true,
                celda: (f) =>
                  f.pagoPorRevisar && confirmar ? (
                    <Ir href="/admin/pagos" etiqueta={`Ver el pago de ${f.nombre}`}>
                      Ver pago
                    </Ir>
                  ) : (
                    <Escribirle
                      persona={{ nombre: f.nombre, telefono: f.telefono, email: null }}
                      texto="Contactar"
                      asunto="Tu membresía"
                      mensaje={`Hola ${f.nombre.split(' ')[0]}, te escribimos de ${ctx.empresa}. Tu membresía ${f.plan} venció y queremos verte de vuelta. ¿Te ayudamos a renovarla?`}
                      ficha={puede.clientes ? fichaDeCliente(f.clienteId) : undefined}
                    />
                  ),
              },
            ]}
          />
        ) : (
          <SinNada>Nadie tiene la membresía vencida sin renovar.</SinNada>
        )}
        {panel.totalSinRenovar > panel.sinRenovar.length ? (
          <p className="emp-mut">
            Están los {cuantos(panel.sinRenovar.length)} que vencieron hace menos, de {cuantos(panel.totalSinRenovar)}.
          </p>
        ) : null}
      </Tarjeta>
      <Paginas ruta={RUTA} parametros={{}} paginacion={paginacion} total={panel.sinRenovar.length} que="clientes" />
      <Tarjeta id="mes-a-mes" titulo="Mes a mes">
        {meses.length ? (
          <Tabla
            caption="Mes a mes"
            filas={meses}
            claveDe={(m) => m.mes}
            columnas={[
              { clave: 'mes', encabezado: 'Mes', celda: (m) => mesCorto(m.mes) },
              { clave: 'vencieron', encabezado: 'Vencieron', alineacion: 'derecha', celda: (m) => cuantos(m.renovaciones + m.sinRenovar) },
              { clave: 'renovaron', encabezado: 'Renovaron', alineacion: 'derecha', celda: (m) => cuantos(m.renovaciones) },
              { clave: 'sin', encabezado: 'Sin renovar', alineacion: 'derecha', celda: (m) => cuantos(m.sinRenovar) },
              { clave: 'tasa', encabezado: 'Tasa', alineacion: 'derecha', celda: (m) => <b>{enPorcentaje(parte(m.renovaciones, m.renovaciones + m.sinRenovar))}</b> },
            ]}
          />
        ) : (
          <SinNada>Todavía no hay renovaciones registradas.</SinNada>
        )}
      </Tarjeta>
      {r.porPlan.length ? (
        <Tarjeta id="planes" titulo="Qué planes se usan">
          <Tabla
            caption="Qué planes se usan"
            filas={r.porPlan}
            claveDe={(p) => p.plan}
            columnas={[
              { clave: 'plan', encabezado: 'Plan' },
              { clave: 'vendidos', encabezado: 'Usos vendidos', alineacion: 'derecha', celda: (p) => cuantos(p.usosIncluidos) },
              { clave: 'consumidos', encabezado: 'Consumido', alineacion: 'derecha', celda: (p) => cuantos(Math.max(0, p.usosIncluidos - p.usosRestantes)) },
              { clave: 'porciento', encabezado: '%', alineacion: 'derecha', celda: (p) => <b>{enPorcentaje(p.consumido)}</b> },
            ]}
          />
        </Tarjeta>
      ) : null}
      <Tarjeta>
        <p>El servicio pagado sin prestar no es dinero por ganar: es un compromiso con tus clientes.</p>
        {riesgo ? (
          <div className="emp-acciones print:hidden">
            <Ir href="/admin/riesgo?usos=con&sinVisitas=30&vence=0">Ver quién los tiene y no viene</Ir>
          </div>
        ) : null}
      </Tarjeta>
    </div>
  )
}
