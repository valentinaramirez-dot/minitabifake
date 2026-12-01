// EL COCINERO NUEVO (más completo): recibe la pregunta del vecino, decide
// qué estante de la cocina mirar, busca en Neon y arma la respuesta.
// Va en: src\app\api\consulta\route.js
// Se prueba en el navegador: /api/consulta?q=quiero sacar la licencia

import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";

// Saca mayúsculas y tildes: "Licéncia" -> "licencia"
function limpiar(texto) {
  return String(texto ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

// ¿Aparece la palabra (o el comienzo de una palabra) en el texto?
// Así "arbol" encuentra "arboles", pero "arte" NO encuentra "parte".
function aparece(texto, palabra) {
  return new RegExp(`\\b${limpiar(palabra).trim()}`).test(texto);
}

// Qué tan bien coincide una fila con el mensaje.
// Suma el largo de cada palabra clave que aparece: así una frase específica
// como "cuanto debo" pesa más que una palabra suelta como "tasa".
function puntaje(texto, palabrasClave) {
  return palabrasClave
    .split(",")
    .filter((p) => p.trim() && aparece(texto, p))
    .reduce((total, p) => total + p.trim().length, 0);
}

// "2026-12-02" -> "2/12"
function fechaCorta(f) {
  const [, mes, dia] = f.split("-");
  return `${Number(dia)}/${Number(mes)}`;
}

// Busca si el mensaje nombra algún barrio de la lista.
function barrioMencionado(texto, filas) {
  return filas.find((f) => aparece(texto, f.barrio));
}

// La respuesta cuando no reconoce nada. Está en una constante para poder
// reconocerla después y marcar esa charla como "no entendida".
const NO_ENTENDI = "No te entendí 😅 Probá con algo como: \"farmacia de turno\", \"basura en Centro\", \"sacar la licencia\", \"eventos\" o \"teléfono de bomberos\".";

async function responder(mensaje, sql) {
  const t = limpiar(mensaje);
  if (!t.trim()) return "Escribime tu consulta 🙂";

  // --- Saludos (no hace falta ir a la cocina) ---
  if (/^(hola|buen|buenas)/.test(t)) {
    return "¡Hola! Soy Mini Tabi 👋 Podés preguntarme por trámites, farmacias de turno, recolección de basura, centros de salud, eventos o teléfonos útiles.";
  }
  if (aparece(t, "gracias")) return "¡De nada! Cualquier cosa, acá estoy.";

  // --- Estante 1: farmacias ---
  if (aparece(t, "farmacia")) {
    const filas = await sql`
      SELECT nombre, direccion, telefono, fecha_turno::text AS fecha
      FROM farmacias
      WHERE fecha_turno >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
      ORDER BY fecha_turno LIMIT 3`;
    if (filas.length === 0) return "No tengo farmacias de turno cargadas.";
    const f = aparece(t, "manana") && filas[1] ? filas[1] : filas[0];
    let texto = `💊 El ${fechaCorta(f.fecha)} está de turno ${f.nombre}, en ${f.direccion} (tel. ${f.telefono}).`;
    if (f === filas[0] && filas.length > 1) {
      texto += "\n\nPróximos días:\n" + filas.slice(1).map((p) => `• ${fechaCorta(p.fecha)}: ${p.nombre}`).join("\n");
    }
    return texto;
  }

  // --- Estante 2: recolección de residuos ---
  if (["basura", "residuo", "recoleccion", "reciclable", "reciclaje", "camion"].some((p) => aparece(t, p))) {
    const filas = await sql`SELECT * FROM recoleccion ORDER BY barrio`;
    const b = barrioMencionado(t, filas);
    if (b) {
      return `🗑️ En ${b.barrio} la recolección pasa ${b.dias.toLowerCase()}, ${b.horario.toLowerCase()}. Los reciclables: ${b.reciclables.toLowerCase()}.`;
    }
    return "🗑️ ¿De qué barrio? Tengo: " + filas.map((f) => f.barrio).join(", ") + ".\nEscribí por ejemplo: \"basura en Palermo\".";
  }

  // --- Estante 3: centros de salud ---
  if (["centro de salud", "salita", "caps", "guardia"].some((p) => aparece(t, p))) {
    const filas = await sql`SELECT * FROM centros_salud ORDER BY barrio`;
    const c = barrioMencionado(t, filas);
    if (c) return `🏥 ${c.nombre}: ${c.direccion}. Horario: ${c.horario}.`;
    return "🏥 Centros de salud:\n" + filas.map((f) => `• ${f.nombre} (${f.direccion}), ${f.horario}`).join("\n");
  }

  // --- Estante 4: eventos ---
  if (["evento", "agenda", "que hacer", "finde", "fin de semana", "actividad", "recital", "feria"].some((p) => aparece(t, p))) {
    const filas = await sql`
      SELECT nombre, lugar, fecha::text AS fecha, hora, gratis
      FROM eventos
      WHERE fecha >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
      ORDER BY fecha LIMIT 5`;
    if (filas.length === 0) return "No hay eventos próximos cargados.";
    return "🎉 Próximos eventos:\n" + filas
      .map((e) => `• ${fechaCorta(e.fecha)} ${e.hora}: ${e.nombre}, en ${e.lugar}${e.gratis ? " (gratis)" : ""}`)
      .join("\n");
  }

  // --- Estante 5: teléfonos útiles ---
  const telefonos = await sql`SELECT * FROM telefonos`;
  const pideTelefono = ["telefono", "numero", "llamar", "emergencia"].some((p) => aparece(t, p));
  const tel = telefonos
    .map((f) => ({ ...f, puntos: puntaje(t, f.palabras_clave) }))
    .filter((f) => f.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos)[0];
  if (tel && (pideTelefono || tel.numero.length <= 3)) {
    return `📞 ${tel.nombre}: ${tel.numero}`;
  }
  if (pideTelefono) {
    return "📞 Teléfonos útiles:\n" + telefonos.map((f) => `• ${f.nombre}: ${f.numero}`).join("\n");
  }

  // --- Estante 6: trámites (el más grande) ---
  const tramites = await sql`SELECT * FROM tramites`;
  const encontrados = tramites
    .map((f) => ({ ...f, puntos: puntaje(t, f.palabras_clave) + (aparece(t, f.nombre) ? 20 : 0) }))
    .filter((f) => f.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos);

  if (encontrados.length > 0) {
    const m = encontrados[0];
    let texto = `📋 ${m.nombre}\n${m.descripcion}`;
    if (m.requisitos) texto += `\n\nQué necesitás: ${m.requisitos}`;
    texto += m.necesita_cuenta
      ? "\n\nSe hace en Mi Tandil, con tu cuenta iniciada."
      : "\n\nSe puede consultar sin cuenta.";
    if (encontrados.length > 1) {
      texto += "\n\nTambién te puede servir: " + encontrados.slice(1, 3).map((f) => f.nombre).join(", ") + ".";
    }
    return texto;
  }

  // --- No encontró nada ---
  return NO_ENTENDI;
}

export async function GET(request) {
  await connection(); // que busque los datos en cada visita

  // Lee la pregunta de la dirección: /api/consulta?q=...
  const url = new URL(request.url);
  const pregunta = url.searchParams.get("q");
  // El "número de mesa" del visitante (lo manda la moza). Si no viene, queda vacío.
  const sesion = (url.searchParams.get("s") || "").slice(0, 40) || null;
  const sql = neon(process.env.DATABASE_URL);

  try {
    const respuesta = await responder(pregunta, sql);

    // EL CUADERNO: anota cada charla en la tabla "conversaciones".
    // Si anotar falla, igual le contesta al vecino (por eso el try aparte).
    if (pregunta && pregunta.trim()) {
      try {
        await sql`
          INSERT INTO conversaciones (sesion, pregunta, respuesta, entendido)
          VALUES (${sesion}, ${pregunta.trim().slice(0, 500)}, ${respuesta}, ${respuesta !== NO_ENTENDI})`;
      } catch (error) {
        console.error("No pude guardar la conversación:", error);
      }
    }

    return Response.json({ pregunta, respuesta });
  } catch (error) {
    console.error(error); // aparece en PowerShell (o en los logs de Vercel)
    return Response.json({ respuesta: "Uy, tuve un problema para buscar eso. Probá de nuevo." }, { status: 500 });
  }
}
