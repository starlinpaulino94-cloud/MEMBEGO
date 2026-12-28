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
 * Se usa igual que `unstable_cache`, y es la ÚNICA forma de cachear en `src/`
 * (lo vigila `tests/cache-revalidacion.test.ts`). Una diferencia: la función
 * que ve Next es la del envoltorio, igual para todas las lecturas, así que
 * `claves` tiene que ser propia de cada una. Los argumentos de la llamada
 * siguen entrando en la clave.
 *
 * UN FALLO NUNCA SE GUARDA. `leer` tiene que LANZAR cuando no pudo leer: si
 * atrapa el error y devuelve una lista vacía, esa lista se guarda como buena y
 * pisa lo que había. Con `leer` lanzando, una revalidación fallida conserva lo
 * anterior; y cuando no hay nada guardado se responde `siFalla()`, sin
 * guardarlo. Sin `siFalla`, el error llega a quien pidió la lectura.
 */
export function cacheProtegida<A extends unknown[], T>(
  leer: (...args: A) => Promise<T>,
  claves: string[],
  { siFalla, ...opciones }: { revalidate: number; tags?: string[]; siFalla?: () => T },
): (...args: A) => Promise<T> {
  return async (...args: A) => {
    let enCurso: Promise<T> | undefined
    let valor: T
    try {
      valor = await unstable_cache(
        (...a: A) => {
          enCurso = (async () => leer(...a))()
          return enCurso
        },
        claves,
        opciones,
      )(...args)
    } catch (error) {
      // La reserva es solo para un fallo de la lectura: sin `enCurso`, el error es de Next.
      if (!siFalla || !enCurso) throw error
      return siFalla()
    }
    // Solo hay `enCurso` si hubo que leer.
    if (enCurso) mantenerViva(enCurso)
    return valor
  }
}

function mantenerViva(lectura: Promise<unknown>): void {
  // El fallo de la lectura ya lo registra Next.
  const terminada = lectura.then(ignorar, ignorar)
  try {
    after(terminada)
  } catch {
    // Fuera de una petición (scripts, pruebas) no hay a quién avisar, y eso no
    // puede tumbar una lectura que ya salió bien.
  }
}

function ignorar(): void {}
