/* ================================================
   MAIN.JS — Lógica global del sitio
   · Carga de componentes (navbar / footer)
   · Hamburger menu
   · Scroll reveal
   · Navbar scroll shrink
   Tusuy Ñan
   ================================================ */

'use strict';

/* ── 1. CARGA DE COMPONENTES ──────────────────────
   Inyecta navbar.html y footer.html automáticamente
   en cualquier página que tenga los placeholders:
   <div id="navbar-placeholder"></div>
   <div id="footer-placeholder"></div>
   ────────────────────────────────────────────── */
async function loadComponent(id, url) {
  const el = document.getElementById(id);
  if (!el) return;
  try {
    const res  = await fetch(url);
    const html = await res.text();
    el.outerHTML = html;
    // Después de inyectar, inicializar el menú
    if (id === 'navbar-placeholder') initNavbar();
    // Marcar link activo
    markActiveNav();
  } catch (e) {
    console.warn(`No se pudo cargar ${url}`, e);
  }
}

/* ── 2. HAMBURGER MENU ────────────────────────── */
function initNavbar() {
  const toggle  = document.getElementById('navToggle');
  const menu    = document.getElementById('navMenu');
  const overlay = document.getElementById('navOverlay');
  if (!toggle || !menu) return;

  function openMenu() {
    toggle.classList.add('open');
    menu.classList.add('open');
    overlay?.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }

  function closeMenu() {
    toggle.classList.remove('open');
    menu.classList.remove('open');
    overlay?.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  toggle.addEventListener('click', () => {
    toggle.classList.contains('open') ? closeMenu() : openMenu();
  });

  overlay?.addEventListener('click', closeMenu);

  // Cerrar al hacer clic en un link
  menu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });

  // Cerrar con ESC
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeMenu();
  });
}

/* ── 3. NAVBAR SCROLL SHRINK ─────────────────── */
function initNavbarScroll() {
  const nav = document.querySelector('nav');
  if (!nav) return;

  let lastScroll = 0;

  window.addEventListener('scroll', () => {
    const current = window.scrollY;

    // Ocultar/mostrar al scroll rápido
    if (current > lastScroll && current > 120) {
      nav.style.transform = 'translateY(-100%)';
    } else {
      nav.style.transform = 'translateY(0)';
    }

    // Añadir clase scrolled para estilos adicionales
    nav.classList.toggle('scrolled', current > 40);

    lastScroll = current;
  }, { passive: true });
}

/* ── 4. SCROLL REVEAL ────────────────────────── */
function initScrollReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!items.length) return;

  const observer = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );

  items.forEach(el => observer.observe(el));
}

/* ── 5. MARCAR LINK ACTIVO EN NAV ────────────── */
function markActiveNav() {
  const path = window.location.pathname;
  document.querySelectorAll('.nav-menu a').forEach(link => {
    const href = link.getAttribute('href') || '';
    // Coincidencia exacta de pathname
    if (href && !href.includes('#') && path.endsWith(href.replace(/^\//, ''))) {
      link.classList.add('active');
    }
  });
}

/* ── 6. FORM BÁSICO ──────────────────────────── */
/* ── 6. FORMULARIOS (Netlify Forms) ───────────────
   Envía TODOS los formularios data-netlify de la
   página (contacto, resena, y los que se agreguen)
   por AJAX real a Netlify, sin recargar la página.
   Antes esto solo tomaba el PRIMER <form> del HTML
   con document.querySelector('form') y simulaba el
   envío con un setTimeout — nunca llegaba nada a
   Netlify. Corregido para recorrer todos los forms.
───────────────────────────────────────────────── */
function encodeFormData(form) {
  const data = new FormData(form);
  return new URLSearchParams(data).toString();
}

function initForm() {
  const forms = document.querySelectorAll('form[data-netlify]');
  if (!forms.length) return;

  forms.forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('.btn-submit');
      const original = btn ? btn.textContent : '';
      if (btn) {
        btn.textContent = 'Enviando...';
        btn.disabled = true;
        btn.style.background = '';
      }

      try {
        const res = await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: encodeFormData(form),
        });
        if (!res.ok) throw new Error('Respuesta de Netlify no OK: ' + res.status);

        if (btn) {
          btn.textContent = '¡Enviado! ✓';
          btn.style.background = '#2a6e3a';
        }
        form.reset();
        setTimeout(() => {
          if (btn) {
            btn.textContent = original;
            btn.style.background = '';
            btn.disabled = false;
          }
        }, 3000);
      } catch (err) {
        console.warn('Error al enviar el formulario:', err);
        if (btn) {
          btn.textContent = 'Error, intenta de nuevo';
          btn.disabled = false;
        }
        setTimeout(() => { if (btn) btn.textContent = original; }, 3000);
      }
    });
  });
}


