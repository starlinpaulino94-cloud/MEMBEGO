import { Prisma } from '@prisma/client'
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
 * Los acentos se quitan con `translate`, que viene con PostgreSQL, y NO con `membego_normalizar` ni `unaccent`: esos
 * solo existen donde corrieron las migraciones, y sin ellos se caía la búsqueda ENTERA (una base montada con
 * `db push`, como la del recorrido de extremo a extremo). Los comodines de `LIKE` que traiga el texto se escapan.
 */
const CON_ACENTO = 'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ'
const SIN_ACENTO = 'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC'

/** El texto de una expresión SQL, en minúsculas y sin acentos. Se aplica igual a la columna y a lo buscado. */
const llano = (expresion: Prisma.Sql) =>
  Prisma.sql`lower(translate(coalesce(${expresion}, ''), ${CON_ACENTO}, ${SIN_ACENTO}))`

const columna = (nombre: string) => llano(Prisma.raw(nombre))

const casaConAlguna = (columnas: Prisma.Sql[]) =>
  Prisma.join(
    columnas.map((c) => Prisma.sql`${c} LIKE b.patron`),
    ' OR '
  )

export async function idsDeEmpresasPorTexto(terminos: readonly string[]): Promise<string[]> {
  // NFC: una tilde escrita como marca aparte (pasa al pegar) tiene que ser la misma letra que la tilde junta.
  const buscados = terminos.map((t) => t.normalize('NFC').trim()).filter(Boolean)
  if (buscados.length === 0) return []

  const deLaEmpresa = casaConAlguna(
    ['c.name', 'c.description', 'c.type', 'c.ciudad', 'c.provincia', 'c.slug'].map(columna)
  )
  const deLaSucursal = casaConAlguna([
    // El nombre que se pone solo («Sucursal principal») lo tienen casi todas: no distingue a nadie.
    llano(Prisma.raw(`NULLIF(s.nombre, 'Sucursal principal')`)),
    ...['s.direccion', 's."sectorTexto"', 's."ciudadTexto"'].map(columna),
  ])

  const filas = await sinEmpresa('buscador: empresas por texto, incluidas las direcciones de sus sucursales', (tx) =>
    tx.$queryRaw<{ id: string }[]>`
      WITH buscado AS (
        SELECT '%' || replace(replace(replace(${llano(Prisma.sql`t`)}, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%' AS patron
        FROM unnest(${buscados}::text[]) AS t
      )
      SELECT c.id
      FROM companies c
      WHERE EXISTS (
        SELECT 1
        FROM buscado b
        WHERE ${deLaEmpresa}
           OR EXISTS (
             SELECT 1
             FROM sucursales s
             WHERE s."companyId" = c.id AND s.activa AND s."mostrarEnMapa" AND (${deLaSucursal})
           )
      )
    `
  )
  return filas.map((f) => f.id)
}
