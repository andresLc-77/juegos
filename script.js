/* ============================================
   QUEST SOLVER — JavaScript
   Lógica del juego + llamadas a Anthropic API
============================================ */

// ---- Estado del juego ----
const state = {
  xp: 0,
  logros: 0,
  energia: 100,
  misionesCompletadas: 0,
  categorias: new Set(),
  historial: [],
  categoriaActual: 'trabajo',
  dificultadActual: 1,
  misionActual: null,
  esperandoRespuesta: false,
};

// ---- Configuración de avatares por categoría ----
const avatares = {
  trabajo: '🧙',
  relaciones: '🧝',
  finanzas: '🧛',
  salud: '🏹',
  estudio: '🧑‍💻',
  personal: '⚔️',
};

const nombresHero = {
  trabajo: 'Maestro Gremial',
  relaciones: 'Embajador Élfico',
  finanzas: 'Contador de Dragones',
  salud: 'Guardián del Templo',
  estudio: 'Archimago del Conocimiento',
  personal: 'Guerrero Interior',
};

// ---- Logros ----
const LOGROS = {
  first:   { id: 'first',   cond: () => state.misionesCompletadas >= 1,               label: 'Primera misión' },
  three:   { id: 'three',   cond: () => state.misionesCompletadas >= 3,               label: '3 misiones completadas' },
  five:    { id: 'five',    cond: () => state.misionesCompletadas >= 5,               label: '5 misiones completadas' },
  epic:    { id: 'epic',    cond: () => state.dificultadActual === 3 && state.misionesCompletadas >= 1, label: 'Misión épica' },
  diverse: { id: 'diverse', cond: () => state.categorias.size >= 3,                  label: 'Explorador de categorías' },
  ten:     { id: 'ten',     cond: () => state.misionesCompletadas >= 10,              label: '10 misiones completadas' },
};

// ---- Inicialización ----
document.addEventListener('DOMContentLoaded', () => {
  crearParticulas();
  bindEventos();
});

function crearParticulas() {
  const container = document.getElementById('particles');
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.cssText = `
      left: ${Math.random() * 100}%;
      width: ${1 + Math.random() * 3}px;
      height: ${1 + Math.random() * 3}px;
      animation-duration: ${8 + Math.random() * 16}s;
      animation-delay: ${Math.random() * 10}s;
      opacity: ${0.1 + Math.random() * 0.5};
    `;
    container.appendChild(p);
  }
}

function bindEventos() {
  // Botón de inicio
  document.getElementById('btn-start').addEventListener('click', () => {
    const intro = document.getElementById('screen-intro');
    const game  = document.getElementById('screen-game');
    intro.classList.add('fade-out');
    setTimeout(() => {
      intro.style.display = 'none';
      game.style.display = 'flex';
      requestAnimationFrame(() => game.style.opacity = '1');
    }, 500);
  });

  // Categorías
  document.querySelectorAll('.cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.categoriaActual = btn.dataset.cat;
      actualizarAvatar();
    });
  });

  // Dificultad
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.dificultadActual = parseInt(btn.dataset.diff);
    });
  });

  // Botón analizar
  document.getElementById('btn-solve').addEventListener('click', analizarMision);

  // Botón completar
  document.getElementById('btn-complete').addEventListener('click', completarMision);

  // Modal cerrar
  document.getElementById('modal-close').addEventListener('click', cerrarModal);

  // Reset
  document.getElementById('btn-reset').addEventListener('click', resetearMision);

  // Guardar
  document.getElementById('btn-save').addEventListener('click', guardarEnHistorial);

  // Compartir
  document.getElementById('btn-share').addEventListener('click', compartirMision);
}

function actualizarAvatar() {
  const cat = state.categoriaActual;
  document.getElementById('hero-avatar').textContent = avatares[cat] || '🧙';
  document.getElementById('hero-name').textContent    = nombresHero[cat] || 'Aventurero';
}

