import type { ColaOffline } from '@/components/scanner/useColaOffline'
import { desdeFormData } from '@/modules/scanner/colaOffline'
import { confirmarVisita, type ClienteLookup, type ConfirmState } from '@/modules/visitas/actions'

/** Lo que comparten las dos pantallas que registran una visita: la de siempre y la del diseño nuevo. */

export type EncolarVisita = ColaOffline['encolar']

/** El estado del formulario más el caso "quedó pendiente de enviar". */
export type EstadoConCola = ConfirmState & { encolada?: boolean }

const SERVICIOS_CARWASH = [
  'Lavado básico',
  'Lavado premium',
  'Aspirado completo',
  'Detallado',
  'Aromatizante',
]
const SERVICIOS_RESTAURANTE = [
  'Menú ejecutivo',
  'Comida premium',
  'Bebida premium',
  'Postre',
  'Consumo general',
]
// Cualquier otro tipo de negocio: opciones neutras, sin asumir la industria.
const SERVICIOS_GENERICOS = [
  'Uso de membresía',
  'Servicio estándar',
  'Servicio premium',
  'Producto incluido',
  'Otro beneficio',
]

/** Los servicios sugeridos dependen del tipo de negocio; nunca se asume Car Wash por defecto: lo no contemplado usa la lista genérica. */
export function serviciosSugeridos(cliente: Pick<ClienteLookup, 'empresaType' | 'vehiculos'>): string[] {
  if (cliente.empresaType === 'carwash' || (cliente.vehiculos ?? []).length > 0) return SERVICIOS_CARWASH
  return cliente.empresaType === 'restaurante' ? SERVICIOS_RESTAURANTE : SERVICIOS_GENERICOS
}

/** Registra la visita; si lo que falla es la RED, la guarda en el dispositivo y lo dice. Un fallo de negocio sigue su camino intacto. */
export async function confirmarOEncolar(previo: EstadoConCola, datos: FormData, encolar: EncolarVisita | undefined, nombre: string | null): Promise<EstadoConCola> {
  try {
    return await confirmarVisita(previo, datos)
  } catch (e) {
    const guardada = encolar?.({ tipo: 'visita', datos: desdeFormData(datos), etiqueta: nombre ?? undefined })
    if (!guardada) throw e
    return { encolada: true }
  }
}
