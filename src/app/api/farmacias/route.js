// EL COCINERO: recibe el pedido, va a la cocina (Neon) y devuelve el plato (datos).
// Va en: src\app\api\farmacias\route.js
// Se visita en: /api/farmacias

import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";

export async function GET() {
  await connection(); // que busque los datos en cada visita, no una sola vez al construir

  // La "llave de la cocina" sale del archivo .env.local (y después, de Vercel).
  const sql = neon(process.env.DATABASE_URL);

  // "Hoy" según la hora de Argentina (el servidor usa otra hora).
  const filas = await sql`
    SELECT nombre, direccion, telefono, fecha_turno::text AS fecha
    FROM farmacias
    WHERE fecha_turno >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
    ORDER BY fecha_turno
    LIMIT 3
  `;

  return Response.json({
    de_turno: filas[0] ?? null,
    proximas: filas.slice(1),
  });
}
