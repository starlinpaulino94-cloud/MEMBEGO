import Link from 'next/link'
import type { ReactNode } from 'react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { cadaCuanto, precioDePlan, type CuentaDeUsos } from '@/modules/membresia/pantalla-nueva'

export interface PlanDeTarjeta {
  readonly id: string
  readonly nombre: string
  readonly negocio: string
  readonly foto: string | null
  readonly precio: number
  readonly moneda: string | null | undefined
  readonly vigenciaDias: number | null
  readonly beneficios: readonly string[]
  readonly descripcion?: string | null
}

/** La tarjeta de un plan de la demo (`tarjPlan`): la misma en la tienda, en «Planes» y en «Disponibles». */
export function TarjetaDePlan({ p, busqueda = '' }: { p: PlanDeTarjeta; busqueda?: string }) {
  return (
    <Link href={`/cliente/planes/${p.id}${busqueda}`} className="des-c">
      <span className="des-plan">
        <Foto src={p.foto} nombre={p.nombre} sizes="3.125rem" className="des-mini" />
        <span className="des-x">
          <b>{p.nombre}</b>
          <span className="ini-mut">{p.negocio}</span>
        </span>
        <span className="des-der">
          <b className="ini-pr">{precioDePlan(p.precio, p.moneda)}</b>
          <span className="ini-mut">{cadaCuanto(p.vigenciaDias)}</span>
        </span>
      </span>
      {p.beneficios.length > 0 || p.descripcion ? <span className="des-desc">{p.beneficios.length > 0 ? `${p.beneficios.join('. ')}.` : p.descripcion}</span> : null}
    </Link>
  )
}

/** «2 de 4 lavados disponibles». */
export function Disponibles({ usos }: { usos: CuentaDeUsos }) {
  if (!usos.cantidad) return null
  return (
    <p className="mem-usos">
      <b className="ini-pr">{usos.cantidad}</b> {usos.resto}
    </p>
  )
}

/** La caja gris de datos de la demo (`cajaD`): título y renglones. Los renglones sin valor no salen. */
export function Caja({ titulo, filas, children }: { titulo: string; filas: readonly (readonly [string, ReactNode] | null)[]; children?: ReactNode }) {
  return (
    <section className="des-c mem-caja" aria-label={titulo}>
      <h2>{titulo}</h2>
      <dl className="des-caja">
        {filas.map((f) =>
          f && f[1] != null ? (
            <div key={f[0]}>
              <dt>{f[0]}</dt>
              <dd>{f[1]}</dd>
            </div>
          ) : null
        )}
      </dl>
      {children}
    </section>
  )
}
