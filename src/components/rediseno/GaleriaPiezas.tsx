'use client'

import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { MoreHorizontal, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { EstadoChip, type TonoEstado } from '@/components/ui/estado-chip'
import { Input } from '@/components/ui/input'
import { Price } from '@/components/ui/price'
import { PromoBadge } from '@/components/ui/promo-badge'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { StatusBanner } from '@/components/ui/status-banner'
import { Switch } from '@/components/ui/switch'
import { Tabla, type Columna } from '@/components/ui/tabla'
import { Textarea } from '@/components/ui/textarea'
import type { SuperficieRediseno } from './AmbitoRediseno'

/**
 * Las piezas del diseño nuevo, con sus estados. Son las MISMAS que usa el resto de la app (`packages/ui`): si aquí se ven bien, en
 * las pantallas también. Todo el texto es de relleno a propósito.
 */

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-h2">{titulo}</h2>
      {children}
    </section>
  )
}

const Fila = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>

const COLORES: [nombre: string, clases: string][] = [
  ['Violeta', 'bg-primary text-primary-foreground'],
  ['Violeta suave', 'bg-secondary text-secondary-foreground'],
  ['Tinta', 'bg-foreground text-background'],
  ['Amarillo', 'bg-(--rd-amarillo) text-(--rd-amarillo-tinta)'],
  ['Verde', 'bg-success-soft text-success-ink'],
  ['Rojo', 'bg-danger-soft text-danger-ink'],
  ['Fondo', 'bg-background text-foreground border'],
  ['Tarjeta', 'bg-card text-card-foreground border'],
]

const ESTADOS: [TonoEstado, string][] = [
  ['exito', 'Lista'],
  ['aviso', 'Por aceptar'],
  ['info', 'Preparando'],
  ['peligro', 'Rechazada'],
  ['neutro', 'Terminada'],
]

interface FilaEjemplo {
  id: string
  codigo: string
  persona: string
  cantidad: number
  total: number
  estado: number
}

const FILAS: FilaEjemplo[] = Array.from({ length: 8 }, (_, i) => ({
  id: String(i),
  codigo: `Fila ${i + 1}`,
  persona: i === 2 ? 'Un nombre bastante más largo que los demás' : `Persona ${i + 1}`,
  cantidad: (i * 7) % 11,
  total: [1111.11, 98000, 450, 1234567.89, 77, 3060.5, 808, 12][i],
  estado: i % ESTADOS.length,
}))

const COLUMNAS: Columna<FilaEjemplo>[] = [
  { clave: 'codigo', encabezado: 'Código' },
  { clave: 'persona', encabezado: 'Persona' },
  { clave: 'cantidad', encabezado: 'Cantidad', tipo: 'numero', prioridad: 2 },
  { clave: 'total', encabezado: 'Total', tipo: 'dinero' },
  { clave: 'estado', encabezado: 'Estado', celda: (f) => <EstadoChip tono={ESTADOS[f.estado][0]}>{ESTADOS[f.estado][1]}</EstadoChip> },
  { clave: 'acciones', encabezado: 'Acciones', soloLector: true, celda: () => <Button size="sm" variant="secondary">Abrir</Button> },
]

const dinero = (v: number | string) => `RD$${Number(v).toLocaleString('es-DO', { minimumFractionDigits: 2 })}`

