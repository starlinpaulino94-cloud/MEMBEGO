import type { MembegoOrderOrigin } from '@prisma/client'
import { dia, GRUPOS_DE_PEDIDOS, texto, type Parametros } from '@/modules/admin/diario/nucleo'
import { ESTADOS } from './domain'
import { ETIQUETA_ORIGEN } from './formato'
import type { FiltrosDePedidos } from './lista-empresa'

/** Lee de la dirección los filtros de «Pedidos»: los mismos para la pantalla y para el archivo. Lo que no existe se ignora. */
export function leerFiltrosDePedidos(sp: Parametros): FiltrosDePedidos & { grupo: string; estado?: string } {
  const estado = ESTADOS.find((e) => e === texto(sp.estado))
  const grupo = GRUPOS_DE_PEDIDOS.find((g) => g.clave === texto(sp.grupo)) ?? GRUPOS_DE_PEDIDOS[0]!
  const origen = texto(sp.origen)
  return {
    q: texto(sp.q) || undefined,
    estado,
    grupo: grupo.clave,
    estados: estado ? [estado] : grupo.estados,
    origen: Object.hasOwn(ETIQUETA_ORIGEN, origen) ? (origen as MembegoOrderOrigin) : undefined,
    desde: dia(sp.desde),
    hasta: dia(sp.hasta),
  }
}
