/**
 * LOS CINCO DESTINOS DEL CLIENTE — una sola fuente (contrato Stitch S01).
 *
 * Inicio · Marketplace · Mi QR · Mis negocios · Menú, siempre los mismos y en el mismo orden
 * para todas las empresas y en todos los tamaños de pantalla. La disponibilidad por
 * empresa o capacidad se decide DENTRO de esas pantallas (Menú y la página de cada
 * negocio filtran lo suyo), nunca cambiando los destinos: la barra de la app no puede
 * significar cosas distintas según el negocio en el que estés.
 *
 * Dos destinos separan lo de todos de lo propio: en el MARKETPLACE está lo que cualquiera
 * puede obtener; en MIS NEGOCIOS, lo de cada empresa que sigues o donde eres cliente.
 * «Cuenta» vive dentro de Menú.
 *
 * El dock móvil (`BottomNav`) y la fila de pestañas de escritorio
 * (`TabsEscritorio`) leen esta lista, para que no puedan separarse.
 */

export interface DestinoCliente {
  readonly href: string
  readonly label: string
  /** Prefijos extra que también marcan este destino como activo. */
  readonly match?: readonly string[]
}

export const DESTINOS_CLIENTE: readonly DestinoCliente[] = [
  { href: '/cliente/inicio', label: 'Inicio' },
  {
    // Entra por las ofertas. Sin `ver`, `/cliente/explorar` sigue mostrando los negocios, que es
    // lo que esperan los enlaces «Explorar empresas» de toda la app y las notificaciones ya enviadas.
    href: '/cliente/explorar?ver=ofertas',
    label: 'Marketplace',
    match: ['/cliente/explorar', '/cliente/promociones', '/cliente/ofertas', '/cliente/oferta', '/cliente/cerca'],
  },
  {
    href: '/cliente/qr',
    label: 'Mi QR',
    match: ['/membresia', '/mis-membresias', '/cliente/mis-promociones'],
  },
  { href: '/cliente/empresas', label: 'Mis negocios' },
  {
    href: '/cliente/menu',
    label: 'Menú',
    match: [
      '/cliente/perfil',
      '/cliente/pagos',
      '/cliente/tarjetas',
      '/cliente/historial',
      '/cliente/ayuda',
      '/cliente/vehiculos',
      '/cliente/intereses',
    ],
  },
]

/** Una ruta activa el destino si es él o cuelga de él (o de sus prefijos). La consulta del `href` no cuenta. */
export function esDestinoActivo(pathname: string, destino: DestinoCliente): boolean {
  const bajo = (base: string) => pathname === base || pathname.startsWith(base + '/')
  return bajo(destino.href.split('?')[0]!) || (destino.match ?? []).some(bajo)
}
