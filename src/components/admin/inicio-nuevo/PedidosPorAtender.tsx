import Link from 'next/link'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Badge } from '@/components/ui/badge'
import { Tabla, type Columna } from '@/components/ui/tabla'
import { formatMoneyExacto } from '@/lib/format'
import { siguientePaso } from '@/modules/admin/resumen/inicio-nuevo-nucleo'
import type { FilaDePedido } from '@/modules/orders/fila-empresa'
import { cuandoCorto, ESTADO_PARA_EL_CLIENTE } from '@/modules/orders/formato'
import { AccionPedido } from './AccionPedido'
import { Ir, Tarjeta } from './piezas'

const TONO = { espera: 'warning', va: 'info', bien: 'success', mal: 'destructive' } as const

interface Mirada {
  idioma: string
  ahora: Date
  puedeGestionar: boolean
  puedeEscanear: boolean
}

/** Las columnas de la demo, para el Inicio y para «Pedidos». */
export function columnasDePedidos({ idioma, ahora, puedeGestionar, puedeEscanear }: Mirada): Columna<FilaDePedido>[] {
  return [
    {
      clave: 'pedido',
      encabezado: 'Pedido',
      celda: (p) => (
        <span className="emp-con-foto">
          <FotoProducto src={p.imagen} nombre={p.producto || p.codigo} sizes="49px" className="emp-mini" />
          <span>
            <Link href={`/admin/pedidos-membego/${p.id}`} prefetch={false} className="emp-lnk">
              {p.codigo}
            </Link>
            <small>{cuandoCorto(p.cuando, ahora)}</small>
          </span>
        </span>
      ),
    },
    {
      clave: 'cliente',
      encabezado: 'Cliente',
      celda: (p) => (
        <>
          {p.cliente}
          <small>{p.producto}</small>
        </>
      ),
    },
    { clave: 'entrega', encabezado: 'Entrega', valor: (p) => `Recoge en ${p.sucursal}` },
    { clave: 'total', encabezado: 'Total', alineacion: 'derecha', celda: (p) => <b>{formatMoneyExacto(p.total, { moneda: p.moneda, idioma })}</b> },
    {
      clave: 'estado',
      encabezado: 'Estado',
      celda: (p) => {
        const estado = ESTADO_PARA_EL_CLIENTE[p.estado]
        return <Badge variant={TONO[estado.tono]}>{estado.texto}</Badge>
      },
    },
    {
      clave: 'accion',
      encabezado: 'Acción',
      soloLector: true,
      alineacion: 'derecha',
      celda: (p) => {
        const paso = siguientePaso(p.estado)
        if (paso === 'entregar') {
          return puedeEscanear ? (
            <Ir href="/admin/scanner" etiqueta={`Entregar el pedido ${p.codigo}: escanea el QR del cliente`}>
              Entregar
            </Ir>
          ) : null
        }
        return paso && puedeGestionar ? <AccionPedido pedidoId={p.id} codigo={p.codigo} paso={paso} /> : null
      },
    },
  ]
}

export const tonoDelPedido = (estado: FilaDePedido['estado']) => TONO[ESTADO_PARA_EL_CLIENTE[estado].tono]

export function PedidosPorAtender({ filas, ...mirada }: Mirada & { filas: FilaDePedido[] }) {
  return (
    <Tarjeta
      id="inicio-pedidos"
      titulo="Pedidos por atender"
      accion={
        <Ir href="/admin/pedidos-membego" variante="link" etiqueta="Ver todos los pedidos">
          Ver todos
        </Ir>
      }
    >
      {filas.length === 0 ? (
        <p className="emp-mut">No hay pedidos aquí.</p>
      ) : (
        <Tabla caption="Pedidos por atender" filas={filas} columnas={columnasDePedidos(mirada)} claveDe={(p) => p.id} />
      )}
    </Tarjeta>
  )
}
