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
  /** Rutas que lo activan solo tal cual, sin lo que cuelga de ellas. */
  readonly exactas?: readonly string[]
  /** Rutas de las que lo activa solo lo que cuelga, no ellas mismas. */
  readonly hijasDe?: readonly string[]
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
      '/cliente/historial',
      '/cliente/ayuda',
      '/cliente/vehiculos',
      '/cliente/intereses',
    ],
  },
]

/**
 * LOS CINCO DEL DISEÑO NUEVO (decisión 1, aprobada el 29-12-2026): Inicio · Explorar · Mi QR · Carrito · Cuenta. Solo se usan con el
 * interruptor encendido (`MarcoCliente`). Las rutas son las mismas de arriba:
 *  · «Explorar» es el Marketplace con otro nombre, y se enciende también al mirar la página de un negocio.
 *  · «Cuenta» es el Menú: conserva todas sus filas y lleva «Mis negocios» de primera, que ya no está en la barra.
 *  · «Carrito» baja del encabezado.
 */
export const DESTINOS_CLIENTE_NUEVO: readonly DestinoCliente[] = [
  { href: '/cliente/inicio', label: 'Inicio' },
  {
    // Fase 3: «Explorar» abre la portada de la demo (buscador, categorías y negocios), no la lista de ofertas.
    href: '/cliente/explorar',
    label: 'Explorar',
    match: [
      '/cliente/explorar',
      '/cliente/buscar',
      '/cliente/promociones',
      '/cliente/ofertas',
      '/cliente/oferta',
      '/cliente/cerca',
      '/cliente/campanas',
      '/cliente/excursiones',
      '/cliente/planes',
      '/cliente/ofertas-membego',
      '/cliente/membresias-membego',
    ],
    hijasDe: ['/cliente/empresas'],
  },
  { href: '/cliente/qr', label: 'Mi QR' },
  { href: '/cliente/carrito', label: 'Carrito' },
  {
    href: '/cliente/menu',
    label: 'Cuenta',
    match: [
      // En el diseño nuevo se llega desde la cuenta: «Mi QR» es solo su pantalla.
      '/membresia',
      '/mis-membresias',
      '/cliente/mis-promociones',
      '/cliente/perfil',
      '/cliente/ajustes',
      '/cliente/identidad',
      '/cliente/pagos',
      '/cliente/guardados',
      '/cliente/pedidos',
      '/cliente/compras',
      '/cliente/historial',
      '/cliente/visitas',
      '/cliente/citas',
      '/cliente/mis-excursiones',
      '/cliente/vehiculos',
      '/cliente/regalos',
      '/cliente/bonos',
      '/cliente/cupones',
      '/cliente/fidelizacion',
      '/cliente/ruleta',
      '/cliente/invita-y-gana',
      '/cliente/referidos',
      '/cliente/intereses',
      '/cliente/ayuda',
      '/cliente/novedades',
      '/cliente/avisos',
    ],
    exactas: ['/cliente/empresas'],
  },
]

/** Una ruta activa el destino si es él o cuelga de él (o de sus prefijos). La consulta del `href` no cuenta. */
export function esDestinoActivo(pathname: string, destino: DestinoCliente): boolean {
  const bajo = (base: string) => pathname === base || pathname.startsWith(base + '/')
  return (
    bajo(destino.href.split('?')[0]!) ||
    (destino.match ?? []).some(bajo) ||
    (destino.exactas ?? []).includes(pathname) ||
    (destino.hijasDe ?? []).some((base) => pathname.startsWith(base + '/'))
  )
}
