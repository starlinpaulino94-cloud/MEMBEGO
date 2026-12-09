import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

/**
 * La celebración del REGISTRO se consume en el servidor al leerla (una sola
 * vez). Por eso aquí no se reintenta ni se vuelve a pedir: una segunda lectura
 * devolvería «nada que festejar» y la pantalla desaparecería a media fiesta.
 * La de `origen=regalo` no se consume y conserva el comportamiento anterior.
 */
export function useCelebracion(origen?: 'regalo', enabled = true) {
  const unaVez = origen !== 'regalo'
  return useQuery({
    queryKey: ['cliente', 'celebracion', origen ?? 'registro'],
    queryFn: () => api.getCelebracion(origen),
    staleTime: unaVez ? Infinity : 1000 * 60 * 5,
    gcTime: unaVez ? Infinity : undefined,
    retry: unaVez ? false : undefined,
    refetchOnMount: unaVez ? false : undefined,
    refetchOnWindowFocus: unaVez ? false : undefined,
    refetchOnReconnect: unaVez ? false : undefined,
    enabled,
  })
}
