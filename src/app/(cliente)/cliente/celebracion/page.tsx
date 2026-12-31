import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { consumirCelebracionDePersona } from '@/modules/bienvenida-registro/servicio'
import { conEmpresaOTodas } from '@/lib/tenant'
import { fechaCorta } from '@/modules/membresia/pantalla-nueva'
import { ConfettiCelebration } from '@/components/growth/ConfettiCelebration'
import { SinEmpresaTodavia } from '@/components/cliente/SinEmpresaTodavia'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { BienvenidaNueva } from '@/components/cliente/ganado/BienvenidaNueva'
import { sinEmpresa } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Pantalla de celebración con confeti.
 *
 * - Sin parámetros: es la del REGISTRO. Muestra el beneficio de bienvenida
 *   entregado al registrarse y se consume al abrirla (una sola vez: recargar,
 *   volver o abrirla desde otro dispositivo ya no la muestra). Si no hay nada
 *   pendiente, no se festeja: se va al inicio.
 * - `?origen=regalo`: la de aceptar un regalo (comportamiento anterior).
 */
export default async function CelebracionPage({
  searchParams,
}: {
  searchParams: Promise<{ origen?: string }>
}) {
  const { origen } = await searchParams
  const user = await requireRole('CLIENTE')
  const clienteId = user.metadata.clienteId

  if (origen !== 'regalo') {
    // Por PERSONA, no por la ficha de la sesión: el regalo de bienvenida de la
    // plataforma vive en la ficha del negocio dueño de la promoción, y una
    // cuenta general recién abierta no tiene ficha activa todavía.
    const decision = await consumirCelebracionDePersona(user.supabaseId)
    if (decision.mostrar) {
      if (await redisenoEncendido(user.email)) {
        const { compraId } = decision
        const regalo = compraId
          ? await sinEmpresa('bienvenida: la foto y el negocio del regalo recién entregado', (tx) =>
              tx.productoCompra.findUnique({ where: { id: compraId }, select: { fechaVencimiento: true, cliente: { select: { nombre: true } }, promocion: { select: { imagenUrl: true } }, company: { select: { name: true } } } })
            ).catch(() => null)
          : null
        const nombre = regalo?.cliente.nombre.trim().split(/\s+/)[0]
        const vence = regalo?.fechaVencimiento ? ` Puedes usarlo hasta el ${fechaCorta(regalo.fechaVencimiento)}.` : ''
        return (
          <BienvenidaNueva
            b={{
              titulo: nombre ? `Te damos la bienvenida, ${nombre}` : 'Te damos la bienvenida',
              texto: `Tu regalo es ${decision.titulo}${regalo ? ` en ${regalo.company.name}` : ''}.${vence}`,
              nombre: decision.titulo,
              imagen: regalo?.promocion?.imagenUrl ?? null,
              boton: decision.registrarVehiculo ? 'Registrar mi vehículo' : 'Reclamar mi regalo',
              href: decision.href,
              intereses: true,
            }}
          />
        )
      }
      return (
        <ConfettiCelebration
          porRegistro
          beneficio={decision.titulo}
          href={decision.href}
          ctaLabel={
            decision.registrarVehiculo ? 'Registrar mi vehículo y usar mi beneficio' : 'Ver y usar mi beneficio'
          }
        />
      )
    }
    // Una cuenta de Membego que todavía no es cliente de ningún negocio. No
    // es un error ni una falta de permiso: es el primer día. Ver
    // `SinEmpresaTodavia`.
    if (!clienteId) return <SinEmpresaTodavia que="nada que celebrar todavía" />
    redirect('/cliente/inicio?sinCelebracion=1')
  }

  // Regalo aceptado: necesita ficha (la compra ACTIVA es de su ficha).
  if (!clienteId) {
    return <SinEmpresaTodavia que="nada que celebrar todavía" />
  }

  // Beneficio recién otorgado: la compra ACTIVA más reciente del cliente.
  let beneficio: string | null = null
  let compraId: string | null = null
  let imagen: string | null = null
  if (clienteId) {
    const compra = await conEmpresaOTodas(
      user.metadata.companyId,
      'celebración: el beneficio recién otorgado es del cliente que acaba de entrar',
      (tx) =>
        tx.productoCompra.findFirst({
          where: { clienteId, estado: 'ACTIVA', usosRestantes: { gt: 0 } },
          orderBy: { createdAt: 'desc' },
          select: { id: true, promocion: { select: { titulo: true, imagenUrl: true } } },
        })
    ).catch(() => null)
    beneficio = compra?.promocion?.titulo ?? null
    compraId = compra?.id ?? null
    imagen = compra?.promocion?.imagenUrl ?? null
  }

  if (await redisenoEncendido(user.email)) {
    return (
      <BienvenidaNueva
        b={{
          titulo: 'El regalo ya es tuyo',
          texto: beneficio ? `${beneficio} está en «Mis beneficios», listo para usar.` : 'Lo encuentras en «Mis beneficios», listo para usar.',
          nombre: beneficio ?? 'Regalo',
          imagen,
          boton: beneficio ? 'Ver mi regalo' : 'Ver mis beneficios',
          href: compraId ? `/cliente/mis-promociones/${compraId}` : '/cliente/mis-promociones',
          intereses: false,
        }}
      />
    )
  }

  // CTA directo a RECLAMAR: el detalle del beneficio tiene el canje (QR) listo
  // para usar en el mostrador — el recién llegado no tiene que buscar nada.
  return (
    <ConfettiCelebration
      beneficio={beneficio}
      href={
        compraId
          ? `/cliente/mis-promociones/${compraId}`
          : beneficio
            ? '/cliente/mis-promociones'
            : '/cliente/membresia'
      }
      ctaLabel={beneficio ? `Reclamar mi ${beneficio} ahora` : 'Ir a mi cuenta'}
    />
  )
}
