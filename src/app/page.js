"use client";
// LA MOZA: la página del chat. Toma lo que escribís, se lo lleva al
// cocinero (/api/consulta) y te muestra lo que él responde.
// Va en: src\app\page.js (reemplaza la página de bienvenida)

import { useState, useRef, useEffect } from "react";
import styles from "./page.module.css";

// El "cerebro" ahora está en el cocinero (/api/consulta).
// La moza solo lleva tu pregunta a la cocina y te trae la respuesta.
// Cada visitante recibe un código al azar (su "número de mesa"), que se
// guarda en su navegador. Así en /admin se pueden agrupar sus mensajes.
function codigoDeSesion() {
  try {
    let codigo = localStorage.getItem("mini-tabi-sesion");
    if (!codigo) {
      codigo = Math.random().toString(36).slice(2, 10);
      localStorage.setItem("mini-tabi-sesion", codigo);
    }
    return codigo;
  } catch {
    return "sin-guardar";
  }
}

async function responder(mensaje) {
  try {
    const res = await fetch(
      "/api/consulta?q=" + encodeURIComponent(mensaje) + "&s=" + encodeURIComponent(codigoDeSesion())
    );
    const datos = await res.json();
    return datos.respuesta;
  } catch {
    return "Uy, no me pude conectar. Probá de nuevo en un rato.";
  }
}

export default function Chat() {
  const [mensajes, setMensajes] = useState([
    { de: "bot", texto: "¡Hola! Soy Mini Tabi. Preguntame por trámites, farmacias, basura, salud, eventos o teléfonos 🙂" },
  ]);
  const [escrito, setEscrito] = useState("");
  const [pensando, setPensando] = useState(false);
  const final = useRef(null);

  // Baja solo hasta el último mensaje
  useEffect(() => {
    final.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes, pensando]);

  async function enviar(e) {
    e.preventDefault();
    const texto = escrito.trim();
    if (!texto || pensando) return;

    setMensajes((m) => [...m, { de: "vos", texto }]);
    setEscrito("");
    setPensando(true);
    const respuesta = await responder(texto);
    setMensajes((m) => [...m, { de: "bot", texto: respuesta }]);
    setPensando(false);
  }

  return (
    <main className={styles.pagina}>
      <div className={styles.chat}>
        <header className={styles.cabecera}>
          <span className={styles.avatar}>🤖</span>
          <div>
            <strong>Mini Tabi</strong>
            <small>Asistente de práctica</small>
          </div>
        </header>

        <div className={styles.mensajes}>
          {mensajes.map((m, i) => (
            <p key={i} className={m.de === "bot" ? styles.bot : styles.vos}>
              {m.texto}
            </p>
          ))}
          {pensando && <p className={styles.bot}>escribiendo…</p>}
          <div ref={final} />
        </div>

        <form onSubmit={enviar} className={styles.barra}>
          <input
            value={escrito}
            onChange={(e) => setEscrito(e.target.value)}
            placeholder="Escribí tu mensaje…"
            autoFocus
          />
          <button type="submit" disabled={pensando}>Enviar</button>
        </form>
      </div>
    </main>
  );
}


        <div className={styles.mensajes}>
          {mensajes.map((m, i) => (
            <p key={i} className={m.de === "bot" ? styles.bot : styles.vos}>
              {m.texto}
            </p>
          ))}
          {pensando && <p className={styles.bot}>escribiendo…</p>}
          <div ref={final} />
        </div>

        <form onSubmit={enviar} className={styles.barra}>
          <input
            value={escrito}
            onChange={(e) => setEscrito(e.target.value)}
            placeholder="Escribí tu mensaje…"
            autoFocus
          />
          <button type="submit" disabled={pensando}>Enviar</button>
        </form>
      </div>
    </main>
  );
}

