import { imagenOgDePromocion } from '@/lib/share/og-promocion'

// Vista previa del panel · «Vista previa al compartir».
//
// La tarjeta real la sirve `../opengraph-image.tsx`, pero Next le pone a esa URL
// un sufijo (`opengraph-image-186ocb`) que solo conoce la metadata de la página:
// pedirla sin sufijo da 404, y el panel mostraba la imagen rota. Esta ruta
// entrega LA MISMA tarjeta (misma función) en una URL estable.
//
// Sin caché: es para quien edita, y debe verse al instante lo que acaba de
// cambiar (título, imagen, descuento). A WhatsApp/Facebook no les sirve esta
// ruta: ellos leen la URL que anuncia la metadata.
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const { clave } = await params
  const respuesta = await imagenOgDePromocion(clave)
  respuesta.headers.set('Cache-Control', 'private, no-store')
  return respuesta
}
