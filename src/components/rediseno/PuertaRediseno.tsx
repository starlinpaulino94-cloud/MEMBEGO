'use client'

import dynamic from 'next/dynamic'

/**
 * `AmbitoRediseno` para una pantalla que HOY tiene otro diseño (el portal del cliente). Se carga aparte, y su hoja de estilos con él:
 * con el interruptor apagado la persona no la descarga. Importarlo directo, o con `await import()` en el servidor, no sirve: Next mete
 * igual sus estilos en la página.
 */
export const PuertaRediseno = dynamic(() => import('./AmbitoRediseno').then((m) => m.AmbitoRediseno))