// ---- Análisis principal (llama a la IA) ----
async function analizarMision() {
  const problema = document.getElementById('problem-input').value.trim();
  if (!problema) {
    pulsarError(document.getElementById('problem-input'));
    return;
  }
  if (state.esperandoRespuesta) return;

  state.esperandoRespuesta = true;
  const btnSolve = document.getElementById('btn-solve');
  const btnText  = document.getElementById('btn-solve-text');

  // UI de carga
  btnSolve.disabled = true;
  btnText.innerHTML = `<span class="loading-dots"><span></span><span></span><span></span></span> Analizando...`;
  document.getElementById('result-placeholder').style.display = 'flex';
  document.getElementById('result-content').classList.add('hidden');
  document.getElementById('quest-status').textContent = '⏳ Consultando al Oráculo...';

  const diffLabel = ['', 'Fácil', 'Media', 'Épica'][state.dificultadActual];

  const prompt = `Eres un consejero sabio de un mundo de fantasía RPG. El jugador viene a ti con un problema de la vida real.
  
Problema del jugador: "${problema}"
Categoría: ${state.categoriaActual}
Dificultad percibida: ${diffLabel}

Responde ÚNICAMENTE en el siguiente formato JSON (sin texto adicional, sin backticks):
{
  "titulo": "Título épico y motivador de la misión en máximo 8 palabras (en español, tono de aventura)",
  "diagnostico": "2-3 oraciones analizando el problema desde una perspectiva empática y estratégica. Usa lenguaje claro pero con toque de sabiduría.",
  "pasos": [
    "Primer paso concreto y accionable",
    "Segundo paso concreto y accionable",
    "Tercer paso concreto y accionable",
    "Cuarto paso (si aplica)",
    "Quinto paso (si aplica)"
  ],
  "obstaculos": [
    "Primer obstáculo probable y cómo anticiparlo brevemente",
    "Segundo obstáculo probable"
  ],
  "habilidad": "Nombre de la habilidad desbloqueada: descripción breve de lo que el jugador habrá aprendido al resolver esto (máximo 2 oraciones)"
}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data = await response.json();
    const texto = data.content?.map(b => b.text || '').join('') || '';

    let resultado;
    try {
      const clean = texto.replace(/```json|```/g, '').trim();
      resultado = JSON.parse(clean);
    } catch {
      throw new Error('No se pudo parsear la respuesta de la IA.');
    }

    state.misionActual = { problema, categoria: state.categoriaActual, dificultad: state.dificultadActual, resultado };
    mostrarResultado(resultado);
    document.getElementById('quest-status').textContent = '⚔️ Misión en curso';

  } catch (err) {
    console.error(err);
    mostrarError('Hubo un error al consultar al Oráculo. Revisa tu conexión e intenta de nuevo.');
    document.getElementById('quest-status').textContent = '❌ Error en la conexión';
  } finally {
    state.esperandoRespuesta = false;
    btnSolve.disabled = false;
    btnText.innerHTML = '⚔️ Analizar Misión';
  }
}

function mostrarResultado(r) {
  document.getElementById('result-placeholder').style.display = 'none';
  const content = document.getElementById('result-content');
  content.classList.remove('hidden');

  document.getElementById('result-quest-title').textContent = r.titulo || 'Misión Sin Nombre';
  document.getElementById('result-diagnosis').textContent   = r.diagnostico || '';

  const stepsList = document.getElementById('result-steps');
  stepsList.innerHTML = '';
  (r.pasos || []).forEach(paso => {
    const li = document.createElement('li');
    li.textContent = paso;
    stepsList.appendChild(li);
  });

  const obstList = document.getElementById('result-obstacles');
  obstList.innerHTML = '';
  (r.obstaculos || []).forEach(obs => {
    const li = document.createElement('li');
    li.textContent = obs;
    obstList.appendChild(li);
  });

  document.getElementById('result-skill').textContent = r.habilidad || '';
}

function mostrarError(msg) {
  document.getElementById('result-placeholder').style.display = 'flex';
  document.getElementById('result-placeholder').innerHTML = `
    <div class="placeholder-icon">⚠️</div>
    <p style="color: #e84040;">${msg}</p>
  `;
}

// ---- Completar misión ----
function completarMision() {
  if (!state.misionActual) return;

  const xpGanado = [0, 25, 40, 60][state.dificultadActual];
  state.xp = Math.min(100, state.xp + xpGanado);
  state.misionesCompletadas++;
  state.categorias.add(state.categoriaActual);
  state.energia = Math.max(0, state.energia - 10);

  // Guardar automáticamente en historial
  guardarEnHistorial(true);

  actualizarHUD();
  verificarLogros();
  mostrarModalCompletado(xpGanado);

  document.getElementById('quest-status').textContent = '✅ Misión completada';

  // Si llega a 100 XP, nivel up
  if (state.xp >= 100) {
    setTimeout(() => {
      state.xp = 0;
      actualizarHUD();
    }, 1200);
  }
}

function mostrarModalCompletado(xpGanado) {
  const msg = [
    '¡Bienvenido al siguiente nivel de tu aventura!',
    '¡Tu sabiduría crece con cada misión superada!',
    '¡Los héroes se forjan en los desafíos diarios!',
  ][Math.floor(Math.random() * 3)];

  document.getElementById('modal-msg').textContent     = msg;
  document.getElementById('modal-xp-gain').textContent = xpGanado;
  document.getElementById('modal-complete').classList.remove('hidden');
}

function cerrarModal() {
  document.getElementById('modal-complete').classList.add('hidden');
}

// ---- Historial ----
function guardarEnHistorial(completada = false) {
  if (!state.misionActual) return;

  const entrada = {
    id: Date.now(),
    titulo: state.misionActual.resultado.titulo,
    categoria: state.misionActual.categoria,
    dificultad: state.misionActual.dificultad,
    completada,
    fecha: new Date().toLocaleDateString('es-CO'),
  };

  state.historial.unshift(entrada);
  renderHistorial();

  document.getElementById('log-empty').style.display = 'none';
}

function renderHistorial() {
  const lista = document.getElementById('log-list');
  lista.innerHTML = '';

  state.historial.slice(0, 8).forEach(item => {
    const div = document.createElement('div');
    div.className = `log-item${item.completada ? ' completed' : ''}`;
    div.innerHTML = `
      <div class="log-item-title">${item.titulo}</div>
      <div class="log-item-meta">
        <span>${item.categoria}</span>
        <span>${item.fecha}</span>
      </div>
    `;
    lista.appendChild(div);
  });
}

// ---- Logros ----
function verificarLogros() {
  let nuevos = 0;
  document.querySelectorAll('.ach-badge').forEach(badge => {
    const id = badge.dataset.ach;
    const logro = LOGROS[id];
    if (logro && logro.cond() && badge.classList.contains('locked')) {
      badge.classList.remove('locked');
      badge.classList.add('unlocked');
      badge.title = logro.label + ' ✓';
      nuevos++;
      state.logros++;
    }
  });

  if (nuevos > 0) actualizarHUD();
}

// ---- HUD ----
function actualizarHUD() {
  const xpBar = document.getElementById('xp-bar');
  xpBar.style.width = state.xp + '%';
  document.getElementById('xp-val').textContent       = state.xp;
  document.getElementById('stat-energia').textContent = state.energia;
  document.getElementById('stat-logros').textContent  = state.logros;
}

// ---- Reset ----
function resetearMision() {
  state.misionActual = null;
  state.esperandoRespuesta = false;

  document.getElementById('problem-input').value = '';
  document.getElementById('result-content').classList.add('hidden');
  document.getElementById('result-placeholder').style.display = 'flex';
  document.getElementById('result-placeholder').innerHTML = `
    <div class="placeholder-icon">🔮</div>
    <p>Describe tu misión y pulsa <strong>Analizar</strong> para recibir tu estrategia de héroe.</p>
  `;
  document.getElementById('quest-status').textContent = 'Sin misión activa';
}

// ---- Compartir ----
function compartirMision() {
  if (!state.misionActual) return;
  const titulo = state.misionActual.resultado.titulo;
  const texto  = `🗺️ Estoy resolviendo mi misión: "${titulo}" con Quest Solver!`;

  if (navigator.share) {
    navigator.share({ title: 'Quest Solver', text: texto });
  } else {
    navigator.clipboard.writeText(texto).then(() => {
      const btn = document.getElementById('btn-share');
      btn.textContent = '✅ Copiado!';
      setTimeout(() => { btn.textContent = '📤 Compartir'; }, 2000);
    });
  }
}

// ---- Animación de error en input ----
function pulsarError(el) {
  el.style.borderColor = '#e84040';
  el.style.boxShadow   = '0 0 0 3px rgba(232,64,64,0.2)';
  el.focus();
  setTimeout(() => {
    el.style.borderColor = '';
    el.style.boxShadow   = '';
  }, 1500);
}
