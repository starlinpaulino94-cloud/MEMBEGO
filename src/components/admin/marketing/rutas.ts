import { direccion } from '@/modules/admin/diario/nucleo'

export const RUTA_CAMPANAS = '/admin/campanas'
export const RUTA_ENVIOS = '/admin/audiencia/campanas'
export const RUTA_GRUPOS = '/admin/campanas/nueva'
export const RUTA_PUBLICACIONES = '/admin/publicaciones'
export const RUTA_NOTIFICACIONES = '/admin/notificaciones'
export const RUTA_AUTOMATIZACIONES = '/admin/automatizaciones'
export const RUTA_PLANTILLAS = '/admin/automatizaciones/plantillas'
export const RUTA_INVITACIONES = '/admin/invitaciones'
export const RUTA_RENDIMIENTO = '/admin/referidos'
export const RUTA_PROGRAMA = '/admin/crecimiento'
export const RUTA_REGLAS = '/admin/crecimiento/recompensas'
export const RUTA_RULETA = '/admin/gamificacion'
export const RUTA_REGALOS = '/admin/regalos'
export const RUTA_PORTADA = '/admin/personalizacion/portada'

export const envio = (id: string, ver?: string) => direccion(`${RUTA_ENVIOS}/${id}`, { ver })
export const grupo = (id: string, ver?: string) => direccion(`${RUTA_CAMPANAS}/${id}/editar`, { ver })
export const publicacion = (id: string, ver?: string) => direccion(`${RUTA_PUBLICACIONES}/${id}/editar`, { ver })
export const plantilla = (id: string, ver?: string) => direccion(`${RUTA_PLANTILLAS}/${id}`, { ver })
export const invitacion = (id: string, ver?: string) => direccion(`${RUTA_INVITACIONES}/${id}`, { ver })
export const regla = (id: string, ver?: string) => direccion(`${RUTA_REGLAS}/${id}/editar`, { ver })
/** Las reglas de antes, «por cantidad de referidos»: no tienen pantalla propia, se abren desde la lista. */
export const premioPorCantidad = (premio: string, ver?: string) => direccion(RUTA_PROGRAMA, { premio, ver })
export const premioDeRuleta = (premio: string, ver?: string) => direccion(RUTA_RULETA, { premio, ver })
export const regalo = (id: string, ver?: string) => direccion(RUTA_REGALOS, { regalo: id, ver })
export const tarjetaDeRegalo = (gc: string, ver: string) => direccion(RUTA_REGALOS, { gc, ver })
export const tarjetaDePortada = (id: string, ver?: string) => direccion(`${RUTA_PORTADA}/${id}`, { ver })
