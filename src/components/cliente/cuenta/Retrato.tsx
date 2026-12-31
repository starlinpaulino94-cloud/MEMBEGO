import Image from 'next/image'
import { iniciales } from '@/modules/home/portada'

/** La foto redonda de la persona; sin foto, sus iniciales, nunca una imagen de muestra. */
export function Retrato({ nombre, foto, grande }: { nombre: string; foto: string | null; grande?: boolean }) {
  return (
    <span className="cue-retrato" data-grande={grande ? '' : undefined} aria-hidden>
      {foto ? <Image src={foto} alt="" fill sizes={grande ? '74px' : '49px'} /> : iniciales(nombre)}
    </span>
  )
}
