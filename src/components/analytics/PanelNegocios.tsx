import Link from 'next/link'
import type { PanelPlataforma } from '@/modules/riesgo/panel-plataforma'
import { SectionHeader } from '@/components/ui/section-header'
import { Tabla } from '@/components/ui/tabla'

const num = (n: number) => new Intl.NumberFormat('es-DO').format(n)

function Cifra({ titulo, valor, nota }: { titulo: string; valor: number; nota: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 print:border-black print:p-2">
      <p className="text-overline">{titulo}</p>
      <p className="mt-1.5 text-h2 tabular-nums text-foreground">{num(valor)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{nota}</p>
    </div>
  )
}

export function PanelNegocios({ panel }: { panel: PanelPlataforma }) {
  const semanas = panel.pedidosPorSemana
  return (
    <section className="space-y-4">
      <SectionHeader
        title="Negocios: tamaño y retención"
        description="Foto de hoy, no depende del periodo elegido. Sin empresas de práctica."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 print:grid-cols-3 print:gap-2">
        <Cifra titulo="Negocios publicados" valor={panel.negociosPublicados} nota="Activos y visibles para los clientes" />
        <Cifra titulo="Productos publicados" valor={panel.productosPublicados} nota="Productos y servicios de esos negocios" />
        <Cifra
          titulo="Pedidos completados, 7 días"
          valor={semanas[3]!}
          nota={`Las tres semanas anteriores: ${semanas.slice(0, 3).reverse().map(num).join(' · ')}`}
        />
      </div>
      <Tabla
        caption="Retención y tamaño por negocio"
        claveDe={(n) => n.id}
        filas={panel.negocios}
        formato={{ numero: num }}
        columnas={[
          {
            clave: 'nombre',
            encabezado: 'Negocio',
            celda: (n) => (
              <div>
                <Link href={`/superadmin/empresas/${n.id}`} className="font-medium text-foreground underline-offset-2 hover:underline">
                  {n.nombre}
                </Link>
                <p className="text-caption">
                  Este mes: {num(n.renovacionesMes)} {n.renovacionesMes === 1 ? 'renovación' : 'renovaciones'} · {num(n.visitasMes)}{' '}
                  {n.visitasMes === 1 ? 'visita' : 'visitas'}
                  {!n.publicado && ' · No publicado'}
                </p>
              </div>
            ),
          },
          { clave: 'activas', encabezado: 'Activas', tipo: 'numero', valor: (n) => n.activas },
          { clave: 'porVencer7', encabezado: 'Vencen 7 d', tipo: 'numero', valor: (n) => n.porVencer7, prioridad: 2 },
          { clave: 'sinRenovar', encabezado: 'Sin renovar', tipo: 'numero', valor: (n) => n.sinRenovar },
          { clave: 'productos', encabezado: 'Productos', tipo: 'numero', valor: (n) => n.productos, prioridad: 2 },
          { clave: 'pedidos7', encabezado: 'Pedidos 7 d', tipo: 'numero', valor: (n) => n.pedidos7 },
        ]}
      />
      <p className="text-caption">«Sin renovar»: personas cuya membresía venció en los últimos 90 días y no tienen otra vigente.</p>
    </section>
  )
}