/* ── 7. HERO FADE + PARALLAX AL SCROLL ──────────
   - La imagen de fondo se desvanece suavemente
     conforme el usuario baja la página.
   - Ligero efecto parallax (se mueve más lento
     que el scroll) para sensación de profundidad.
   - Se desactiva en móviles con prefers-reduced-motion.
───────────────────────────────────────────────── */
function initHeroScroll() {
  const hero    = document.getElementById('hero');
  const bgImg   = document.getElementById('heroBgImg');
  const hint    = document.querySelector('.hero-scroll-hint');
  if (!hero || !bgImg) return;

  // Respeta preferencia de movimiento reducido
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  let ticking = false;

  window.addEventListener('scroll', () => {
    if (ticking) return;
    requestAnimationFrame(() => {
      const scrollY    = window.scrollY;
      const heroH      = hero.offsetHeight;
      // Progreso: 0 (arriba del todo) → 1 (pie del hero)
      const progress   = Math.min(scrollY / heroH, 1);

      // 1. Fade: la imagen pasa de opacity 1 a 0
      //    empieza a desvanecerse desde el 20% del scroll
      const fadeStart  = 0.15;
      const fadeOpacity = progress < fadeStart
        ? 1
        : Math.max(0, 1 - (progress - fadeStart) / (1 - fadeStart));
      bgImg.style.opacity = fadeOpacity;

      // 2. Parallax suave: la imagen sube más despacio que la página
      //    (se mueve la mitad de velocidad del scroll)
      const parallaxY = scrollY * 0.35;
      bgImg.style.transform = `scale(1.08) translateY(${parallaxY}px)`;

      // 3. Ocultar el indicador de scroll tras empezar a bajar
      if (hint) {
        hint.style.opacity = progress > 0.08 ? '0' : '1';
      }

      ticking = false;
    });
    ticking = true;
  }, { passive: true });
}

/* ── 8. EVENTOS — carga dinámica ──────────────────
   Lee /data/eventos.json (una LISTA de eventos) y:
   - Elige como "próximo evento" el que tenga la fecha
     futura más cercana a hoy, y rellena la tarjeta.
   - El resto de eventos con fecha ya pasada se listan
     en "Eventos pasados" (ordenados del más reciente
     al más antiguo).
   Para agregar un evento nuevo: se agrega una entrada
   más en la lista desde /admin. No hace falta borrar
   los anteriores, el sistema los reclasifica solo
   según su fecha.
───────────────────────────────────────────────── */
function formatearFecha(iso, modo) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  if (modo === 'mes-anio') {
    return d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
      .replace(/^\w/, c => c.toUpperCase());
  }
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

