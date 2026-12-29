'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { guardarRediseno } from '@/modules/rediseno/acciones'
import { leerCuentas, normalizarCorreo, type ConfigRediseno, type ModoRediseno } from '@/modules/rediseno/config'

const OPCIONES: { modo: ModoRediseno; titulo: string; detalle: string }[] = [
  { modo: 'apagado', titulo: 'Nadie', detalle: 'Todo se ve como siempre.' },
  { modo: 'cuentas', titulo: 'Solo estas cuentas', detalle: 'Lo ven las personas de la lista. Sirve para probar.' },
  { modo: 'todos', titulo: 'Todos', detalle: 'Lo ve cualquiera que entre, con cuenta o sin ella.' },
]

/** Los tres modos del interruptor y la lista de cuentas. La lista se conserva aunque se apague. */
export function InterruptorRediseno({ inicial, miCorreo }: { inicial: ConfigRediseno; miCorreo: string }) {
  const [modo, setModo] = useState(inicial.modo)
  const [cuentas, setCuentas] = useState(inicial.cuentas.join('\n'))
  const loVe = (m: ModoRediseno, lista: string[]) => m === 'todos' || (m === 'cuentas' && lista.includes(normalizarCorreo(miCorreo)))
  /** Si la propia cuenta lo ve con lo GUARDADO: solo entonces existe la página de piezas para ella. */
  const [yoLoVeo, setYoLoVeo] = useState(loVe(inicial.modo, inicial.cuentas))
  const [error, setError] = useState<string>()
  const [guardando, empezar] = useTransition()

  const guardar = () =>
    empezar(async () => {
      const r = await guardarRediseno({ modo, cuentas })
      setError(r.error)
      if (r.error) return
      setYoLoVeo(loVe(modo, leerCuentas(cuentas).cuentas))
      toast.success(modo === 'apagado' ? 'Diseño nuevo apagado.' : 'Guardado. Ya lo ven las personas que elegiste.')
    })

  return (
    <Card>
      <CardContent className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-h4">Quién ve el diseño nuevo</legend>
          {OPCIONES.map((o) => (
            <label key={o.modo} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border p-4 has-checked:border-primary has-checked:bg-primary/5">
              <input type="radio" name="modo" value={o.modo} checked={modo === o.modo} onChange={() => setModo(o.modo)} className="mt-1 size-4 accent-primary" />
              <span>
                <span className="block font-semibold">{o.titulo}</span>
                <span className="block text-small text-muted-foreground">{o.detalle}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {modo === 'cuentas' && (
          <Campo id="cuentas" etiqueta="Correos" ayuda={`Uno por línea. Tu cuenta es ${miCorreo}.`}>
            {(control) => <Textarea {...control} rows={4} value={cuentas} onChange={(e) => setCuentas(e.target.value)} spellCheck={false} autoCapitalize="none" />}
          </Campo>
        )}

        {error && <p role="alert" className="text-small font-medium text-destructive">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={guardar} loading={guardando}>Guardar</Button>
          {yoLoVeo && (
            <Button size="lg" variant="outline" asChild>
              <Link href="/superadmin/rediseno/piezas">Ver las piezas nuevas</Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
