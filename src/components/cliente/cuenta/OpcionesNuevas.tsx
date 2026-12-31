import { SigueMirando } from '@/components/cliente/carrito/pagar/SigueMirando'
import { cuantos, opcionesVisibles, textoDePuntos, type Opcion } from '@/modules/cliente/cuenta-nucleo'
import type { PistasDeOpciones } from '@/modules/cliente/cuenta-nueva'
import { Lista, Pantalla } from './piezas'

function nota(pista: Opcion['pista'], p: PistasDeOpciones): string | null {
  if (pista === 'puntos') return textoDePuntos(p.puntos)
  if (pista === 'cupones') return p.cupones > 0 ? cuantos(p.cupones, 'disponible', 'disponibles') : null
  if (pista === 'regalos') return p.regalos === 0 ? null : p.regalos === 1 ? 'Tienes uno por aceptar' : `Tienes ${p.regalos} por aceptar`
  if (pista === 'visitas') return p.visitas === 0 ? null : p.visitas === 1 ? 'Una compra por confirmar' : `${p.visitas} compras por confirmar`
  return null
}

export function OpcionesNuevas({ ocultas, sinIdentidad, pistas, quien }: { ocultas: readonly string[]; sinIdentidad: boolean; pistas: PistasDeOpciones; quien: string }) {
  return (
    <Pantalla clave="opciones" titulo="Todas mis opciones" volver="/cliente/menu" despues={<SigueMirando titulo="Para ti" quien={quien} comprados={[]} />}>
      {opcionesVisibles(ocultas, sinIdentidad ? ['/cliente/identidad'] : []).map((g) => (
        <section key={g.titulo} className="cue-grupo" aria-label={g.titulo}>
          <h2 className="des-sec">{g.titulo}</h2>
          <Lista filas={g.filas.map((f) => ({ href: f.href, titulo: f.titulo, nota: nota(f.pista, pistas) }))} />
        </section>
      ))}
    </Pantalla>
  )
}
