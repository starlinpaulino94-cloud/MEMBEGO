import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { CIFRAS_RESUMEN, hayPreferencias, resolverCifras, type PreferenciasReportes } from '@/modules/reportes/preferencias'
import { alternarCifraResumen, moverCifraResumen, restablecerCifrasResumen } from '@/modules/reportes/preferenciasActions'
import { Cabecera } from '../diario/piezas'

export const NOMBRE_DE_CIFRA: Record<string, string> = { ingresosCaja: 'Ingresos de caja', cobrosMembresias: 'Cobros de membresías', ventas: 'Operaciones', entregas: 'Entregas sin cobro', clientesNuevos: 'Clientes nuevos' }

/** «Elegir qué cifras ves»: es de cada persona, no del negocio. */
export function Cifras({ pref, verFinancieros, volver }: { pref: PreferenciasReportes; verFinancieros: boolean; volver: string }) {
  const visibles = resolverCifras(pref, { verFinancieros })
  const claves = visibles.map((c) => c.clave)
  const filas = [...visibles, ...CIFRAS_RESUMEN.filter((c) => (verFinancieros || !c.financiera) && !claves.includes(c.clave))]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Elegir qué cifras ves" volver={volver}>
        {hayPreferencias(pref) ? (
          <form action={restablecerCifrasResumen}>
            <Button type="submit" variant="secondary">
              Volver a las cifras de fábrica
            </Button>
          </form>
        ) : null}
      </Cabecera>
      <Tarjeta>
        <ul>
          {filas.map((c, i) => {
            const nombre = NOMBRE_DE_CIFRA[c.clave] ?? c.label
            const puesta = claves.includes(c.clave)
            return (
              <li key={c.clave} className="emp-li">
                <span>{nombre}</span>
                <span className="emp-acciones">
                  {puesta && i > 0 ? (
                    <form action={moverCifraResumen}>
                      <input type="hidden" name="clave" value={c.clave} />
                      <input type="hidden" name="direccion" value="arriba" />
                      <Button type="submit" variant="link" aria-label={`Subir ${nombre}`}>
                        Subir
                      </Button>
                    </form>
                  ) : null}
                  <form action={alternarCifraResumen}>
                    <input type="hidden" name="clave" value={c.clave} />
                    <input type="hidden" name="visible" value={puesta ? '0' : '1'} />
                    <Switch type="submit" checked={puesta} disabled={puesta && visibles.length === 1} aria-label={nombre} />
                  </form>
                </span>
              </li>
            )
          })}
        </ul>
      </Tarjeta>
      <p className="emp-mut">Tiene que quedar al menos una cifra. Es tu vista: los demás no la ven cambiar.</p>
    </div>
  )
}
