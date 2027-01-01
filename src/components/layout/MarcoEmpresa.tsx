'use client'

import { Suspense, useEffect, useMemo, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AppHeader } from '@/components/layout/AppHeader'
import type { BadgesNav } from '@/components/layout/NavPanel'
import { NavProgress } from '@/components/layout/NavProgress'
import {
  ATERRIZAJE_EMPRESA,
  ATERRIZAJE_PLATAFORMA,
  destinosDe,
  ofreceSalidaAPlataforma,
  pestanasDeModulo,
  resolverRuta,
  visibleWorkspaces,
  type ContextoNav,
  type NavLink,
} from '@/components/layout/nav-config'
import { NotificacionesPush } from '@/components/system/NotificacionesPush'

/**
 * EL MARCO DEL PANEL DE LA EMPRESA EN EL DISEÑO NUEVO (docs/rediseno · fase 6).
 *
 * Arriba la marca y las herramientas de siempre; debajo, el menú oscuro y la pantalla. En el teléfono el menú es una tira que se
 * desliza, así que no hay cajón ni botón de abrir. Apagado el interruptor se usa `AppShell`, que no cambia.
 *
 * No hay una segunda lista de pantallas: el menú y las pestañas salen de `nav-config` (`menuNuevo`), con los permisos de siempre.
 */

/** El contador de una entrada, o nada: lo que no se pudo contar no se enseña como un cero. */
function Contador({ n }: { n: number | undefined }) {
  if (!n) return null
  return <span data-slot="contador">{n > 99 ? '99+' : n}</span>
}

/** Deja a la vista la entrada en la que estás cuando la tira no cabe entera. No mueve la página, solo la tira. */
function useActivaALaVista(clave: string | null) {
  const tira = useRef<HTMLElement>(null)
  useEffect(() => {
    const caja = tira.current
    const activa = caja?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!caja || !activa || caja.scrollWidth <= caja.clientWidth) return
    caja.scrollLeft = activa.offsetLeft - (caja.clientWidth - activa.offsetWidth) / 2
  }, [clave])
  return tira
}

function MenuEmpresa({ ctx, badges, empresa }: { ctx: ContextoNav; badges?: BadgesNav; empresa: React.ReactNode }) {
  const pathname = usePathname()
  const grupos = useMemo(
    () => visibleWorkspaces(ctx).flatMap((espacio) => espacio.groups.map((g) => ({ ...g, clave: `${espacio.id}-${g.id}`, titulo: espacio.id === 'empresa' ? g.label : espacio.label }))),
    [ctx]
  )
  const ruta = useMemo(() => (pathname ? resolverRuta(pathname, ctx) : null), [pathname, ctx])
  const tira = useActivaALaVista(pathname)
  const activo = (item: NavLink) => ruta !== null && destinosDe(item).some((d) => d.href === ruta.href)
  return (
    <nav ref={tira} aria-label="Navegación principal" className="emp-menu">
      {empresa}
      {grupos.map((g, i) => (
        <div key={g.clave} role="group" aria-label={g.titulo || 'Menú'} className="emp-menu-grupo">
          {i > 0 && g.titulo ? <p>{g.titulo}</p> : null}
          {g.items.map((item) => (
            <Link key={item.href} href={item.href} prefetch={false} title={item.description} aria-current={activo(item) ? 'page' : undefined}>
              {item.label}
              <Contador n={item.badge ? badges?.[item.badge] : undefined} />
            </Link>
          ))}
        </div>
      ))}
      {/* En el teléfono el conmutador de arriba no cabe: la salida a Plataforma queda al final de la tira. */}
      {ofreceSalidaAPlataforma(ctx) ? (
        <Link href={ATERRIZAJE_PLATAFORMA} prefetch={false} className="emp-solo-tira">
          Plataforma
        </Link>
      ) : null}
    </nav>
  )
}

function PestanasEmpresa({ ctx, badges }: { ctx: ContextoNav; badges?: BadgesNav }) {
  const pathname = usePathname()
  const barra = useMemo(() => (pathname ? pestanasDeModulo(pathname, ctx) : null), [pathname, ctx])
  const tira = useActivaALaVista(pathname)
  if (!barra) return null
  return (
    <nav ref={tira} aria-label={`Secciones de ${barra.modulo}`} className="emp-subs">
      {barra.pestanas.map((p) => (
        <Link key={p.href} href={p.href} prefetch={false} aria-current={p.activa ? 'page' : undefined}>
          {p.label}
          <Contador n={p.badge ? badges?.[p.badge] : undefined} />
        </Link>
      ))}
    </nav>
  )
}

export function MarcoEmpresa({
  ctx,
  title,
  userEmail,
  userName,
  notifCount = 0,
  badges,
  sistemasExternos,
  nombreEmpresa,
  conmutadorEmpresa,
  children,
}: {
  ctx: ContextoNav
  title: string
  userEmail: string
  userName?: string | null
  notifCount?: number
  badges?: BadgesNav
  sistemasExternos?: { slug: string; nombre: string }[]
  nombreEmpresa?: string | null
  /** AdminCompanySwitcher ya montado (solo con dos empresas o más). */
  conmutadorEmpresa?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <>
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      <div data-superficie="panel" className="emp-marco">
        <AppHeader
          ctx={ctx}
          title={title}
          notifCount={notifCount}
          sistemasExternos={sistemasExternos}
          nombreEmpresa={nombreEmpresa}
          userEmail={userEmail}
          userName={userName}
          marca={
            <Link href={ATERRIZAJE_EMPRESA} className="emp-marca">
              <Image src="/logo.svg" alt="" width={22} height={20} priority />
              Membego
            </Link>
          }
        />
        <div className="emp-cuerpo">
          <MenuEmpresa ctx={ctx} badges={badges} empresa={conmutadorEmpresa ?? (nombreEmpresa ? <div className="emp-empresa">{nombreEmpresa}</div> : null)} />
          <main className="emp-cont">
            <div>
              <NotificacionesPush />
              <PestanasEmpresa ctx={ctx} badges={badges} />
              {children}
            </div>
          </main>
        </div>
      </div>
    </>
  )
}
