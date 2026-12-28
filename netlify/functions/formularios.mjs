/* ================================================
   Se ejecuta sola cada vez que Netlify recibe un
   formulario válido (no spam). Tusuy Ñan
   · Reseñas: las guarda como PENDIENTES en
     testimonios.json para aprobarlas desde /admin.
   · Avisa por WhatsApp (opcional, vía CallMeBot).
   Variables de entorno (en Netlify):
     GITHUB_TOKEN, GITHUB_REPO ("usuario/repositorio")
     CALLMEBOT_PHONE, CALLMEBOT_APIKEY  (opcionales)
   El email del visitante NO se guarda en el repositorio.
   ================================================ */

const ARCHIVO = 'tusuy-nan/data/testimonios.json';
const RAMA = 'main';

const limpiar = (v, max) => String(v ?? '').trim().slice(0, max);

async function guardarResena(datos) {
  const { GITHUB_TOKEN, GITHUB_REPO } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_REPO) {
    throw new Error('Faltan las variables GITHUB_TOKEN o GITHUB_REPO');
  }

  const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/${ARCHIVO}`;
  const headers = {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'tusuy-nan-web',
  };

  const resena = {
    publicado: false,
    fecha: new Date().toISOString().slice(0, 10),
    nombre: limpiar(datos.nombre, 80),
    actividad: limpiar(datos.actividad, 80),
    valoracion: Math.min(5, Math.max(1, parseInt(datos.valoracion, 10) || 5)),
    texto: limpiar(datos.texto, 1500),
  };

  // Reintenta si el archivo cambió mientras tanto (409)
  for (let intento = 0; intento < 3; intento++) {
    const lectura = await fetch(`${url}?ref=${RAMA}`, { headers });
    if (!lectura.ok) throw new Error(`GitHub lectura: ${lectura.status}`);
    const actual = await lectura.json();
    const data = JSON.parse(Buffer.from(actual.content, 'base64').toString('utf8'));
    data.testimonios = [...(data.testimonios || []), resena];

    const escritura = await fetch(url, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        // [skip netlify]: no gasta un despliegue por una reseña sin aprobar
        message: 'Nueva reseña pendiente de aprobación [skip netlify]',
        content: Buffer.from(JSON.stringify(data, null, 2) + '\n').toString('base64'),
        sha: actual.sha,
        branch: RAMA,
      }),
    });
    if (escritura.ok) return;
    if (escritura.status !== 409) throw new Error(`GitHub escritura: ${escritura.status}`);
  }
  throw new Error('No se pudo guardar la reseña tras 3 intentos');
}

async function avisarWhatsApp(texto) {
  const { CALLMEBOT_PHONE, CALLMEBOT_APIKEY } = process.env;
  if (!CALLMEBOT_PHONE || !CALLMEBOT_APIKEY) return;

  // Solo un aviso: los datos personales viajan por el correo, no por aquí
  const params = new URLSearchParams({
    phone: CALLMEBOT_PHONE,
    apikey: CALLMEBOT_APIKEY,
    text: texto,
  });
  const res = await fetch(`https://api.callmebot.com/whatsapp.php?${params}`);
  if (!res.ok) throw new Error(`CallMeBot: ${res.status}`);
}

export default {
  async formSubmitted(event) {
    const datos = event.data || {};
    const esResena = datos['form-name'] === 'resena' || ('texto' in datos && 'valoracion' in datos);

    const tareas = [
      avisarWhatsApp(esResena
        ? 'Tusuy Ñan: nueva reseña pendiente de aprobar en /admin'
        : 'Tusuy Ñan: nuevo mensaje desde la web. Revisa tu correo.'),
    ];
    if (esResena) tareas.push(guardarResena(datos));

    // Si una tarea falla, la otra se completa igualmente
    for (const r of await Promise.allSettled(tareas)) {
      if (r.status === 'rejected') console.error(r.reason.message);
    }
  },
};
