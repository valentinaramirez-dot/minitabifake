// LA PESTAÑA DE ADMINISTRADORA: muestra todas las charlas con el bot.
// Va en: src\app\admin\page.js
// Se entra en: /admin
// OJO: no tiene contraseña, así que cualquiera con el link puede verla.

import { Suspense } from "react";
import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import styles from "./admin.module.css";

export const metadata = { title: "Mini Tabi · Administración" };

function fechaLinda(f) {
  return new Date(f).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

// La página en sí: dibuja el "marco" al instante y, adentro de <Suspense>,
// carga las charlas. Mientras llegan de la base, muestra "Cargando…".
// (Next.js exige este <Suspense> cuando una página busca datos en cada visita.)
export default function Admin({ searchParams }) {
  return (
    <Suspense fallback={<main className={styles.pagina}><p className={styles.vacio}>Cargando conversaciones…</p></main>}>
      <Conversaciones searchParams={searchParams} />
    </Suspense>
  );
}

async function Conversaciones({ searchParams }) {
  await connection(); // que busque las charlas en cada visita, no una sola vez al construir
  const params = await searchParams;

  // Buscamos las charlas en la cocina
  const sql = neon(process.env.DATABASE_URL);
  const soloNoEntendidas = params?.ver === "no-entendidas";

  const [resumen] = await sql`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE NOT entendido)::int AS no_entendidas,
           count(*) FILTER (WHERE fecha >= now() - interval '1 day')::int AS ultimas_24h
    FROM conversaciones`;

  const charlas = soloNoEntendidas
    ? await sql`SELECT * FROM conversaciones WHERE NOT entendido ORDER BY fecha DESC LIMIT 200`
    : await sql`SELECT * FROM conversaciones ORDER BY fecha DESC LIMIT 200`;

  const porcentaje = resumen.total ? Math.round((100 * (resumen.total - resumen.no_entendidas)) / resumen.total) : 0;

  return (
    <main className={styles.pagina}>
      <div className={styles.panel}>
        <header className={styles.cabecera}>
          <h1>💬 Conversaciones del Mini Tabi</h1>
          <a href="/" className={styles.salir}>Ir al chat</a>
        </header>

        <section className={styles.tarjetas}>
          <div><strong>{resumen.total}</strong><span>charlas en total</span></div>
          <div><strong>{resumen.ultimas_24h}</strong><span>en las últimas 24 h</span></div>
          <div><strong>{porcentaje}%</strong><span>entendidas</span></div>
          <div className={styles.alerta}><strong>{resumen.no_entendidas}</strong><span>no entendidas</span></div>
        </section>

        <nav className={styles.filtros}>
          <a href="/admin" className={!soloNoEntendidas ? styles.activo : ""}>Todas</a>
          <a href="/admin?ver=no-entendidas" className={soloNoEntendidas ? styles.activo : ""}>Solo no entendidas</a>
        </nav>

        {charlas.length === 0 ? (
          <p className={styles.vacio}>Todavía no hay conversaciones para mostrar.</p>
        ) : (
          <ul className={styles.lista}>
            {charlas.map((c) => (
              <li key={c.id} className={c.entendido ? "" : styles.noEntendida}>
                <div className={styles.meta}>
                  <span>{fechaLinda(c.fecha)}</span>
                  <span className={c.entendido ? styles.ok : styles.mal}>
                    {c.entendido ? "✓ Entendió" : "✗ No entendió"}
                  </span>
                </div>
                <p className={styles.pregunta}>🧑 {c.pregunta}</p>
                <p className={styles.respuesta}>🤖 {c.respuesta}</p>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.nota}>Se muestran las últimas 200.</p>
      </div>
    </main>
  );
}

