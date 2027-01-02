import { notFound, redirect } from 'next/navigation'
import type { Accion } from '@/components/admin/diario/FormAccion'
import { Peligro } from '@/components/admin/diario/pedidos/PedidoNuevo'
import { Cabecera } from '@/components/admin/diario/piezas'
import { Confirmar } from '@/components/admin/marketing/piezas'
import { RUTA_PORTADA, tarjetaDePortada } from '@/components/admin/marketing/rutas'
import { FormularioTarjeta, type TarjetaEnEdicion } from '@/components/admin/portada/FormularioTarjeta'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { BOTONES_PORTADA } from '@/modules/home/portada'
import { diaDeInstante } from '@/modules/home/tarjetas-portada'
import { eliminarTarjeta } from '@/modules/home/tarjetas-portada-acciones'
import { destinosDeEmpresa, empresaDePortada } from '@/modules/home/tarjetas-portada-datos'
import { ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Tarjeta de portada' }

const LISTA = RUTA_PORTADA

export default async function TarjetaDePortadaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ destino?: string; ver?: string }>
}) {
  const [{ id }, { destino, ver }] = await Promise.all([params, searchParams])
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await resolveCompanyId(user)
  if (!companyId) redirect(LISTA)
  if (!(await tieneCapacidad(companyId, 'HOME_BUILDER'))) notFound()
  const empresa = await empresaDePortada(companyId)
  if (!empresa) redirect(LISTA)

  const nueva = id === 'nueva'
  const [t, destinos] = await Promise.all([
    nueva ? null : conEmpresa(companyId, (tx) => tx.tarjetaPortada.findFirst({ where: { id, companyId } })),
    destinosDeEmpresa(empresa, 'app'),
  ])
  if (!nueva && !t && ver === 'eliminar') redirect(LISTA)
  if (!nueva && !t) notFound()
  if (t && ver === 'eliminar') {
    const eliminar: Accion = async () => {
      'use server'
      const r = await eliminarTarjeta(id)
      return r.ok ? { ok: true } : { error: r.error }
    }
    return <Confirmar titulo={t.titulo} volver={tarjetaDePortada(id)} despues={LISTA} pregunta="¿Eliminar tarjeta?" dice="Sale de la portada de tus clientes. No se puede deshacer." boton="Sí, eliminar tarjeta" exito="Tarjeta eliminada." peligro accion={eliminar} />
  }

  const opciones = destinos.map((d) => ({ valor: `${d.tipo}:${d.id}`, tipo: d.tipo, nombre: d.nombre }))
  const guardado = t ? `${t.destinoTipo}:${t.destinoId}` : (destino ?? '')
  const elegido = opciones.some((o) => o.valor === guardado) ? guardado : (opciones[0]?.valor ?? '')
  const vistas = new Set<string>()
  const fotos = destinos.flatMap((d) => (d.foto && !vistas.has(d.foto) && vistas.add(d.foto) ? [{ url: d.foto, nombre: d.nombre }] : []))
  const inicial: TarjetaEnEdicion = {
    destino: elegido,
    foto: t?.foto ?? destinos.find((d) => `${d.tipo}:${d.id}` === elegido)?.foto ?? '',
    titulo: t?.titulo ?? '',
    linea: t?.linea ?? '',
    boton: BOTONES_PORTADA.find((b) => b === t?.boton) ?? 'Ver',
    letrasOscuras: t?.letrasOscuras ?? false,
    sinLetras: !!t,
    desde: diaDeInstante(t?.desde ?? null) ?? '',
    hasta: diaDeInstante(t?.hasta ?? null, true) ?? '',
  }

  return (
    <div className="emp-pantalla">
      <Cabecera titulo={t ? 'Editar tarjeta' : 'Agregar tarjeta'} volver={LISTA} />
      <FormularioTarjeta
        id={t?.id ?? null}
        inicial={inicial}
        destinos={opciones}
        fotos={fotos}
        negocio={{ nombre: empresa.name, logo: empresa.logoUrl, color: empresa.colorPrimario }}
        eliminar={
          t ? (
            <div className="emp-acciones">
              <Peligro href={tarjetaDePortada(t.id, 'eliminar')}>Eliminar tarjeta</Peligro>
            </div>
          ) : null
        }
      />
    </div>
  )
}
