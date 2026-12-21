import { sinEmpresa } from '@/lib/tenant'

/**
 * QUÉ EMPRESAS CASAN CON LO QUE SE ESCRIBE, sin distinguir acentos ni mayúsculas.
 *
 * Mira los datos de la empresa Y el nombre y la dirección de sus sucursales: así quien busca una plaza o un centro
 * comercial encuentra a quien lo tiene escrito en su dirección. Solo cuentan las sucursales que la empresa enseña
 * (activas y visibles en el mapa, lo mismo que su perfil público).
 *
 * Devuelve ids y nada más: qué empresas pueden salir en una vitrina lo decide cada buscador con su propio filtro.
 *
 * `membego_normalizar` (migración 20260907) es la misma normalización de las columnas de búsqueda. Los comodines de
 * `LIKE` que traiga el texto se escapan: se buscan como texto.
 */
export async function idsDeEmpresasPorTexto(terminos: readonly string[]): Promise<string[]> {
  const buscados = terminos.map((t) => t.trim()).filter(Boolean)
  if (buscados.length === 0) return []

  const filas = await sinEmpresa('buscador: empresas por texto, incluidas las direcciones de sus sucursales', (tx) =>
    tx.$queryRaw<{ id: string }[]>`
      WITH buscado AS (
        SELECT '%' || replace(replace(replace(public.membego_normalizar(t), '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%' AS patron
        FROM unnest(${buscados}::text[]) AS t
        WHERE public.membego_normalizar(t) <> ''
      )
      SELECT c.id
      FROM companies c
      WHERE EXISTS (
        SELECT 1
        FROM buscado b
        WHERE public.membego_normalizar(c.name) LIKE b.patron
           OR public.membego_normalizar(c.description) LIKE b.patron
           OR public.membego_normalizar(c.type) LIKE b.patron
           OR public.membego_normalizar(c.ciudad) LIKE b.patron
           OR public.membego_normalizar(c.provincia) LIKE b.patron
           OR public.membego_normalizar(c.slug) LIKE b.patron
           OR EXISTS (
             SELECT 1
             FROM sucursales s
             WHERE s."companyId" = c.id
               AND s.activa
               AND s."mostrarEnMapa"
               -- El nombre que se pone solo («Sucursal principal») lo tienen casi todas: no distingue a nadie.
               AND (
                 public.membego_normalizar(NULLIF(s.nombre, 'Sucursal principal')) LIKE b.patron
                 OR public.membego_normalizar(s.direccion) LIKE b.patron
                 OR public.membego_normalizar(s."sectorTexto") LIKE b.patron
                 OR public.membego_normalizar(s."ciudadTexto") LIKE b.patron
               )
           )
      )
    `
  )
  return filas.map((f) => f.id)
}
