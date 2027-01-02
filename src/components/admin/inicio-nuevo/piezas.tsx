import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

/** Las piezas que se repiten en los paneles de la demo: la tarjeta, la fila con su sello y su botón, y el dato suelto. */

export function Tarjeta({ titulo, id, accion, children }: { titulo?: string; id?: string; accion?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="emp-k" aria-labelledby={titulo ? id : undefined}>
      {titulo && accion ? (
        <div className="emp-cab">
          <h2 id={id}>{titulo}</h2>
          {accion}
        </div>
      ) : titulo ? (
        <h2 id={id}>{titulo}</h2>
      ) : null}
      {children}
    </section>
  )
}

/** Un botón que lleva a otra pantalla. Suave por defecto: el violeta fuerte es para la acción principal. */
export function Ir({ href, children, variante = 'secondary', etiqueta }: { href: string; children: React.ReactNode; variante?: 'secondary' | 'default' | 'link'; etiqueta?: string }) {
  return (
    <Button asChild variant={variante}>
      <Link href={href} prefetch={false} aria-label={etiqueta}>
        {children}
      </Link>
    </Button>
  )
}

export function Fila({
  titulo,
  detalle,
  sello,
  acciones,
}: {
  titulo: string
  detalle?: string
  sello?: { texto: string; tono: 'warning' | 'success' }
  /** Con dos botones, bajan a su propia línea. */
  acciones?: React.ReactNode[]
}) {
  const varios = (acciones?.length ?? 0) > 1
  return (
    <li className="emp-li" data-varios={varios || undefined}>
      <span>
        <b>{titulo}</b>
        {detalle ? <small>{detalle}</small> : null}
      </span>
      {sello ? <Badge variant={sello.tono}>{sello.texto}</Badge> : null}
      {acciones?.length ? <span className="emp-acciones">{acciones}</span> : null}
    </li>
  )
}

/** «Ofertas activas … 8». */
export function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="emp-dato">
      <dt>{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  )
}