export function GaleriaPiezas({ superficie }: { superficie: SuperficieRediseno }) {
  const [chip, setChip] = useState('Todos')
  const [vista, setVista] = useState('dia')

  return (
    <div className="space-y-12 pb-16">
      <Grupo titulo="Colores">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COLORES.map(([nombre, clases]) => (
            <div key={nombre} className={`flex min-h-20 items-end rounded-xl p-3 text-small font-semibold ${clases}`}>{nombre}</div>
          ))}
        </div>
      </Grupo>

      <Grupo titulo="Letras">
        <Card>
          <CardContent className="space-y-3">
            <p className="text-h1">Título de pantalla</p>
            <p className="text-h2">Título de sección</p>
            <p className="text-h3">Título de tarjeta</p>
            <p className="text-body">Texto para leer. Así se ve un párrafo de dos líneas en el diseño nuevo, con tildes, eñes y signos: ¿listo? ¡Sí!</p>
            <p className="text-small text-muted-foreground">Texto secundario, para lo que acompaña.</p>
            <p className="text-kpi">RD$1,234,567</p>
            <Fila>
              <Price value={1234.5} original={1500} size="lg" />
              <Price value={1234.5} size="xl" />
            </Fila>
          </CardContent>
        </Card>
      </Grupo>

      <Grupo titulo="Botones">
        <Fila>
          <Button size="lg">Botón grande</Button>
          <Button size="lg" variant="secondary">Segundo botón</Button>
          <Button size="lg" variant="destructive">Quitar</Button>
        </Fila>
        <Fila>
          <Button>Normal</Button>
          <Button variant="secondary">Suave</Button>
          <Button variant="outline">Sobre el fondo</Button>
          <Button variant="ghost">Sin fondo</Button>
          <Button variant="link">Enlace</Button>
          <Button size="sm">Pequeño</Button>
          <Button size="icon" aria-label="Agregar"><Plus /></Button>
        </Fila>
        <Fila>
          <Button disabled>Deshabilitado</Button>
          <Button variant="secondary" disabled>Deshabilitado</Button>
          <Button loading>Guardando</Button>
        </Fila>
      </Grupo>

      <Grupo titulo="Campos">
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Dentro de una tarjeta</CardTitle></CardHeader>
            <CardContent className="grid gap-4">
              <Campo id="g-nombre" etiqueta="Nombre" ayuda="Texto de ayuda.">{(control) => <Input {...control} placeholder="Escribe aquí" />}</Campo>
              <Campo id="g-error" etiqueta="Con error" error="Escribe un nombre.">{(control) => <Input {...control} />}</Campo>
              <Campo id="g-nota" etiqueta="Nota" opcional>{(control) => <Textarea {...control} placeholder="Varias líneas" />}</Campo>
            </CardContent>
          </Card>
          <div className="grid content-start gap-4">
            <Campo id="g-lista" etiqueta="Lista del teléfono">
              {(control) => <SelectNativo {...control}><option>Opción uno</option><option>Opción dos</option></SelectNativo>}
            </Campo>
            <Campo id="g-menu" etiqueta="Lista propia">
              {(control) => (
                <Select defaultValue="1">
                  <SelectTrigger {...control} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="1">Opción uno</SelectItem><SelectItem value="2">Opción dos</SelectItem></SelectContent>
                </Select>
              )}
            </Campo>
            <Campo id="g-apagado" etiqueta="Deshabilitado">{(control) => <Input {...control} disabled defaultValue="No se puede cambiar" />}</Campo>
            <div className="flex min-h-11 items-center justify-between gap-4">
              <label htmlFor="g-interruptor" className="font-semibold">Interruptor</label>
              <Switch id="g-interruptor" defaultChecked />
            </div>
            <div className="flex min-h-11 items-center justify-between gap-4">
              <label htmlFor="g-interruptor-2" className="font-semibold">Interruptor apagado</label>
              <Switch id="g-interruptor-2" />
            </div>
          </div>
        </div>
      </Grupo>

      <Grupo titulo="Chips y selector">
        <Fila>
          {['Todos', 'Abiertos', 'Terminados'].map((t) => (
            <Chip key={t} activo={chip === t} onClick={() => setChip(t)}>{t}</Chip>
          ))}
        </Fila>
        <SegmentedControl
          aria-label="Período"
          value={vista}
          onValueChange={setVista}
          options={[{ value: 'dia', label: 'Día' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mes' }]}
        />
      </Grupo>

      <Grupo titulo="Etiquetas">
        <Fila>
          <PromoBadge tono="hot">-20 %</PromoBadge>
          <PromoBadge tono="premium">Miembros</PromoBadge>
          <PromoBadge tono="urgencia">Se acaba hoy</PromoBadge>
          <PromoBadge>Categoría</PromoBadge>
          <span data-slot="contador">3</span>
        </Fila>
        <Fila>
          {ESTADOS.map(([tono, texto]) => <EstadoChip key={tono} tono={tono}>{texto}</EstadoChip>)}
          <Badge>Etiqueta</Badge>
          <Badge variant="outline">Etiqueta</Badge>
        </Fila>
      </Grupo>

      <Grupo titulo="Tarjetas">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Título de la tarjeta</CardTitle>
              <CardDescription>Una frase que explica lo que hay dentro.</CardDescription>
            </CardHeader>
            <CardContent><Button variant="secondary">Una acción</Button></CardContent>
          </Card>
          <Card>
            <CardContent>
              <EmptyState title="Todavía no hay nada" description="Cuando haya algo, sale aquí." action={<Button>Crear el primero</Button>} />
            </CardContent>
          </Card>
        </div>
      </Grupo>

      <Grupo titulo="Ventanas y menús">
        <Fila>
          <Sheet>
            <SheetTrigger asChild><Button>Abrir hoja</Button></SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>Título de la hoja</SheetTitle>
                <SheetDescription>Sube desde abajo y se cierra al tocar fuera.</SheetDescription>
              </SheetHeader>
              <div className="grid gap-3 p-6 pt-2">
                <Input aria-label="Campo dentro de la hoja" placeholder="Campo dentro de la hoja" />
                <Button size="lg">Aceptar</Button>
              </div>
            </SheetContent>
          </Sheet>
          <Dialog>
            <DialogTrigger asChild><Button variant="secondary">Abrir ventana</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Título de la ventana</DialogTitle>
                <DialogDescription>Para confirmar algo importante.</DialogDescription>
              </DialogHeader>
              <DialogFooter><Button variant="secondary">Cancelar</Button><Button>Confirmar</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline"><MoreHorizontal /> Abrir menú</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuLabel>Grupo</DropdownMenuLabel>
              <DropdownMenuItem>Primera opción</DropdownMenuItem>
              <DropdownMenuItem>Segunda opción</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">Quitar</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </Fila>
        {superficie === 'panel' && (
          <nav aria-label="Muestra del menú del panel" className="grid w-[13.375rem] gap-1 rounded-2xl bg-sidebar p-2.5 text-sidebar-foreground">
            {['Elegido', 'Con pendientes', 'Otra sección'].map((t, i) => (
              <span key={t} aria-current={i === 0 ? 'page' : undefined} className="flex min-h-[2.375rem] items-center justify-between rounded-xl px-3 font-semibold aria-[current]:bg-sidebar-selected aria-[current]:text-sidebar-selected-foreground">
                {t}
                {i === 1 && <span data-slot="contador">1</span>}
              </span>
            ))}
          </nav>
        )}
      </Grupo>

      <Grupo titulo="Avisos">
        <div className="grid gap-3 lg:grid-cols-2">
          <StatusBanner variant="info" title="Información">Una frase con el detalle.</StatusBanner>
          <StatusBanner variant="success" title="Salió bien">Una frase con el detalle.</StatusBanner>
          <StatusBanner variant="warning" title="Atención">Una frase con el detalle.</StatusBanner>
          <StatusBanner variant="destructive" title="No se pudo">Una frase con lo que se puede hacer.</StatusBanner>
        </div>
        <Fila>
          <Button variant="secondary" onClick={() => toast.success('Guardado')}>Aviso que se va</Button>
          <Button variant="secondary" onClick={() => toast.error('No se pudo guardar')}>Aviso de error</Button>
        </Fila>
      </Grupo>

      <Grupo titulo="Tabla">
        <Tabla caption="Tabla de muestra" columnas={COLUMNAS} filas={FILAS} claveDe={(f) => f.id} formato={{ dinero }} pie="8 filas" />
      </Grupo>
    </div>
  )
}
