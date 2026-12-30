'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { useCarrito } from '@/components/checkout/useCarrito'
import type { TarjetaDeDescuento } from '@/modules/descubrir/reglas'

/**
 * La tarjeta de «Con descuento hoy»: igual a la de producto de la demo. Al tocarla se abre la oferta (con sus condiciones y
 * «Obtener oferta»); el botón redondo agrega al carrito, que aplica el descuento solo.
 */
export function TarjetaDescuento({ t }: { t: TarjetaDeDescuento }) {
  const router = useRouter()
  const { agregar } = useCarrito()
  const [agregado, setAgregado] = useState(false)

  const alTocar = () => {
    if (!t.varianteId) return router.push(t.href)
    const r = agregar(t.empresaSlug, t.varianteId, 1)
    if (!r.ok) return router.push(t.href)
    setAgregado(true)
    setTimeout(() => setAgregado(false), 1800)
  }
  const Icono = agregado ? Check : t.varianteId ? Plus : ChevronRight

  return (
    <article className="ini-p" aria-label={t.titulo}>
      <Link href={t.href}>
        <Foto src={t.imagen} nombre={t.nombre} sizes="(min-width: 1024px) 14rem, 48vw" className="ini-foto" />
        <span className="ini-n">{t.nombre}</span>
        <span className="ini-pr">{t.precio}</span>{' '}
        {t.antes ? (
          <s className="ini-old">
            <span className="sr-only">Antes </span>
            {t.antes}
          </s>
        ) : null}
      </Link>
      <Link href={`/cliente/empresas/${t.empresaSlug}`} className="ini-mut des-negocio-de">
        {t.negocio}
      </Link>
      {t.nota ? <span className="ini-mut des-nota">{t.nota}</span> : null}
      {t.paraTi ? (
        <span className="ini-tag" data-membego="">
          Para ti
        </span>
      ) : t.etiqueta ? (
        <span className="ini-tag">{t.etiqueta}</span>
      ) : null}
      <button type="button" className="ini-ag" onClick={alTocar} aria-label={t.varianteId ? `Agregar ${t.nombre}` : `Ver la oferta de ${t.nombre}`}>
        <Icono className="size-[1.375rem]" aria-hidden />
      </button>
    </article>
  )
}
