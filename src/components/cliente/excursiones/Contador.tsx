'use client'

/** El contador de la demo: «Adultos», su precio y los botones de quitar y poner. */
export function Contador({ de, nota, valor, minimo, maximo, alCambiar }: { de: string; nota: string; valor: number; minimo: number; maximo: number; alCambiar: (n: number) => void }) {
  return (
    <div className="exc-contador" role="group" aria-label={de}>
      <span className="des-x">
        <b>{de}</b>
        <span className="ini-mut">{nota}</span>
      </span>
      <span className="exc-cant">
        <button type="button" aria-label={`Quitar de ${de}`} disabled={valor <= minimo} onClick={() => alCambiar(valor - 1)}>
          −
        </button>
        <output aria-live="polite">{valor}</output>
        <button type="button" aria-label={`Sumar a ${de}`} disabled={valor >= maximo} onClick={() => alCambiar(valor + 1)}>
          +
        </button>
      </span>
    </div>
  )
}
