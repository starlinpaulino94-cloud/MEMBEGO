/**
 * `server-only` lanza al importarse fuera de un componente de servidor de Next.
 * Las pruebas corren con `tsx --test` (Node): se deja el paquete ya «cargado» y
 * vacío en la caché de módulos. Se importa ANTES que el código que lo arrastra.
 */
const ruta: string = require.resolve('server-only')
require.cache[ruta] = { id: ruta, filename: ruta, loaded: true, exports: {}, children: [], paths: [] } as unknown as NodeJS.Module
