import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Ir } from '@/components/admin/inicio-nuevo/piezas'
import { enlaceWhatsApp } from '@/lib/whatsapp'

/** Lo que comparten las pantallas de Membresías y Clientes. Las piezas generales siguen en `diario/piezas.tsx`. */

export interface Formato {
  /** Dinero con centavos solo si los hay. */
  dinero: (n: number) => string
  /** «2 ene 2027». */
  fecha: (d: Date) => string
}

/** «Recordarle», «Escribirle»: abre WhatsApp con el mensaje escrito; sin teléfono, el correo; sin nada, su ficha. */
export function Escribirle({
  persona,
  mensaje,
  asunto,
  texto = 'Escribirle',
  variante = 'secondary',
  ficha,
}: {
  persona: { nombre: string; telefono: string | null; email: string | null }
  mensaje: string
  asunto: string
  texto?: string
  variante?: 'secondary' | 'default'
  ficha?: string
}) {
  const wa = enlaceWhatsApp(persona.telefono, mensaje)
  const correo = persona.email ? `mailto:${persona.email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(mensaje)}` : null
  const etiqueta = `${texto}: ${persona.nombre}, por ${wa ? 'WhatsApp' : 'correo'}`
  if (!wa && !correo) return ficha ? <Ir href={ficha}>Ver ficha</Ir> : null
  return (
    <Button asChild variant={variante}>
      <a href={wa ?? correo!} {...(wa ? { target: '_blank', rel: 'noopener noreferrer' } : {})} aria-label={etiqueta}>
        {texto}
      </a>
    </Button>
  )
}

/** Un párrafo con su enlace a la derecha o debajo: «Ver ficha del cliente». */
export function Enlace({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} prefetch={false} className="emp-lnk">
      {children}
    </Link>
  )
}

/** Dos maneras de mirar lo mismo: «Lista» y «Tabla». */
export const VISTAS = [
  ['', 'Lista'],
  ['tabla', 'Tabla'],
] as const

/** Un comprobante en la hoja: etiqueta a la izquierda y valor a la derecha. */
export function LineasEnPapel({ lineas }: { lineas: [string, React.ReactNode][] }) {
  return (
    <dl>
      {lineas.map(([etiqueta, valor]) => (
        <div key={etiqueta} className="flex justify-between gap-4 py-2">
          <dt>{etiqueta}</dt>
          <dd className="text-right">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}
