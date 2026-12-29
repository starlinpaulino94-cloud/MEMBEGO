import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cn } from '../cn'

/**
 * Chip: una opción de filtro o de vista que se enciende y se apaga («Todas», «Abiertos», «Hoy»).
 *
 * No es una etiqueta (`Badge`) ni un estado (`EstadoChip`): se TOCA. Por eso es un botón con `aria-pressed`, o un enlace con
 * `asChild` cuando el filtro vive en la URL (entonces lo elegido se dice con `aria-current`).
 *
 *   <Chip activo={f === 'hoy'} onClick={…}>Hoy</Chip>
 *   <Chip activo asChild><Link href="?ver=hoy">Hoy</Link></Chip>
 */
function Chip({
  activo = false,
  asChild = false,
  className,
  ...props
}: React.ComponentProps<'button'> & { activo?: boolean; asChild?: boolean }) {
  const clases = cn(
    'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-small font-semibold transition-colors duration-fast outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
    activo ? 'bg-foreground text-background' : 'bg-muted text-foreground',
    className
  )
  if (asChild) {
    return <Slot data-slot="chip" data-activo={activo} aria-current={activo ? 'true' : undefined} className={clases} {...(props as React.HTMLAttributes<HTMLElement>)} />
  }
  return <button type="button" data-slot="chip" data-activo={activo} aria-pressed={activo} className={clases} {...props} />
}

export { Chip }
