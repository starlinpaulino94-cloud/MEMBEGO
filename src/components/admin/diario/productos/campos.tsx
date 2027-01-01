import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ETIQUETA_CAPACIDAD } from '@/modules/catalog/formato'

/** Los campos que comparten «Agregar producto», «Editar producto» y «Variante». Sin estado: sirven en el servidor y en el navegador. */

export function Campo({ etiqueta, nombre, nota, ...resto }: { etiqueta: string; nombre: string; nota?: React.ReactNode } & Omit<React.ComponentProps<'input'>, 'name'>) {
  return (
    <label className="emp-fl">
      {etiqueta}
      <Input name={nombre} autoComplete="off" {...resto} />
      {nota ? <small>{nota}</small> : null}
    </label>
  )
}

export const CampoDinero = (p: React.ComponentProps<typeof Campo>) => <Campo type="number" inputMode="decimal" min="0" step="0.01" {...p} />

export const CAPACIDADES = Object.entries(ETIQUETA_CAPACIDAD).map(([clave, texto]) => [clave, clave === 'requiresRedemption' ? 'Se canjea con QR o voucher' : texto] as const)

export function Opciones({ valores }: { valores: Readonly<Record<string, boolean>> }) {
  return (
    <div>
      {CAPACIDADES.map(([clave, texto]) => (
        <label key={clave} className="emp-li emp-interruptor">
          <span>{texto}</span>
          <Switch name={clave} defaultChecked={valores[clave]} />
        </label>
      ))}
    </div>
  )
}

export const CLASES = [
  ['PHYSICAL_PRODUCT', 'Producto', 'Se entrega, se recoge o se come allí'],
  ['SERVICE', 'Servicio', 'Se reserva con hora'],
] as const

export const simboloDe = (moneda: string) => (moneda === 'DOP' ? 'RD$' : moneda)
