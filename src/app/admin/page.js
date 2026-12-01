// LA PESTAÑA DE ADMINISTRADORA, estilo panel de chat:
// a la izquierda la lista de conversaciones (una por visitante),
// a la derecha los globitos de la conversación elegida.
// Va en: src\app\admin\page.js
// Se entra en: /admin
// OJO: no tiene contraseña, así que cualquiera con el link puede verla.

import { Suspense } from "react";
import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import styles from "./admin.module.css";

export const metadata = { title: "Mini Tabi · Conversaciones" };

const ZONA = "America/Argentina/Buenos_Aires";

// Hora si es de hoy ("14:32"), si no, el día ("28/11").
function horaCorta(f) {
  const fecha = new Date(f);
  const dia = (d) => d.toLocaleDateString("es-AR", { timeZone: ZONA });
  if (dia(fecha) === dia(new Date())) {
    return fecha.toLocaleTimeString("es-AR", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  }
  return fecha.toLocaleDateString("es-AR", { timeZone: ZONA, day: "numeric", month: "numeric" });
}

function horaDelMensaje(f) {
  return new Date(f).toLocaleString("es-AR", {
    timeZone: ZONA, day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
}

// El nombre que mostramos para cada visitante, como "Webchat -8394623" en Botmaker.
function nombreSesion(sesion) {
  if (sesion === "sin-sesion") return "Charlas anteriores";
  return "Webchat -" + sesion.slice(-6).toUpperCase();
}

// La página: dibuja el marco al instante y, adentro de <Suspense>, carga las
// charlas de la base. (Next.js lo exige cuando se buscan datos en cada visita.)
export default function Admin({ searchParams }) {
  return (
    <Suspense fallback={<main className={styles.pagina}><p className={styles.vacio}>Cargando conversaciones…</p></main>}>
      <Panel searchParams={searchParams} />
    </Suspense>
  );
}

async function Panel({ searchParams }) {
  await connection(); // que busque las charlas en cada visita
  const params = await searchParams;
  const sql = neon(process.env.DATABASE_URL);

  // 1) La lista de la izquierda: una fila por visitante, la más reciente arriba.
  //    Las charlas viejas (de antes de guardar la sesión) se juntan en "sin-sesion".
  const sesiones = await sql`
    SELECT coalesce(sesion, 'sin-sesion') AS sesion,
           count(*)::int AS mensajes,
           count(*) FILTER (WHERE NOT entendido)::int AS no_entendidas,
           max(fecha) AS ultima,
           (array_agg(pregunta ORDER BY fecha DESC))[1] AS ultima_pregunta
    FROM conversaciones
    GROUP BY 1
    ORDER BY ultima DESC
    LIMIT 100`;

  if (sesiones.length === 0) {
    return (
      <main className={styles.pagina}>
        <p className={styles.vacio}>Todavía no hay conversaciones. Escribile algo al bot y recargá.</p>
      </main>
    );
  }

  // 2) ¿Qué conversación está elegida? La de la dirección (?s=...) o la más nueva.
  const elegida = sesiones.find((x) => x.sesion === params?.s) ?? sesiones[0];

  // 3) Los mensajes de esa conversación, del más viejo al más nuevo (como un chat).
  const mensajes = await sql`
    SELECT id, pregunta, respuesta, entendido, fecha
    FROM conversaciones
    WHERE coalesce(sesion, 'sin-sesion') = ${elegida.sesion}
    ORDER BY fecha ASC
    LIMIT 300`;

  return (
    <main className={styles.pagina}>
      <div className={styles.panel}>
        {/* ---------- Columna izquierda: lista de conversaciones ---------- */}
        <aside className={styles.lista}>
          <header className={styles.listaCabecera}>
            <strong>💬 Conversaciones</strong>
            <span>{sesiones.length}</span>
          </header>
          {sesiones.map((x) => (
            <a
              key={x.sesion}
              href={`/admin?s=${encodeURIComponent(x.sesion)}`}
              className={`${styles.item} ${x.sesion === elegida.sesion ? styles.itemActivo : ""}`}
            >
              <span className={styles.avatar}>🧑</span>
              <span className={styles.itemTexto}>
                <span className={styles.itemFila}>
                  <strong>{nombreSesion(x.sesion)}</strong>
                  <small>{horaCorta(x.ultima)}</small>
                </span>
                <span className={styles.itemFila}>
                  <span className={styles.preview}>{x.ultima_pregunta}</span>
                  {x.no_entendidas > 0 && (
                    <span className={styles.badge} title="Mensajes que el bot no entendió">{x.no_entendidas}</span>
                  )}
                </span>
                <span className={styles.etiqueta}>🤖 Mini Tabi · {x.mensajes} mensajes</span>
              </span>
            </a>
          ))}
        </aside>

        {/* ---------- Columna derecha: el chat elegido ---------- */}
        <section className={styles.chat}>
          <header className={styles.chatCabecera}>
            <span className={styles.avatar}>🧑</span>
            <div>
              <strong>{nombreSesion(elegida.sesion)}</strong>
              <small>
                {elegida.mensajes} mensajes
                {elegida.no_entendidas > 0 ? ` · ${elegida.no_entendidas} sin entender` : ""}
              </small>
            </div>
            <a href="/" className={styles.irAlChat}>Ir al chat</a>
          </header>

          <div className={styles.mensajes}>
            {mensajes.map((m) => (
              <div key={m.id} className={styles.par}>
                <div className={styles.vecino}>
                  <p>{m.pregunta}</p>
                  <small>{horaDelMensaje(m.fecha)}</small>
                </div>
                <div className={`${styles.bot} ${m.entendido ? "" : styles.botNoEntendio}`}>
                  <span className={styles.enviadoPor}>
                    Enviado por Mini Tabi{m.entendido ? "" : " · ⚠️ no entendió"}
                  </span>
                  <p>{m.respuesta}</p>
                  <small>{horaDelMensaje(m.fecha)} ✓✓</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

