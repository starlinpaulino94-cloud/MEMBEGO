import Link from 'next/link'
import { Tabla } from '@/components/ui/tabla'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { requireSection } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import type { Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte } from '@/modules/admin/reportes/contexto'
import { cuantos, dineroEnColumnas, enPorcentaje } from '@/modules/admin/reportes/nucleo'
import { ETIQUETA_CANAL_ANALITICA } from '@/modules/analytics/domain'
import { resultadosDeMembegoEnTx } from '@/modules/analytics/queries'
import { Cabecera, SinNada } from '../diario/piezas'
import { AvisosDelReporte, Barras, Botones, CifrasConCambio, Datos, DiaADia, FiltroDelPeriodo, Grupos, MarcoDeReporte, QueMide } from './piezas'

const RUTA = '/admin/resultados-membego'

export async function Resultados({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const [catalogo, ofertas] = [await requireSection('catalogo'), await requireSection('deals')]
  const r = await conEmpresa(companyId, (tx) => resultadosDeMembegoEnTx(tx, companyId, ctx.rango, ctx.timeZone)).catch((e) => {
    console.error('[resultados-membego]', e)
    return null
  })
  if (!r) {
    return (
      <div className="emp-pantalla">
        <Cabecera titulo="Resultados Membego" />
        <SinNada>No se pudieron cargar los resultados. Intenta de nuevo en un momento.</SinNada>
      </div>
    )
  }
  const columnas = dineroEnColumnas(r.serie.map((p) => p.ventas), ctx.dinero)
  const peso = (n: number | null) => (n === null ? 'Sin dato' : ctx.dinero(n))
  return (
    <MarcoDeReporte ctx={ctx} titulo="Resultados Membego" exportar={null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Lo que Membego te trajo"
        datos={[
          ['Clientes que trajo', cuantos(r.clientes.valor), r.clientes],
          ['Pedidos', cuantos(r.pedidos.valor), r.pedidos],
          ['Ventas', ctx.dinero(r.ventas.valor), r.ventas],
          ['Ganas por cada peso', peso(r.retorno.valor)],
          ['Ticket promedio', ctx.dinero(r.ticket.valor), r.ticket],
          ['Clientes nuevos', cuantos(r.clientesNuevos.valor), r.clientesNuevos],
          ['Comisiones pagadas', ctx.dinero(r.comisiones.valor), r.comisiones],
          ['Costo por cliente nuevo', peso(r.costoPorClienteNuevo.valor)],
          ['Reembolsados', r.reembolsos.pedidos > 0 ? `${cuantos(r.reembolsos.pedidos)}, ${ctx.dinero(r.reembolsos.monto)}` : '0'],
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp} />
      <AvisosDelReporte ctx={ctx} incompleto={false} />
      <Barras id="por-oferta" titulo="Ventas por oferta" vacio="Ninguna oferta vendió en este periodo." escrito={ctx.dinero} datos={r.ofertas.filter((o) => o.ventas > 0).map((o) => [o.titulo, o.ventas] as const)} />
      <DiaADia ctx={ctx} id="dia-a-dia" titulo="Las ventas de Membego, día a día" serie={r.serie} valor={(p) => p.ventas} escrito={columnas.escrito} nota={columnas.nota} detalle={(p) => `${ctx.dinero(p.ventas)}, ${cuantos(p.pedidos)} ${p.pedidos === 1 ? 'pedido' : 'pedidos'}`} />
      <Tarjeta id="como-llegaron" titulo="Cómo llegaron">
        {r.porCanal.length ? (
          <Tabla
            caption="Cómo llegaron"
            filas={r.porCanal}
            claveDe={(c) => c.canal}
            columnas={[
              { clave: 'canal', encabezado: 'Canal', celda: (c) => ETIQUETA_CANAL_ANALITICA[c.canal] ?? c.canal },
              { clave: 'pedidos', encabezado: 'Pedidos', alineacion: 'derecha', celda: (c) => cuantos(c.pedidos) },
              { clave: 'ventas', encabezado: 'Ventas', alineacion: 'derecha', celda: (c) => <b>{ctx.dinero(c.ventas)}</b> },
            ]}
          />
        ) : (
          <SinNada>Nada en este periodo.</SinNada>
        )}
      </Tarjeta>
      <Datos
        id="pedidos"
        titulo="Qué pasó con los pedidos"
        datos={[
          ['Creados', cuantos(r.embudo.creados)],
          ['Completados', cuantos(r.embudo.completados)],
          ['Cancelados', cuantos(r.embudo.cancelados)],
          ['Todavía abiertos', cuantos(r.embudo.abiertos)],
          ['Tasa de cierre', enPorcentaje(r.embudo.tasaDeCierre)],
        ]}
      />
      <Tarjeta id="productos" titulo="Cada producto">
        {r.productos.length ? (
          <Tabla
            caption="Cada producto"
            filas={r.productos}
            claveDe={(p) => p.itemId}
            columnas={[
              { clave: 'producto', encabezado: 'Producto o servicio', celda: (p) => (catalogo ? <Link href={`/admin/catalogo/${p.itemId}`}>{p.producto}</Link> : p.producto) },
              { clave: 'pedidos', encabezado: 'Pedidos', alineacion: 'derecha', celda: (p) => cuantos(p.pedidos) },
              { clave: 'unidades', encabezado: 'Unidades', alineacion: 'derecha', celda: (p) => cuantos(p.unidades) },
              { clave: 'cierre', encabezado: 'Cierre', alineacion: 'derecha', celda: (p) => enPorcentaje(p.conversion) },
              { clave: 'ventas', encabezado: 'Ventas', alineacion: 'derecha', celda: (p) => <b>{ctx.dinero(p.ventas)}</b> },
            ]}
          />
        ) : (
          <SinNada>Nada en este periodo.</SinNada>
        )}
      </Tarjeta>
      <Tarjeta id="ofertas" titulo="Cada oferta">
        {r.ofertas.length ? (
          <Tabla
            caption="Cada oferta"
            filas={r.ofertas}
            claveDe={(o) => o.id}
            columnas={[
              { clave: 'titulo', encabezado: 'Oferta', celda: (o) => (ofertas ? <Link href={`/admin/deals/${o.id}`}>{o.titulo}</Link> : o.titulo) },
              { clave: 'obtenidas', encabezado: 'Obtenidas', alineacion: 'derecha', celda: (o) => cuantos(o.obtenidas) },
              { clave: 'canjeadas', encabezado: 'Usadas', alineacion: 'derecha', celda: (o) => cuantos(o.canjeadas) },
              { clave: 'conversion', encabezado: 'Conversión', alineacion: 'derecha', celda: (o) => enPorcentaje(o.conversion) },
              { clave: 'ahorro', encabezado: 'Descuento dado', alineacion: 'derecha', celda: (o) => ctx.dinero(o.ahorro) },
              { clave: 'cuota', encabezado: 'Cuota pagada', alineacion: 'derecha', celda: (o) => ctx.dinero(o.cuota) },
              { clave: 'retorno', encabezado: 'Ventas por peso', alineacion: 'derecha', celda: (o) => <b>{peso(o.retorno)}</b> },
            ]}
          />
        ) : (
          <SinNada>Ninguna oferta se movió en este periodo.</SinNada>
        )}
      </Tarjeta>
      <Grupos>
      <Botones id="ver" enlaces={[...(catalogo ? [['Ver mi catálogo', '/admin/catalogo'] as const] : []), ...(ofertas ? [['Ver mis ofertas', '/admin/deals'] as const] : [])]} />
      <QueMide
        datos={[
          ['Ventas por cada peso pagado', 'Ventas completadas entre comisiones'],
          ['Clientes nuevos', 'Nunca habían completado un pedido contigo'],
        ]}
      />
      </Grupos>
    </MarcoDeReporte>
  )
}
