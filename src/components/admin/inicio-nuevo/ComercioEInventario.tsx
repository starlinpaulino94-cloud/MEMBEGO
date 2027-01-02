import { requireSection, usuarioPuedeFuncion } from '@/lib/auth/guards'
import { formatMoney } from '@/lib/format'
import { resumenComercioEmpresa } from '@/modules/comercio/dashboard'
import { costoADecimal, type Costo } from '@/modules/inventory/costos'
import { resumenInventarioEmpresa } from '@/modules/inventory/dashboard'
import { formatearPorcentaje } from '@/modules/inventory/margen'
import { sinCosto, venceElInventario } from '@/modules/admin/resumen/inicio-nuevo-nucleo'
import { Dato, Ir, Tarjeta } from './piezas'

interface Negocio {
  companyId: string
  company: { moneda: string; idioma: string; zonaHoraria: string }
}

const fmt = (n: number) => new Intl.NumberFormat('es-DO').format(n)
const CERO: Costo = BigInt(0)
const aNumero = (c: Costo) => (c < CERO ? -1 : 1) * Number(costoADecimal(c < CERO ? -c : c))

/** Las mismas cifras del «Comercio Membego» de hoy (`resumenComercioEmpresa`), con el dibujo de la demo. */
export async function ComercioNuevo({
  companyId,
  company,
  ve,
  conFinanzas,
  lider,
}: Negocio & { ve: (href: string) => boolean; conFinanzas: boolean; lider?: string | null }) {
  const c = await resumenComercioEmpresa(companyId, company.zonaHoraria).catch(() => null)
  if (!c) return null
  const pedidos = c.modulos.pedidos && ve('/admin/pedidos-membego')
  const ofertas = c.modulos.ofertas && ve('/admin/deals')
  if (!pedidos && !ofertas) return null
  return (
    <Tarjeta id="inicio-comercio" titulo="Comercio Membego">
      <dl className="emp-lista">
        {pedidos ? <Dato etiqueta="Pedidos nuevos, esperan tu respuesta">{fmt(c.pedidosNuevos)}</Dato> : null}
        {pedidos ? <Dato etiqueta="En curso, aceptados o listos">{fmt(c.pedidosEnCurso)}</Dato> : null}
        {pedidos && conFinanzas ? <Dato etiqueta="Ventas Membego del mes">{formatMoney(Number(c.ventasMes), company)}</Dato> : null}
        {ofertas ? <Dato etiqueta="Ofertas activas">{fmt(c.ofertasActivas)}</Dato> : null}
        {lider ? <Dato etiqueta="Beneficio con más interacción">{lider}</Dato> : null}
      </dl>
      <span className="emp-acciones">
        {pedidos ? <Ir href="/admin/pedidos-membego">Ver pedidos</Ir> : null}
        {ofertas ? <Ir href="/admin/deals">Ver ofertas</Ir> : null}
      </span>
    </Tarjeta>
  )
}

/** Los costos (valor, margen, dinero perdido) solo con la función «costos»; sin ella ni se consultan. */
export async function InventarioNuevo({ companyId, company, porReponer }: Negocio & { porReponer: number | null }) {
  const user = await requireSection('inventario').catch(() => null)
  if (!user) return null
  const conCostos = await usuarioPuedeFuncion(user, 'inventario', 'costos')
  const r = await resumenInventarioEmpresa(companyId, company.zonaHoraria, { conCostos }).catch((e) => {
    console.error('[inicio de la empresa] inventario', e instanceof Error ? e.message : e)
    return null
  })
  if (!r) return null
  const dinero = (c: Costo) => formatMoney(aNumero(c), company)
  return (
    <Tarjeta id="inicio-inventario" titulo="Inventario">
      <dl className="emp-lista">
        {r.conCostos && r.valor !== null ? <Dato etiqueta={`Valor del inventario${sinCosto(r.unidadesSinCosto)}`}>{dinero(r.valor)}</Dato> : null}
        <Dato etiqueta="Unidades en existencia">{fmt(r.unidadesEnExistencia)}</Dato>
        {r.conCostos && r.margen !== null ? (
          <Dato etiqueta={`Margen del mes${sinCosto(r.margen.unidadesSinCosto)}`}>{r.margen.productos === 0 ? 'Sin ventas' : r.margen.margenPct === null ? dinero(r.margen.margen) : formatearPorcentaje(r.margen.margenPct)}</Dato>
        ) : null}
        {porReponer !== null ? <Dato etiqueta="Stock bajo, por reponer">{fmt(porReponer)}</Dato> : null}
        {r.vencimientos.llevaLotes ? <Dato etiqueta="Vence pronto">{venceElInventario(r.vencimientos.porVencer.lotes, r.vencimientos.vencidos.lotes)}</Dato> : null}
        <Dato etiqueta="Perdido este mes">{r.conCostos && r.perdido.valor !== null ? dinero(r.perdido.valor) : `${fmt(r.perdido.unidades)} ${r.perdido.unidades === 1 ? 'unidad' : 'unidades'}`}</Dato>
      </dl>
      <span className="emp-acciones">
        <Ir href="/admin/inventario">Abrir inventario</Ir>
      </span>
    </Tarjeta>
  )
}
