export interface Mensaje {
  readonly id: string
  readonly cuerpo: string
  readonly mio: boolean
}

/** La conversación de la demo: lo suyo a la izquierda, lo mío a la derecha. Quién habla se dice también a quien no lo ve. */
export function Burbujas({ mensajes }: { mensajes: readonly Mensaje[] }) {
  if (mensajes.length === 0) return null
  return (
    <span className="cue-mensajes">
      {mensajes.map((m) => (
        <span key={m.id} data-mio={m.mio ? '' : undefined}>
          <span className="sr-only">{m.mio ? 'Tú: ' : 'Soporte: '}</span>
          {m.cuerpo}
        </span>
      ))}
    </span>
  )
}
