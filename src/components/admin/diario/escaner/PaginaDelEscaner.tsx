import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { ScannerErrorBoundary } from '@/components/scanner/ScannerErrorBoundary'
import { Badge } from '@/components/ui/badge'
import { Tabla, type Columna } from '@/components/ui/tabla'
import { conEmpresa } from '@/lib/tenant'
import { zonaDeEmpresa } from '@/modules/empresas/hoy'
import { visitasDeHoy } from '@/modules/visitas/hoy'
import { ESTADO_DE_VISITA, type VisitaDeHoy } from '@/modules/visitas/hoy-nucleo'
import { EscanerNuevo } from './EscanerNuevo'

const MUESTRA = 8

export async function PaginaDelEscaner({ companyId, puedeConfigurar, puedeVerClientes }: { companyId: string; puedeConfigurar: boolean; puedeVerClientes: boolean }) {
  const [datos, visitas, zona] = await Promise.all([
    conEmpresa(companyId, async (tx) => ({
      sucursales: await tx.sucursal.findMany({ where: { companyId, activa: true }, orderBy: { nombre: 'asc' }, select: { id: true, nombre: true } }),
      empresa: await tx.company.findUnique({ where: { id: companyId }, select: { escanerModo: true } }),
    })).catch((e: unknown) => {
      // Sin las sucursales se puede escanear igual: solo no se elige en cuál.
      console.error('[escaner] datos', e)
      return { sucursales: [], empresa: null }
    }),
    visitasDeHoy(companyId).catch((e: unknown) => {
      console.error('[escaner] visitas de hoy', e)
      return null
    }),
    zonaDeEmpresa(companyId),
  ])
  const hora = new Intl.DateTimeFormat('es-DO', { timeZone: zona, timeStyle: 'short' })
  const columnas: Columna<VisitaDeHoy>[] = [
    { clave: 'hora', encabezado: 'Hora', celda: (v) => hora.format(v.cuando) },
    { clave: 'cliente', encabezado: 'Cliente', celda: (v) => v.cliente },
    { clave: 'servicio', encabezado: 'Servicio', celda: (v) => v.detalle },
    { clave: 'estado', encabezado: 'Estado', celda: (v) => <Badge variant={ESTADO_DE_VISITA[v.estado].tono}>{ESTADO_DE_VISITA[v.estado].texto}</Badge> },
  ]
  return (
    <ScannerErrorBoundary>
      <EscanerNuevo sucursales={datos.sucursales} modoDefault={datos.empresa?.escanerModo === 'lector' ? 'lector' : 'camara'} puedeConfigurar={puedeConfigurar} puedeVerClientes={puedeVerClientes}>
        {visitas ? (
          <Tarjeta id="visitas-de-hoy" titulo="Visitas de hoy" accion={visitas.length > MUESTRA ? <Ir href="/admin/scanner/visitas">Ver las {String(visitas.length)}</Ir> : undefined}>
            {visitas.length === 0 ? <p className="emp-mut">Todavía no hay visitas hoy.</p> : <Tabla caption="Visitas de hoy" columnas={columnas} filas={visitas.slice(0, MUESTRA)} claveDe={(v) => v.id} />}
          </Tarjeta>
        ) : null}
      </EscanerNuevo>
    </ScannerErrorBoundary>
  )
}
