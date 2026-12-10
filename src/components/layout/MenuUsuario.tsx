'use client'

import { useId } from 'react'
import Link from 'next/link'
import { ChevronDown, CircleHelp, LogOut, User } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { logout } from '@/modules/auth/actions'
import { roleLabel } from '@/components/layout/nav-config'
import type { AppRole } from '@/types'

/**
 * EL ID DEL FORMULARIO DE SALIDA SE GENERA, NO SE ESCRIBE.
 *
 * Era una constante: «el shell monta un solo menú de usuario, así que un id
 * fijo es seguro». Dejó de serlo en cuanto el mismo menú se montó también en
 * el pie del riel. Dos elementos con el mismo id es HTML inválido y el
 * síntoma habría sido silencioso: `form="…"` resuelve al PRIMERO del
 * documento, así que cerrar sesión desde el riel enviaría el formulario del
 * menú de la cabecera. Funciona por casualidad hasta que uno de los dos no
 * está montado.
 */

/**
 * Menú de perfil del header: identidad, ayuda y cerrar sesión.
 *
 * Existe porque esas acciones vivían SOLO en el pie del menú lateral. En
 * escritorio se veían, pero en móvil el menú es un drawer cerrado: cerrar
 * sesión obligaba a abrirlo y bajar hasta el final. El header es donde la
 * gente busca su avatar.
 *
 * El nombre solo se muestra si se conoce: la sesión trae el correo, así que
 * mientras ninguna capa cargue el perfil, el correo hace de identidad. No se
 * inventa un nombre a partir del correo.
 */
export function MenuUsuario({
  role,
  userEmail,
  userName,
  ayudaHref,
  align = 'end',
  side,
  triggerClassName,
  rotuloRol,
}: {
  role: AppRole
  userEmail: string
  userName?: string | null
  /** Sin destino, la entrada de ayuda no se muestra. */
  ayudaHref?: string | null
  /**
   * Dónde se abre el panel. Existe porque este MISMO menú se monta en dos
   * sitios con geometrías opuestas: arriba a la derecha (cabecera) y abajo a
   * la izquierda (pie del riel). Duplicar el componente para cambiar dos
   * atributos habría duplicado también el formulario de cerrar sesión.
   */
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** Estilo del disparador: la cabecera es clara y el riel es navy. */
  triggerClassName?: string
  /**
   * Solo la cabecera: con él, el disparador es una píldora de cuenta (avatar, y en pantallas anchas nombre y rol, más la
   * flecha que dice que se despliega). Sin él, solo el avatar, como en el riel.
   */
  rotuloRol?: string
}) {
  const idFormSalir = useId()
  // EL CORREO NO SE ENSEÑA AQUÍ. Ni en el botón ni en el panel: quien quiera verlo o cambiarlo va a «Mi cuenta». Lo que se dice
  // de la persona es su nombre (si se conoce) y su rol. El correo solo sirve para la inicial del avatar cuando no hay nombre.
  const nombre = userName?.trim() || null
  const rol = rotuloRol ?? roleLabel(role)
  const inicial = ((nombre ?? userEmail)[0] ?? 'U').toUpperCase()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Tu cuenta"
        className={cn(
          rotuloRol
            ? 'flex h-11 min-w-0 items-center gap-1 rounded-full py-1 pl-1 pr-1 outline-none transition-colors duration-fast hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:pr-2'
            : 'flex h-10 w-10 items-center justify-center rounded-lg outline-none transition-colors duration-fast hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
          triggerClassName
        )}
      >
        {/* En la cabecera el avatar es más grande y lleva un aro: es lo único que se ve de la cuenta, y tiene que leerse como un
            botón de perfil. En el pie del riel (sin `rotuloRol`) queda como siempre. */}
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-full bg-gradient-brand font-semibold text-white',
            rotuloRol ? 'h-9 w-9 text-sm shadow-sm ring-2 ring-background outline outline-1 outline-border/70' : 'h-8 w-8 text-[13px]'
          )}
        >
          {inicial}
        </span>
        {rotuloRol ? <ChevronDown className="hidden h-4 w-4 shrink-0 text-muted-foreground md:block" aria-hidden /> : null}
      </DropdownMenuTrigger>

      <DropdownMenuContent align={align} side={side} className="w-60">
        <DropdownMenuLabel className="flex items-center gap-3 font-normal">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-brand text-base font-semibold text-white" aria-hidden>
            {inicial}
          </span>
          <span className="min-w-0">
            {nombre ? <p className="truncate text-small font-medium text-foreground">{nombre}</p> : null}
            <p className={nombre ? 'truncate text-caption' : 'truncate text-small font-medium text-foreground'}>{rol}</p>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href={role === 'CLIENTE' ? '/cliente/perfil' : '/cuenta'}>
            <User aria-hidden />
            Mi cuenta
          </Link>
        </DropdownMenuItem>

        {ayudaHref && (
          <DropdownMenuItem asChild>
            <Link href={ayudaHref}>
              <CircleHelp aria-hidden />
              Ayuda
            </Link>
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />
        {/* Cerrar sesión es un POST (server action), no un enlace. El formulario
            va FUERA del item y el botón lo referencia con `form=`: así el item
            del menú sigue siendo un <button> real —con su rol, su foco y su
            Enter— en vez de un <form> disfrazado de opción de menú. */}
        <form action={logout} id={idFormSalir} className="hidden" />
        <DropdownMenuItem variant="destructive" asChild>
          <button type="submit" form={idFormSalir}>
            <LogOut aria-hidden />
            Cerrar sesión
          </button>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
