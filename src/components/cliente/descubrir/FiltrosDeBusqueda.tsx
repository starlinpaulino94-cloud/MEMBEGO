'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { contarFiltros, hrefDeBusqueda, type FiltrosDeBusqueda as Filtros } from '@/modules/descubrir/reglas'

const INTERRUPTORES = [
  ['desc', 'Con descuento'],
  ['serv', 'Solo servicios'],
  ['disp', 'Solo disponibles'],
] as const

/** Los filtros de los resultados, como en la demo: tres botones y una hoja con la categoría y los interruptores. Viven en la dirección. */
export function FiltrosDeBusqueda({ q, filtros, categorias }: { q: string; filtros: Filtros; categorias: readonly { slug: string; name: string }[] }) {
  const router = useRouter()
  const [abierta, setAbierta] = useState(false)
  const [, iniciar] = useTransition()
  const cambiar = (nuevos: Filtros) => iniciar(() => router.replace(hrefDeBusqueda(q, nuevos), { scroll: false }))
  const puestos = contarFiltros(filtros)

  return (
    <div className="des-chips">
      <Sheet open={abierta} onOpenChange={setAbierta}>
        <SheetTrigger asChild>
          <button type="button" className="des-chip" data-activo={puestos > 0 ? '' : undefined}>
            Filtros{puestos > 0 ? ` (${puestos})` : ''}
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" aria-describedby={undefined} className="ini des des-capa">
          <SheetTitle>Filtros</SheetTitle>
          <h3 className="des-sec">Categoría</h3>
          <div className="des-chips des-varias">
            {[{ slug: '', name: 'Todas' }, ...categorias].map((c) => (
              <button key={c.slug} type="button" className="des-chip" aria-pressed={filtros.cat === c.slug} onClick={() => cambiar({ ...filtros, cat: c.slug })}>
                {c.name}
              </button>
            ))}
          </div>
          <div className="des-c des-interruptores">
            {INTERRUPTORES.map(([clave, nombre]) => (
              <label key={clave}>
                {nombre}
                <Switch checked={filtros[clave]} onCheckedChange={(v) => cambiar({ ...filtros, [clave]: v })} />
              </label>
            ))}
          </div>
          <Button className="des-cta" onClick={() => setAbierta(false)}>
            Ver resultados
          </Button>
          <button type="button" className="ini-lnk des-centro" onClick={() => cambiar({ cat: '', desc: false, serv: false, disp: false })}>
            Quitar filtros
          </button>
        </SheetContent>
      </Sheet>
      <button type="button" className="des-chip" aria-pressed={filtros.desc} onClick={() => cambiar({ ...filtros, desc: !filtros.desc })}>
        Con descuento
      </button>
      <button type="button" className="des-chip" aria-pressed={filtros.serv} onClick={() => cambiar({ ...filtros, serv: !filtros.serv })}>
        Servicios
      </button>
    </div>
  )
}
