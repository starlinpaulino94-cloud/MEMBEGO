import type { LookupResult } from '@/modules/visitas/actions'

export type CodigoDeError = NonNullable<LookupResult['errorCode']>

/** Por qué no sirve un código y qué hacer. Lo leen el escáner de siempre y el del diseño nuevo. */
export const TEXTO_DE_ERROR: Record<CodigoDeError, { titulo: string; queHacer: string }> = {
  QR_NOT_FOUND: {
    titulo: 'Código QR no encontrado',
    queHacer: 'Verifica que el código sea correcto o pide al cliente un QR actualizado.',
  },
  QR_INACTIVE: {
    titulo: 'Código QR ya utilizado',
    queHacer: 'Este QR es de un solo uso y ya fue canjeado. Pide al cliente que muestre el código vigente en su app; si no le aparece, ya no tiene usos disponibles.',
  },
  WRONG_COMPANY: {
    titulo: 'Cliente de otra empresa',
    queHacer: 'Este cliente pertenece a otra empresa. Verifica que esté en el lugar correcto.',
  },
  NO_MEMBERSHIP: {
    titulo: 'Sin membresía registrada',
    queHacer: 'El cliente no tiene ninguna membresía. Puede registrarse desde la app.',
  },
  MEMBERSHIP_INACTIVE: {
    titulo: 'Membresía no activa',
    queHacer: 'La membresía está pendiente, cancelada o rechazada. El cliente debe contactar soporte.',
  },
  MEMBERSHIP_EXPIRED: {
    titulo: 'Membresía vencida',
    queHacer: 'La membresía ha expirado. El cliente debe renovar desde la app.',
  },
  NO_USES_LEFT: {
    titulo: 'Sin usos disponibles',
    queHacer: 'Se agotaron los usos del período actual. El cliente puede actualizar su plan.',
  },
  RATE_LIMITED: {
    titulo: 'Demasiadas búsquedas',
    queHacer: 'Espera unos segundos antes de intentar de nuevo.',
  },
  UNAUTHORIZED: {
    titulo: 'Acceso no autorizado',
    queHacer: 'No tienes permisos para escanear. Contacta al administrador.',
  },
  INTERNAL: {
    titulo: 'Error del servidor',
    queHacer: 'Ocurrió un error interno. Intenta de nuevo en unos segundos.',
  },
}
