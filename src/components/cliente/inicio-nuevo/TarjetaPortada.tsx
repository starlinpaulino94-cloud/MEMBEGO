import Image from 'next/image'
import Link from 'next/link'
import { COLOR_SEGURO, iniciales, type TarjetaPortadaVista } from '@/modules/home/portada'

export type DatosDeTarjeta = Pick<TarjetaPortadaVista, 'foto' | 'titulo' | 'linea' | 'boton' | 'negocio' | 'logo' | 'letrasOscuras' | 'colorNegocio'>

/** El cuadrito del negocio: su logo, o sus iniciales sobre su color. */
export function Avatar({ nombre, logo, color }: { nombre: string; logo: string | null; color?: string | null }) {
  return (
    <span className="ini-av" aria-hidden style={color && COLOR_SEGURO.test(color) ? { background: color } : undefined}>
      {logo ? <Image src={logo} alt="" width={38} height={38} /> : iniciales(nombre)}
    </span>
  )
}

/**
 * LA TARJETA DE PORTADA, tal como la ve el cliente: foto completa sin letras, título arriba y abajo el logo, el negocio, una línea y el
 * botón. La misma pieza pinta el carrusel del Inicio y la vista previa del formulario de la empresa (con `href` = enlace; sin él, no).
 */
export function TarjetaPortada({ t, href, prioridad }: { t: DatosDeTarjeta; href?: string; prioridad?: boolean }) {
  const local = /^(blob|data):/.test(t.foto)
  const contenido = (
    <>
      {t.foto ? <Image src={t.foto} alt="" fill sizes="(min-width: 1024px) 23rem, 90vw" priority={prioridad} unoptimized={local} /> : null}
      <h3 className="ini-hc-titulo">{t.titulo}</h3>
      <span className="ini-pie">
        <Avatar nombre={t.negocio} logo={t.logo} color={t.colorNegocio} />
        <span className="ini-pie-texto">
          <b>{t.negocio}</b>
          <span>{t.linea}</span>
        </span>
        <span className={t.letrasOscuras ? 'ini-pill' : 'ini-pill ini-blanca'}>{t.boton}</span>
      </span>
    </>
  )
  const clase = t.letrasOscuras ? 'ini-hc ini-clara' : 'ini-hc'
  return href ? (
    <Link href={href} className={clase} data-testid="tarjeta-portada">
      {contenido}
    </Link>
  ) : (
    <div className={clase} data-testid="tarjeta-portada">
      {contenido}
    </div>
  )
}
