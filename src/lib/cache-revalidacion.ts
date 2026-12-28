import { unstable_cache } from 'next/cache'
import { after } from 'next/server'

/**
 * `unstable_cache` QUE NO SE QUEDA A MEDIAS EN SEGUNDO PLANO.
 *
 * Con la entrada vencida, Next devuelve lo anterior y revalida aparte. Para que
 * la plataforma espere esa revalidación, Next entrega a `waitUntil` las que
 * haya pendientes UNA sola vez: cuando la cáscara de la página está lista (en
 * la navegación dentro de la app, ni eso). Una lectura que ocurre después —todo
 * lo que se pinta detrás de un `loading.tsx` o de un `Suspense`— arranca una
 * revalidación que nadie espera: al terminar de responder, Vercel puede
 * congelar la función con una transacción abierta, y cuando la despierta para
 * otra petición Prisma la encuentra vencida (`P2028`, «55381 ms passed» en una
 * consulta de milisegundos).
 *
 * `after()` con la promesa la registra en `waitUntil` en el momento en que
 * nace. La respuesta no espera nada más; solo la función sigue viva.
 *
 * `claves` tiene que identificar la lectura: el envoltorio es el mismo texto
 * para todas, así que la función ya no las distingue en la clave de caché.
 */
export async function leerConCacheProtegida<T>(
  leer: () => Promise<T>,
  claves: string[],
  opciones: { revalidate: number; tags: string[] },
): Promise<T> {
  let enCurso: Promise<T> | undefined
  const valor = await unstable_cache(
    () => {
      enCurso = leer()
      return enCurso
    },
    claves,
    opciones,
  )()
  // Solo hay `enCurso` si hubo que leer. El fallo ya lo registra Next.
  if (enCurso) after(enCurso.then(ignorar, ignorar))
  return valor
}

function ignorar(): void {}
