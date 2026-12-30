import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'

/** La fila gris con foto de la demo: imagen, título, una línea apagada y la flecha. */
export function FotoFila({ foto, titulo, linea, href }: { foto: string | null; titulo: string; linea: string; href: string }) {
  return (
    <Link href={href} className="des-c des-plan">
      <Foto src={foto} nombre={titulo} sizes="3.125rem" className="des-mini" />
      <span className="des-x">
        <b>{titulo}</b>
        <span className="ini-mut">{linea}</span>
      </span>
      <ChevronRight className="des-flecha" aria-hidden />
    </Link>
  )
}
