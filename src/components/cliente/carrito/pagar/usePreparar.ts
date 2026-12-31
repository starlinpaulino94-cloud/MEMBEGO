'use client'

import { useEffect, useState } from 'react'
import { prepararPago } from '@/modules/checkout/actions'
import type { TiendaParaPagar } from '@/modules/checkout/carrito-nuevo'
import type { LineaDeCarrito } from '@/modules/checkout/domain'

export interface TiendaPedida {
  readonly slug: string
  readonly lineas: readonly LineaDeCarrito[]
  readonly sucursalId: string | null
}

interface Respuesta {
  readonly llave: string
  readonly tiendas: readonly TiendaParaPagar[]
  readonly error: string | null
}

/**
 * Pregunta al servidor por cada negocio cuando cambia qué se pide o dónde se recoge. Mientras responde se sigue viendo lo anterior, pero
 * `alDia` es falso: no se puede enviar algo que todavía no se comprobó. `version` sirve para volver a preguntar lo mismo.
 */
export function usePreparar(pedidas: readonly TiendaPedida[], version: number) {
  const [r, setR] = useState<Respuesta | null>(null)
  const llave = JSON.stringify([pedidas, version])
  useEffect(() => {
    const [que] = JSON.parse(llave) as [TiendaPedida[]]
    if (que.length === 0) return
    let vigente = true
    const espera = setTimeout(async () => {
      const x = await prepararPago(que).catch(() => ({ ok: false as const, error: 'No se pudo cargar tu pedido. Revisa tu conexión.' }))
      if (vigente) setR((antes) => ({ llave, tiendas: x.ok ? x.tiendas : (antes?.tiendas ?? []), error: x.ok ? null : x.error }))
    }, 150)
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [llave])
  return { tiendas: r?.tiendas ?? [], alDia: r?.llave === llave && r.error === null, cargando: r === null, error: r?.llave === llave ? r.error : null }
}
