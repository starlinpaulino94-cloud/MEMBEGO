/**
 * Beneficio por registrarse · reglas puras (sin base de datos).
 *
 * REGLA DE NEGOCIO: el beneficio de bienvenida se entrega SOLO la primera vez
 * que una persona se registra EN UNA EMPRESA. «Primera vez» es por FICHA
 * (persona + empresa), no por persona a secas, porque:
 *   - la promoción de bienvenida es de la empresa que la creó y la paga; si
 *     la persona se afilia después a otra empresa, esa empresa nunca le ha
 *     dado nada y su programa de bienvenida debe funcionar igual;
 *   - lo que la regla evita es repetir el MISMO regalo (segundo alta, reintento
 *     del registro, doble callback de Google, otro inicio de sesión), y eso lo
 *     cubre el candado único por ficha.
 * Iniciar sesión NUNCA entrega nada: solo el alta de la ficha pasa por aquí.
 */

/** Resultado de intentar reclamar el candado de la ficha. */
export type Reclamo = 'RECLAMADO' | 'YA_EXISTIA' | 'SIN_CANDADO'

export interface BeneficioDelRegistro {
  compraId: string | null
  promocionId: string | null
  titulo: string | null
}

export interface PuertoEntrega {
  /** Inserta la fila de la ficha (única). SIN_CANDADO si la tabla aún no existe. */
  reclamar(): Promise<Reclamo>
  /** Entrega el beneficio de la campaña. null = no había nada que dar. */
  entregar(): Promise<BeneficioDelRegistro | null>
  /** Guarda lo entregado en la fila para poder celebrarlo. */
  registrar(beneficio: BeneficioDelRegistro): Promise<void>
  /** Suelta el candado (si la entrega falló, para poder reintentar). */
  liberar(): Promise<void>
}

export type ResultadoEntrega =
  | { estado: 'ENTREGADA'; beneficio: BeneficioDelRegistro }
  | { estado: 'SIN_BENEFICIO' }
  | { estado: 'YA_ENTREGADA' }
  | { estado: 'ERROR' }

/**
 * Entrega el beneficio como máximo una vez por ficha.
 *
 * Orden a propósito: primero se RECLAMA la fila, después se entrega. Si fuera
 * al revés, dos altas simultáneas entregarían dos veces antes de que alguna
 * escribiera la marca. Si la entrega lanza, se suelta el candado para que un
 * reintento legítimo pueda entregar. Si simplemente no había beneficio
 * (negocio sin campaña activa), el candado se queda: esa persona ya se
 * registró y no se le regalará retroactivamente lo que se cree después.
 */
export async function entregarUnaVez(p: PuertoEntrega): Promise<ResultadoEntrega> {
  const reclamo = await p.reclamar()
  if (reclamo === 'YA_EXISTIA') return { estado: 'YA_ENTREGADA' }

  let beneficio: BeneficioDelRegistro | null
  try {
    beneficio = await p.entregar()
  } catch {
    if (reclamo === 'RECLAMADO') await p.liberar().catch(() => undefined)
    return { estado: 'ERROR' }
  }
  if (!beneficio) return { estado: 'SIN_BENEFICIO' }

  // Sin tabla (migración sin aplicar) se entregó igual, pero no se puede celebrar.
  if (reclamo === 'RECLAMADO') await p.registrar(beneficio).catch(() => undefined)
  return { estado: 'ENTREGADA', beneficio }
}

/** Fila de BienvenidaRegistro tal como la lee la pantalla de celebración. */
export interface FilaCelebracion {
  id: string
  compraId: string | null
  titulo: string | null
  vistaEn: Date | null
}

export type DecisionCelebracion =
  | { mostrar: false }
  | {
      mostrar: true
      titulo: string
      href: string
      compraId: string | null
      /** true → el negocio trabaja con vehículos y falta registrar el suyo: `href` pasa por ahí. */
      registrarVehiculo?: true
    }

/** Destino de la celebración cuando antes hay que registrar el vehículo. */
export function hrefRegistrarVehiculo(companyId: string, destino: string): string {
  return `/cliente/vehiculos/nuevo?empresa=${encodeURIComponent(companyId)}&next=${encodeURIComponent(destino)}`
}

/**
 * ¿Hay que abrir la celebración? Solo si existe un beneficio entregado por el
 * registro y aún no se mostró. Sin título no hay nada que decir («sin métricas
 * ni premios inventados»): no se celebra.
 *
 * `vehiculoPendiente`: la empresa del beneficio trabaja con vehículos y la
 * persona aún no tiene uno completo allí. El beneficio ya es suyo, pero para
 * adquirirlo/usarlo primero registra su vehículo: el botón de la celebración
 * la lleva ahí y, al terminar, a su beneficio.
 */
export function decidirCelebracion(
  fila: FilaCelebracion | null,
  vehiculoPendiente?: { companyId: string } | null
): DecisionCelebracion {
  if (!fila || fila.vistaEn) return { mostrar: false }
  const titulo = fila.titulo?.trim()
  if (!titulo) return { mostrar: false }
  // Con compra, directo a su QR; sin ella (beneficio no digital), a la wallet.
  const destino = fila.compraId
    ? `/cliente/mis-promociones/${fila.compraId}`
    : '/cliente/mis-promociones'
  if (vehiculoPendiente) {
    return {
      mostrar: true,
      titulo,
      compraId: fila.compraId,
      href: hrefRegistrarVehiculo(vehiculoPendiente.companyId, destino),
      registrarVehiculo: true,
    }
  }
  return { mostrar: true, titulo, compraId: fila.compraId, href: destino }
}
