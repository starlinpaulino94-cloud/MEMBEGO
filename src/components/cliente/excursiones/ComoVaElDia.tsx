/** «Cómo va el día» de la demo. La app solo lo sabe de los combos: cada actividad con su hora. */
export function ComoVaElDia({ pasos }: { pasos: readonly { readonly id: string; readonly cuando: string | null; readonly que: string }[] }) {
  return (
    <>
      <h2 className="des-sec">Cómo va el día</h2>
      <ol className="des-c exc-pasos">
        {pasos.map((p) => (
          <li key={p.id}>
            <b>{p.cuando}</b>
            <span className="des-x">{p.que}</span>
          </li>
        ))}
      </ol>
    </>
  )
}
