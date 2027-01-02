import type { NextRequest } from 'next/server'
import { archivoDelDetalle } from '@/modules/admin/reportes/detalle-archivo'

export const dynamic = 'force-dynamic'

/** El detalle de este reporte en un archivo: las mismas filas que la pantalla. */
export const GET = (req: NextRequest) => archivoDelDetalle(req, 'membresias')
