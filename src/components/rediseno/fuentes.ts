import { Figtree, Gabarito } from 'next/font/google'

/**
 * Las dos letras del diseño nuevo (docs/rediseno/GUIA-DISENO.md): Gabarito para títulos, precios y botones; Figtree para leer.
 * Las dos son variables (un archivo con todos los pesos) y van con `preload: false`: el navegador solo las baja en una página que
 * las pinta. Solo las importa `AmbitoRediseno`; con el interruptor apagado nadie las descarga.
 */
export const figtree = Figtree({ subsets: ['latin'], display: 'swap', preload: false })
export const gabarito = Gabarito({ subsets: ['latin'], display: 'swap', preload: false })
