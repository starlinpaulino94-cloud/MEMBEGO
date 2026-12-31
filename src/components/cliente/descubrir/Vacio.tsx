import Link from 'next/link'

/** Una pantalla sin nada que mostrar: el título y una salida.
 * Vive sola: las pantallas del navegador que la piden no deben arrastrar «Explorar» entera. */
export function Vacio({ texto, href, accion }: { texto: string; href?: string; accion?: string }) {
  return (
    <div className="ini-vacio">
      <h2 className="des-sec">{texto}</h2>
      {href ? (
        <Link href={href} className="ini-pill">
          {accion}
        </Link>
      ) : null}
    </div>
  )
}
