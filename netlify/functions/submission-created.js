/* ================================================================
   submission-created.js
   Netlify ejecuta esta función automáticamente cada vez que alguien
   envía un formulario VÁLIDO (los marcados como spam no llegan).

   Qué hace:
   1) Formulario "resena": guarda la reseña en data/testimonios.json
      con aprobado:false, para que aparezca en /admin → Testimonios
      lista para aprobar. El commit lleva "[skip ci]" para que NO
      dispare un deploy (no gasta créditos); el deploy ocurre cuando
      tú publiques desde /admin.
   2) Formularios "resena" y "contacto": te manda un aviso por WhatsApp
      (opcional, vía CallMeBot).

   Variables de entorno (Netlify → Project configuration →
   Environment variables):
     GITHUB_TOKEN       token de GitHub con permiso "Contents: Read and write"
     GITHUB_REPO        "usuario/repositorio"  (ej. BailandoWeb/Tusuy.nan)
     GITHUB_BRANCH      opcional, por defecto "main"
     TESTIMONIOS_PATH   opcional, por defecto "tusuy-nan/data/testimonios.json"
     CALLMEBOT_PHONE    opcional, tu WhatsApp con prefijo (ej. +34600000000)
     CALLMEBOT_APIKEY   opcional, la clave que te da CallMeBot

   Si falta alguna, esa parte simplemente se omite; nunca rompe el envío.
   ================================================================ */

const INTERES = {
  'clases-presenciales': 'Clases presenciales en Madrid',
  'clases-online': 'Clases online',
  'espectaculo': 'Contratar espectáculo',
  'evento': 'Evento particular / personalizado',
};

const limpiar = (v, max) =>
  String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);

/* ── 1. Guardar reseña pendiente en el repositorio ───────────── */
async function guardarResenaPendiente(d, creada) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) {
    console.warn('Reseña NO guardada en el panel: faltan GITHUB_TOKEN o GITHUB_REPO.');
    return false;
  }
  const branch = process.env.GITHUB_BRANCH || 'main';
  const path = process.env.TESTIMONIOS_PATH || 'tusuy-nan/data/testimonios.json';
  const url = `https://api.github.com/repos/${repo}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'tusuynan-netlify-function',
  };

  const valoracion = Math.max(1, Math.min(5, parseInt(d.valoracion, 10) || 5));
  const nueva = {
    aprobado: false,
    nombre: limpiar(d.nombre, 80),
    actividad: limpiar(d.actividad, 60),
    valoracion,
    texto: limpiar(d.texto, 1000),
    recibida: creada || new Date().toISOString(),
  };

  // Hasta 3 intentos por si alguien guardó el archivo justo en ese momento
  for (let intento = 0; intento < 3; intento++) {
    const get = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers });
    let sha;
    let json = { testimonios: [] };
    if (get.ok) {
      const f = await get.json();
      sha = f.sha;
      json = JSON.parse(Buffer.from(f.content, 'base64').toString('utf8'));
    } else if (get.status !== 404) {
      throw new Error(`GitHub GET ${get.status}: ${await get.text()}`);
    }
    if (!Array.isArray(json.testimonios)) json.testimonios = [];
    json.testimonios.push(nueva);

    const put = await fetch(url, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Reseña nueva pendiente de aprobación [skip ci]',
        content: Buffer.from(JSON.stringify(json, null, 2) + '\n', 'utf8').toString('base64'),
        sha,
        branch,
      }),
    });
    if (put.ok) return true;
    if (put.status === 409 || put.status === 422) continue; // conflicto: reintentar
    throw new Error(`GitHub PUT ${put.status}: ${await put.text()}`);
  }
  throw new Error('No se pudo guardar la reseña tras 3 intentos (conflictos).');
}

/* ── 2. Aviso por WhatsApp (CallMeBot, opcional) ─────────────── */
async function avisarWhatsApp(texto) {
  const phone = process.env.CALLMEBOT_PHONE;
  const apikey = process.env.CALLMEBOT_APIKEY;
  if (!phone || !apikey) return false;

  const url =
    'https://api.callmebot.com/whatsapp.php' +
    `?phone=${encodeURIComponent(phone)}` +
    `&text=${encodeURIComponent(texto.slice(0, 900))}` +
    `&apikey=${encodeURIComponent(apikey)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`CallMeBot ${r.status}: ${await r.text()}`);
  return true;
}

function mensajeContacto(d) {
  return [
    '*Nuevo mensaje en tusuynan.com*',
    `Nombre: ${limpiar(d.nombre, 80)}`,
    `Teléfono: ${limpiar(d.telefono, 30)}`,
    `Email: ${limpiar(d.email, 100)}`,
    `Interés: ${INTERES[d.interes] || limpiar(d.interes, 60) || '—'}`,
    `Mensaje: ${limpiar(d.mensaje, 500) || '—'}`,
  ].join('\n');
}

function mensajeResena(d, guardada) {
  return [
    '*Nueva reseña en tusuynan.com*',
    `${limpiar(d.nombre, 80)} — ${parseInt(d.valoracion, 10) || '?'}/5`,
    limpiar(d.texto, 500),
    guardada
      ? 'Para publicarla: tusuynan.com/admin → Testimonios → activa "Aprobada" → Publicar.'
      : 'No se pudo dejar en el panel; revísala en Netlify → Forms → resena.',
  ].join('\n');
}

/* ── Handler ─────────────────────────────────────────────────── */
exports.handler = async (event) => {
  let payload;
  try {
    payload = JSON.parse(event.body).payload;
  } catch (e) {
    return { statusCode: 400, body: 'Payload inválido' };
  }
  const form = payload.form_name;
  const d = payload.data || {};

  try {
    if (form === 'resena') {
      let guardada = false;
      try {
        guardada = await guardarResenaPendiente(d, payload.created_at);
      } catch (e) {
        console.error('Error guardando la reseña en GitHub:', e.message);
      }
      await avisarWhatsApp(mensajeResena(d, guardada)).catch(e =>
        console.error('Error enviando WhatsApp:', e.message));
    } else if (form === 'contacto') {
      await avisarWhatsApp(mensajeContacto(d)).catch(e =>
        console.error('Error enviando WhatsApp:', e.message));
    }
  } catch (e) {
    console.error('Error inesperado:', e);
  }

  // Siempre 200: el envío del formulario ya quedó registrado en Netlify.
  return { statusCode: 200, body: 'ok' };
};