async function loadEventos() {
  const cards = document.querySelectorAll('[data-evento-card]');
  const pasadosGrid = document.querySelector('[data-pasados-grid]');
  const pasadosWrap = document.querySelector('.eventos-pasados');
  if (!cards.length && !pasadosGrid) return;

  try {
    const res = await fetch('/data/eventos.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudo leer eventos.json');
    const data = await res.json();
    const lista = Array.isArray(data.eventos) ? data.eventos : [];

    const ahora = new Date();
    const conFecha = lista
      .filter(e => e.fecha && !isNaN(new Date(e.fecha)))
      .map(e => ({ ...e, _fecha: new Date(e.fecha) }));

    const futuros = conFecha.filter(e => e._fecha >= ahora).sort((a, b) => a._fecha - b._fecha);
    const pasados = conFecha.filter(e => e._fecha < ahora).sort((a, b) => b._fecha - a._fecha);
    const proximo = futuros[0];

    // ── Próximo evento ──
    if (proximo) {
      cards.forEach(card => {
        const set = (selector, value, attr) => {
          const el = card.querySelector(selector);
          if (!el || value == null) return;
          if (attr) el.setAttribute(attr, value);
          else el.textContent = value;
        };

        set('[data-evento-etiqueta]', proximo.etiqueta);
        set('[data-evento-titulo]', proximo.titulo);
        set('[data-evento-fecha]', formatearFecha(proximo.fecha, 'completa'));
        set('[data-evento-lugar]', proximo.lugar);
        set('[data-evento-plazas]', proximo.plazas);
        set('[data-evento-desc]', proximo.descripcion);

        // Botón "Comprar entradas": solo aparece si el evento tiene enlace
        // (campo "Link para comprar entradas" en /admin). Solo se aceptan http(s).
        const entradasBtn = card.querySelector('[data-evento-entradas]');
        const linkEntradas = (proximo.linkEntradas || '').trim();
        const hayEntradas = /^https?:\/\//i.test(linkEntradas);
        if (entradasBtn) {
          if (hayEntradas) {
            entradasBtn.setAttribute('href', linkEntradas);
            entradasBtn.textContent = proximo.textoEntradas || 'Comprar entradas →';
            entradasBtn.style.display = '';
          } else {
            entradasBtn.style.display = 'none';
          }
        }

        const linkBtn = card.querySelector('[data-evento-link]');
        if (linkBtn) {
          // Con entradas a la venta, "Reservar plaza" pasa a botón secundario
          linkBtn.classList.toggle('btn-oro', !hayEntradas);
          linkBtn.classList.toggle('btn-outline', hayEntradas);
          if (proximo.linkReserva) linkBtn.setAttribute('href', proximo.linkReserva);
          if (proximo.textoReserva) linkBtn.textContent = proximo.textoReserva;
        }

        const flyerImg = card.querySelector('[data-evento-flyer-img]');
        if (flyerImg && proximo.flyer) {
          flyerImg.src = proximo.flyer;
          flyerImg.closest('.evento-flyer')?.classList.remove('flyer-placeholder');
        }
      });
    } else {
      // No hay ningún evento futuro cargado: se muestra un aviso genérico
      cards.forEach(card => {
        card.querySelector('[data-evento-etiqueta]')?.replaceChildren('Agenda');
        card.querySelector('[data-evento-titulo]')?.replaceChildren('Sin eventos programados por ahora');
        card.querySelector('[data-evento-fecha]')?.replaceChildren('—');
        card.querySelector('[data-evento-desc]')?.replaceChildren('Síguenos para enterarte del próximo espectáculo.');
      });
    }

    // ── Eventos pasados ──
    if (pasadosGrid) {
      if (!pasados.length) {
        pasadosWrap && (pasadosWrap.style.display = 'none');
      } else {
        pasadosGrid.innerHTML = pasados.map(e => `
          <div class="pasado-card">
            <div class="pasado-flyer">
              ${e.flyer ? `<img src="${e.flyer}" alt="${(e.titulo || '').replace(/"/g, '')}" loading="lazy" onerror="this.style.display='none'" />` : ''}
            </div>
            <div class="pasado-info">
              <div class="pasado-fecha">${formatearFecha(e.fecha, 'mes-anio')}</div>
              <div class="pasado-nombre">${(e.titulo || '').replace(/</g, '&lt;')}</div>
              <div class="pasado-desc">${(e.descripcion || '').replace(/</g, '&lt;')}</div>
            </div>
          </div>
        `).join('');
      }
    }
  } catch (e) {
    // Si falla la carga, se queda el contenido estático que ya está en el HTML
    console.warn('No se pudieron cargar los eventos dinámicamente:', e);
  }
}

/* ── 8b. TOGGLE "Ver eventos pasados" ─────────────── */
function initPasadosToggle() {
  const btn = document.getElementById('pasadosToggle');
  const lista = document.getElementById('pasadosLista');
  if (!btn || !lista) return;

  btn.addEventListener('click', () => {
    const abierto = lista.classList.toggle('open');
    btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    lista.setAttribute('aria-hidden', abierto ? 'false' : 'true');
    btn.querySelector('.pasados-toggle-label').textContent =
      abierto ? 'Ocultar eventos pasados' : 'Ver eventos pasados';
  });
}


/* ── 9. TESTIMONIOS — carga dinámica ──────────────
   Lee /data/testimonios.json y pinta las tarjetas
   de reseñas aprobadas. Para publicar una reseña
   nueva: revísala en el panel de Netlify Forms y
   agrégala aquí (a mano o desde /admin).
───────────────────────────────────────────────── */
function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadTestimonios() {
  const grid = document.querySelector('[data-testimonios-grid]');
  if (!grid) return;

  try {
    const res = await fetch('/data/testimonios.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudo leer testimonios.json');
    const data = await res.json();
    const todos = Array.isArray(data.testimonios) ? data.testimonios : [];
    // Solo se muestran las reseñas aprobadas. Las que llegan del formulario
    // entran con "aprobado: false" y se publican desde /admin → Testimonios.
    // Las antiguas, sin ese campo, se consideran aprobadas.
    const lista = todos.filter(t => t && t.aprobado !== false);

    if (!lista.length) {
      grid.closest('#testimonios')?.querySelector('.section-header')?.insertAdjacentHTML(
        'beforeend',
        '<p class="testimonios-vacio">Todavía no hay reseñas publicadas. ¡Sé el primero en dejar la tuya!</p>'
      );
      return;
    }

    grid.innerHTML = lista.map(t => {
      const n = Math.max(1, Math.min(5, Number(t.valoracion) || 5));
      const estrellas = '★'.repeat(n) + '☆'.repeat(5 - n);
      return `
        <div class="testimonio-card reveal">
          <div class="testimonio-estrellas" aria-label="${n} de 5 estrellas">${estrellas}</div>
          <p class="testimonio-texto">"${escapeHtml(t.texto)}"</p>
          <div class="testimonio-autor">${escapeHtml(t.nombre)}</div>
          ${t.actividad ? `<div class="testimonio-actividad">${escapeHtml(t.actividad)}</div>` : ''}
        </div>
      `;
    }).join('');

    // Vuelve a activar la animación reveal para las tarjetas recién insertadas
    initScrollReveal();
  } catch (e) {
    console.warn('No se pudieron cargar los testimonios:', e);
  }
}

/* ── INIT ─────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  // Cargar componentes (si existen los placeholders)
  loadComponent('navbar-placeholder', '/components/navbar.html');
  loadComponent('footer-placeholder', '/components/footer.html');
  loadComponent('whatsapp-placeholder', '/components/whatsapp-float.html');

  // Si el navbar ya está en el HTML (no placeholder), inicializar directo
  if (document.getElementById('navToggle')) {
    initNavbar();
    markActiveNav();
  }

  initNavbarScroll();
  initHeroScroll();
  initScrollReveal();
  initForm();
  loadEventos();
  initPasadosToggle();
  loadTestimonios();
});
