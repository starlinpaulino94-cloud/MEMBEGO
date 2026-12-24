import Link from 'next/link'
import { IconoCarrito } from '@/components/checkout/IconoCarrito'
import { Search, MapPin, ChevronDown, Bell } from 'lucide-react'
import { BotonVoz } from '@/components/layout/BotonVoz'
import { BottomNav } from '@/components/layout/BottomNav'
import { TabsEscritorio } from '@/components/layout/TabsEscritorio'
import { BannerDemo } from '@/components/system/BannerDemo'
import { SentryUserSync } from '@/components/SentryUserSync'
import { NotificacionesPush } from '@/components/system/NotificacionesPush'
import { ExcursionCarritoWrapper } from '@/components/excursiones/ExcursionCarritoWrapper'

/**
 * Carcasa retail del cliente (contrato Stitch S01–S04).
 *
 * Cabecera en degradado con buscador + campana + carrito, barra contextual de
 * ubicación, columna de contenido y dock inferior de 5 destinos fijos. En
 * escritorio los mismos 5 destinos se presentan como fila de pestañas; el
 * vocabulario y el orden no cambian entre dispositivos ni empresas.
 */
export function CustomerShell({
  email,
  dbUserId,
  role,
  companyId,
  zonaLabel,
  demoNombre,
  avisosSinLeer = 0,
  children,
}: {
  email: string
  dbUserId: string
  role: string
  companyId: string | null
  zonaLabel: string | null
  demoNombre: string | null
  /**
   * Cuántos avisos propios tiene sin leer. La campana sin número era
   * alcanzable pero no descubrible: nadie entra a mirar una campana que nunca
   * dice nada, y los avisos del Slice 9 —«tu compra está confirmada»— se
   * quedaban esperando a que alguien pasara por casualidad.
   */
  avisosSinLeer?: number
  children: React.ReactNode
}) {
  return (
    // El proveedor del carrito de excursiones envuelve TODA la carcasa (no solo el contenido): el icono del carrito del
    // encabezado necesita leerlo para contar las excursiones junto con los productos.
    <ExcursionCarritoWrapper>
      {/* Cabecera clara (aprobada 2026-12-24): los colores de la marca en tono
          suave que se funden con la página, buscador blanco con micrófono,
          campana y carrito sueltos, y la ubicación en una píldora clara. El
          perfil se alcanza desde «Menú» → «Mi cuenta», no hay avatar aquí; el
          escáner tampoco: «Mi QR» ya está en la barra de abajo.

          El degradado es claro en los DOS temas, así que el texto va con color
          fijo (`text-vibe-deep`) y no con un token del tema. */}
      <div className="sticky top-0 z-30">
        <div className="grad-vibe-suave px-3.5 pb-3 pt-3">
          <div className="mx-auto flex w-full max-w-md items-center gap-1 md:max-w-3xl lg:max-w-7xl">
            <form
              action="/cliente/buscar"
              role="search"
              className="relative mr-1 flex h-12 min-w-0 flex-1 items-center rounded-full border border-vibe-chip bg-white pl-4 pr-1.5 shadow-sm"
            >
              <Search className="h-5 w-5 shrink-0 text-vibe-deep" aria-hidden />
              <label htmlFor="buscador-membego" className="sr-only">
                Buscar en MembeGo
              </label>
              <input
                id="buscador-membego"
                name="q"
                type="search"
                autoComplete="off"
                placeholder="Buscar en MembeGo"
                // La píldora es BLANCA en los dos temas, así que su texto es fijo:
                // con `text-foreground` el tema oscuro lo pintaba claro sobre blanco.
                className="h-full w-full min-w-0 bg-transparent px-2 text-base text-vibe-deep outline-none placeholder:text-sm placeholder:text-vibe-deep/70 [&::-webkit-search-cancel-button]:appearance-none"
              />
              <BotonVoz inputId="buscador-membego" />
            </form>
            <Link
              href="/cliente/novedades"
              // El nombre accesible lleva la cuenta dentro: un lector de
              // pantalla no ve el punto rojo, y «Novedades» a secas no dice que
              // haya algo esperando.
              aria-label={
                avisosSinLeer > 0
                  ? `Tus avisos y novedades (${avisosSinLeer} sin leer)`
                  : 'Tus avisos y novedades'
              }
              className="relative flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-vibe-deep outline-none focus-visible:ring-2 focus-visible:ring-vibe-violet active:scale-95"
              data-testid="campana-avisos"
            >
              <Bell className="h-6 w-6" aria-hidden />
              {avisosSinLeer > 0 && (
                // 18px de alto para que el texto quepa a 12px, que es el suelo
                // del sistema: a 10px se lee mal justo donde importa.
                // `aria-hidden` porque la cuenta ya va en el `aria-label` —si
                // no, el lector la anuncia dos veces—.
                <span
                  aria-hidden
                  className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[12px] font-bold leading-none text-white"
                  data-testid="campana-sin-leer"
                >
                  {avisosSinLeer > 9 ? '9+' : avisosSinLeer}
                </span>
              )}
            </Link>
            <IconoCarrito />
          </div>
          <Link
            href="/cliente/cerca"
            className="mx-auto mt-2.5 flex h-10 w-full max-w-md items-center gap-2 rounded-full bg-white/70 px-3.5 text-vibe-deep outline-none transition-colors duration-fast hover:bg-white focus-visible:ring-2 focus-visible:ring-vibe-violet md:max-w-3xl lg:max-w-7xl"
          >
            <MapPin className="h-5 w-5 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {zonaLabel ? `Cerca de ${zonaLabel} - Actualizar ubicación` : 'Elegir mi ubicación'}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        </div>
        <TabsEscritorio />
      </div>

      {demoNombre && <BannerDemo nombreEmpresa={demoNombre} />}
      <main className="con-dock-inferior mx-auto w-full max-w-md px-4 py-4 md:max-w-3xl lg:max-w-7xl lg:px-6">
        {/* Avisos fuera de la app (Web Push): se ofrece una vez dentro, no al aterrizar. */}
        <NotificacionesPush flotante />
        {children}
      </main>

      <BottomNav />
      <SentryUserSync userId={dbUserId} email={email} role={role} companyId={companyId} />
    </ExcursionCarritoWrapper>
  )
}
