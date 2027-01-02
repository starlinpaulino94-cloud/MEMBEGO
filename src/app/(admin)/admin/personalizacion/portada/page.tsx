import { notFound } from 'next/navigation'
import { SinEmpresaActiva } from '@/components/admin/SinEmpresaActiva'
import { Avatar, Cabecera, FilaDeLista, SinNada } from '@/components/admin/diario/piezas'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { tarjetaDePortada } from '@/components/admin/marketing/rutas'
import { ListaTarjetas } from '@/components/admin/portada/ListaTarjetas'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { bannersAMedida } from '@/modules/home/banners-medida'
import { MAX_TARJETAS_POR_EMPRESA, tarjetaVigente } from '@/modules/home/tarjetas-portada'
import { destinosDeEmpresa, empresaDePortada } from '@/modules/home/tarjetas-portada-datos'
import { ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Tarjetas de portada' }

export default async function PortadaPage() {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await resolveCompanyId(user)
  if (!companyId) return <SinEmpresaActiva seccion="la portada de tus clientes" />
  if (!(await tieneCapacidad(companyId, 'HOME_BUILDER'))) notFound()

  const [empresa, tarjetas, banners] = await Promise.all([
    empresaDePortada(companyId),
    conEmpresa(companyId, (tx) => tx.tarjetaPortada.findMany({ where: { companyId }, orderBy: [{ orden: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }] })),
    bannersAMedida(companyId),
  ])
  if (!empresa) {
    return (
      <div className="emp-pantalla">
        <Cabecera titulo="Tarjetas de portada" />
        <Tarjeta>
          <SinNada>Publica tu negocio en el marketplace para armar su portada.</SinNada>
        </Tarjeta>
      </div>
    )
  }
  const destinos = await destinosDeEmpresa(empresa, 'app')
  const ahora = new Date()
  const filas = tarjetas.map((t) => ({
    id: t.id,
    titulo: t.titulo,
    linea: t.linea,
    foto: t.foto,
    activa: t.activa,
    aviso: !destinos.some((d) => d.tipo === t.destinoTipo && d.id === t.destinoId)
      ? 'No sale: a donde lleva ya no está publicado'
      : t.activa && !tarjetaVigente(t, ahora)
        ? 'No sale: está fuera de sus fechas'
        : null,
  }))

  // Lo que hoy tiene letras en la imagen no va a la portada nueva hasta que tenga una foto sin ellas.
  const conTarjeta = new Set(tarjetas.map((t) => `${t.destinoTipo}:${t.destinoId}`))
  const sinFoto = [
    ...destinos
      .filter((d) => d.tipo === 'PROMOCION' && !conTarjeta.has(`PROMOCION:${d.id}`))
      .map((d) => ({ clave: `PROMOCION:${d.id}`, titulo: d.nombre, imagen: d.imagen, href: `/admin/personalizacion/portada/nueva?destino=PROMOCION:${d.id}` })),
    ...banners.publicados
      .filter((b) => b.hero && !b.hero.portada?.foto)
      .map((b) => ({ clave: `banner-${b.indice}`, titulo: b.titulo || 'Banner del inicio', imagen: b.imagen, href: '/admin/personalizacion/portada/nueva' })),
  ]

  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Tarjetas de portada">
        {filas.length < MAX_TARJETAS_POR_EMPRESA ? (
          <Ir href={tarjetaDePortada('nueva')} variante="default">
            Agregar tarjeta
          </Ir>
        ) : null}
      </Cabecera>
      <Tarjeta>
        <p className="emp-mut">Son las fotos grandes con las que abre el Inicio del cliente.</p>
        <ListaTarjetas filas={filas} />
      </Tarjeta>
      {sinFoto.length > 0 ? (
        <Tarjeta id="portada-sin-foto" titulo="Necesitan una foto sin letras">
          <p className="emp-mut">Su imagen ya trae texto, así que no salen en la portada. Sube una foto sin letras para cada una.</p>
          <ul>
            {sinFoto.map((s) => (
              <FilaDeLista
                key={s.clave}
                delante={s.imagen ? <FotoProducto src={s.imagen} nombre="" sizes="49px" className="emp-mini" /> : <Avatar nombre={s.titulo} />}
                titulo={s.titulo}
                acciones={
                  <Ir href={s.href} etiqueta={`Poner foto a ${s.titulo}`}>
                    Poner foto
                  </Ir>
                }
              />
            ))}
          </ul>
        </Tarjeta>
      ) : null}
    </div>
  )
}
