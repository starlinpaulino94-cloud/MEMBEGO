import type { ReactNode } from 'react'
import { figtree, gabarito } from './fuentes'
import './rediseno.css'

export type SuperficieRediseno = 'cliente' | 'panel'

/**
 * Enciende el diseño nuevo para la página que lo contiene. Es la ÚNICA puerta: `rediseno.css` y las letras solo se importan aquí,
 * y todas sus reglas cuelgan de `:root:has([data-rediseno])`. Sin este componente en la página no cambia nada.
 *
 * `cliente`: fondo blanco, tarjetas grises y siempre claro. `panel`: fondo gris, tarjetas blancas, claro u oscuro.
 *
 * Las letras se declaran en `:root` y no en el `<div>` porque los menús, diálogos y avisos se pintan en un portal, fuera de él.
 *
 * Quien lo use debe preguntar antes `redisenoEncendido(correo)` (`src/modules/rediseno/interruptor.ts`).
 */
export function AmbitoRediseno({ superficie, children }: { superficie: SuperficieRediseno; children: ReactNode }) {
  const letras = `:root{--rd-letra-texto:${figtree.style.fontFamily};--rd-letra-titulo:${gabarito.style.fontFamily}}`
  return (
    <div data-rediseno={superficie}>
      <style dangerouslySetInnerHTML={{ __html: letras }} />
      {children}
    </div>
  )
}
