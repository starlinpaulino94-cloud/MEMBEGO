import Image from 'next/image'
import Link from 'next/link'
import { Bell, ChevronDown, MapPin, Search } from 'lucide-react'
import { ExcursionCarritoWrapper } from '@/components/excursiones/ExcursionCarritoWrapper'
import { SentryUserSync } from '@/components/SentryUserSync'
import { BannerDemo } from '@/components/system/BannerDemo'
import { NotificacionesPush } from '@/components/system/NotificacionesPush'
import { AbrirBuscadorAlTocar } from '@/components/cliente/descubrir/AbrirBuscadorAlTocar'
import { BarraCliente, CarritoDelEncabezado, NavegacionCliente } from './BarraCliente'
import { BotonVoz } from './BotonVoz'
import type { CustomerShell } from './CustomerShell'

/**
 * EL MARCO DEL CLIENTE EN EL DISEÑO NUEVO. Hace lo mismo que `CustomerShell` y recibe lo mismo; el layout elige uno u otro según el
 * interruptor. Teléfono: ubicación y avisos arriba, buscador pegado al bajar y barra flotante. Computadora: todo en una fila.
 *
 * Los tamaños salen de las clases de la guía (`text-h4`, `text-body`…), nunca puestos a mano: lo vigila `tests/rediseno.test.ts`.
 */
export function MarcoCliente({ email, dbUserId, role, companyId, zonaLabel, demoNombre, avisosSinLeer = 0, children }: Parameters<typeof CustomerShell>[0]) {
  return (
    // Envuelve también las barras: el número del carrito cuenta las excursiones.
    <ExcursionCarritoWrapper>
      <div className="min-h-screen overflow-x-clip bg-background text-foreground">
        {/* `-top-12`: al bajar, la primera fila (48) se esconde y el buscador se queda. */}
        <header data-encabezado-cliente className="sticky -top-12 z-30 bg-background lg:top-0 lg:border-b lg:border-(--rd-linea)">
          <div className="mx-auto flex w-full max-w-md flex-wrap items-center gap-x-3 px-4 pb-2 pt-1 md:max-w-3xl lg:h-[3.875rem] lg:max-w-[73rem] lg:flex-nowrap lg:px-6 lg:py-0">
            <Link href="/cliente/inicio" aria-label="MembeGo, ir al inicio" className="hidden h-11 shrink-0 items-center gap-2 rounded-lg lg:flex">
              <Image src="/logo.svg" alt="" width={30} height={30} priority />
              <span className="text-h2">MembeGo</span>
            </Link>

            <Link
              href="/cliente/cerca"
              aria-label={zonaLabel ? `Estás cerca de ${zonaLabel}. Cambiar ubicación` : 'Elegir mi ubicación'}
              className="order-1 flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-lg lg:max-w-40 lg:flex-none"
            >
              <MapPin className="size-[1.125rem] shrink-0" aria-hidden />
              <span className="truncate text-h4">{zonaLabel ?? 'Elegir ubicación'}</span>
              <ChevronDown className="size-4 shrink-0" aria-hidden />
            </Link>

            <form
              action="/cliente/buscar"
              role="search"
              className="order-3 mt-1 flex h-11 w-full items-center rounded-(--rd-radio-boton) bg-card pl-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring lg:order-2 lg:mt-0 lg:w-auto lg:min-w-32 lg:flex-1"
            >
              <Search className="size-[1.125rem] shrink-0 text-muted-foreground" aria-hidden />
              <label htmlFor="buscador-membego" className="sr-only">
                Buscar en MembeGo
              </label>
              {/* En iPhone escribe a 16: con menos, la página se acerca sola. */}
              <input
                id="buscador-membego"
                name="q"
                type="search"
                autoComplete="off"
                placeholder="¿Qué se te antoja hoy?"
                className="h-full w-full min-w-0 bg-transparent px-2 outline-none! placeholder:text-muted-foreground supports-[-webkit-touch-callout:none]:text-base [&::-webkit-search-cancel-button]:appearance-none"
              />
              <BotonVoz inputId="buscador-membego" className="size-11 text-primary" />
              <AbrirBuscadorAlTocar inputId="buscador-membego" />
            </form>

            <NavegacionCliente className="order-4 hidden lg:block" />

            <CarritoDelEncabezado className="order-2" />

            <Link
              href="/cliente/novedades"
              aria-label={avisosSinLeer > 0 ? `Tus avisos y novedades (${avisosSinLeer} sin leer)` : 'Tus avisos y novedades'}
              className="relative order-2 flex size-11 shrink-0 items-center justify-center rounded-full lg:order-5"
              data-testid="campana-avisos"
            >
              <Bell className="size-[1.4375rem]" aria-hidden />
              {avisosSinLeer > 0 && (
                <span aria-hidden data-slot="contador" data-testid="campana-sin-leer" className="absolute right-0 top-0">
                  {avisosSinLeer > 9 ? '9+' : avisosSinLeer}
                </span>
              )}
            </Link>
          </div>
        </header>

        {demoNombre && <BannerDemo nombreEmpresa={demoNombre} />}
        <main className="con-dock-inferior mx-auto w-full max-w-md px-4 py-4 md:max-w-3xl lg:max-w-[73rem] lg:px-6">
          <NotificacionesPush flotante />
          {children}
        </main>

        <BarraCliente />
        <SentryUserSync userId={dbUserId} email={email} role={role} companyId={companyId} />
      </div>
    </ExcursionCarritoWrapper>
  )
}
