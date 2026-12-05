// ==========================================
// 1. CARGA DINÁMICA DE SECCIONES Y NAVEGACIÓN
// ==========================================
const SECCIONES_DISPONIBLES = [
    'inicio',
    'sobre-mi',
    'conocimientos',
    'curriculum',
    'certificaciones',
    'portafolio',
    'soluciones',
    'desarrollo-web',
    'contacto'
];

const cacheSecciones = new Map();

async function cargarSeccion(idPantalla) {
    if (!SECCIONES_DISPONIBLES.includes(idPantalla)) return null;

    const existente = document.getElementById(idPantalla);
    if (existente) return existente;

    if (!cacheSecciones.has(idPantalla)) {
        const promesa = fetch(`secciones/${idPantalla}.html`, { cache: 'no-cache' })
            .then(resp => {
                if (!resp.ok) {
                    throw new Error(`No se pudo cargar secciones/${idPantalla}.html (${resp.status})`);
                }
                return resp.text();
            })
            .then(html => {
                const contenedor = document.getElementById('contenido-dinamico') || document.querySelector('main.content');
                if (contenedor && !document.getElementById(idPantalla)) {
                    contenedor.insertAdjacentHTML('beforeend', html);
                }
                return document.getElementById(idPantalla);
            })
            .catch(err => {
                cacheSecciones.delete(idPantalla);
                console.error(err);
                return null;
            });

        cacheSecciones.set(idPantalla, promesa);
    }

    return cacheSecciones.get(idPantalla);
}

async function cambiarPantalla(idPantalla, botonPresionado, actualizarHash = true) {
    const pantallaObjetivo = await cargarSeccion(idPantalla);
    if (!pantallaObjetivo) return;

    // Ocultar todas las pantallas y mostrar la seleccionada
    const pantallas = document.querySelectorAll('.pantalla');
    pantallas.forEach(p => p.classList.remove('activa'));
    pantallaObjetivo.classList.add('activa');

    // Actualizar estado activo en los botones del menú
    const botones = document.querySelectorAll('.btn-nav');
    botones.forEach(b => b.classList.remove('active-nav'));

    let botonActivo = (botonPresionado && botonPresionado.classList.contains('btn-nav'))
        ? botonPresionado
        : Array.from(botones).find(b => (b.getAttribute('onclick') || '').includes(`'${idPantalla}'`));

    if (botonActivo) {
        botonActivo.classList.add('active-nav');
    }

    // Subir automáticamente al inicio de la página
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Actualizar hash en la URL para permitir enlaces directos y botón "Atrás"
    if (actualizarHash && window.location.hash !== `#${idPantalla}`) {
        history.pushState(null, '', `#${idPantalla}`);
    }
}

// Sincronizar con el botón Atrás / Adelante del navegador
window.addEventListener('hashchange', () => {
    const id = window.location.hash.replace('#', '');
    if (id && SECCIONES_DISPONIBLES.includes(id)) {
        cambiarPantalla(id, null, false);
    } else if (!id) {
        cambiarPantalla('inicio', null, false);
    }
});

// ==========================================
// 2. SISTEMA DE VENTANAS EMERGENTES (MODALES)
// ==========================================
function abrirModal(idModal) {
    const modal = document.getElementById(idModal);
    if (modal) {
        modal.style.display = 'flex';
    }
}

function cerrarModal(idModal) {
    const modal = document.getElementById(idModal);
    if (modal) {
        modal.style.display = 'none';
    }
}

function cerrarTodosLosModales() {
    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.style.display = 'none';
    });
}

// Cerrar modal al hacer clic en el fondo oscuro
window.addEventListener('click', (event) => {
    if (event.target.classList.contains('modal-overlay')) {
        event.target.style.display = 'none';
    }
});

// Cerrar modales o menú móvil con la tecla Escape
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        cerrarTodosLosModales();
        document.querySelector('.sidebar')?.classList.remove('open');
        document.querySelector('.overlay-menu')?.classList.remove('open');
    }
});

// ==========================================
// 3. MENÚ RESPONSIVO (MÓVILES) E INICIALIZACIÓN
// ==========================================
function toggleMenu() {
    document.querySelector('.sidebar').classList.toggle('open');
    document.querySelector('.overlay-menu').classList.toggle('open');
}

document.addEventListener('DOMContentLoaded', () => {
    // Cargar la sección indicada en el #hash o 'inicio' por defecto
    const hashInicial = window.location.hash.replace('#', '');
    const seccionInicial = SECCIONES_DISPONIBLES.includes(hashInicial) ? hashInicial : 'inicio';
    cambiarPantalla(seccionInicial, null, false);

    // Cerrar el menú móvil al hacer clic en cualquier botón de navegación
    document.querySelectorAll('.btn-nav, .btn-contacto').forEach(btn => {
        btn.addEventListener('click', () => {
            if (window.innerWidth <= 850) {
                document.querySelector('.sidebar').classList.remove('open');
                document.querySelector('.overlay-menu').classList.remove('open');
            }
        });
    });

    // Iniciar efectos de fondo (Parallax + Canvas interactivo)
    iniciarEfectosFondo();
});

// ==========================================
// 4. EFECTOS DE FONDO: PARALLAX + CANVAS INTERACTIVO
// ==========================================
function iniciarEfectosFondo() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 4.1 Parallax suave al hacer scroll y mover el ratón
    const capasParallax = document.querySelectorAll('[data-parallax]');
    let scrollY = window.scrollY || 0;
    let mouseOffsetX = 0;
    let mouseOffsetY = 0;

    function actualizarParallax() {
        capasParallax.forEach(capa => {
            const factor = parseFloat(capa.getAttribute('data-parallax')) || 0;
            const yScroll = -scrollY * factor * 0.45;
            const xMouse = mouseOffsetX * factor * 35;
            const yMouse = mouseOffsetY * factor * 25;
            capa.style.transform = `translate3d(${xMouse.toFixed(1)}px, ${(yScroll + yMouse).toFixed(1)}px, 0)`;
        });
    }

    if (!reduceMotion && capasParallax.length > 0) {
        window.addEventListener('scroll', () => {
            scrollY = window.scrollY || 0;
            actualizarParallax();
        }, { passive: true });

        window.addEventListener('mousemove', (e) => {
            mouseOffsetX = (e.clientX / window.innerWidth) - 0.5;
            mouseOffsetY = (e.clientY / window.innerHeight) - 0.5;
            actualizarParallax();
        }, { passive: true });
    }

    // 4.2 Red de partículas interactiva en Canvas (sutil y ligera)
    const canvas = document.getElementById('bg-particles');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let particles = [];
    const mouse = { x: null, y: null, radius: 145 };

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
        const count = width < 768 ? 20 : 42;
        particles = Array.from({ length: count }, (_, i) => ({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.35,
            vy: (Math.random() - 0.5) * 0.35,
            r: Math.random() * 1.6 + 0.9,
            color: i % 3 === 0 ? '0, 200, 83' : '0, 150, 255'
        }));
    }

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
    }, { passive: true });
    window.addEventListener('mouseleave', () => {
        mouse.x = null;
        mouse.y = null;
    });

    function dibujar() {
        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];

            if (!reduceMotion) {
                p.x += p.vx;
                p.y += p.vy;

                if (p.x < 0 || p.x > width) p.vx *= -1;
                if (p.y < 0 || p.y > height) p.vy *= -1;
            }

            // Punto de partícula
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${p.color}, 0.32)`;
            ctx.fill();

            // Conexiones suaves entre partículas cercanas
            for (let j = i + 1; j < particles.length; j++) {
                const q = particles[j];
                const dx = p.x - q.x;
                const dy = p.y - q.y;
                const dist = Math.hypot(dx, dy);
                if (dist < 130) {
                    const alpha = (1 - dist / 130) * 0.11;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(q.x, q.y);
                    ctx.strokeStyle = `rgba(0, 150, 255, ${alpha.toFixed(3)})`;
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }
            }

            // Interacción sutil con el cursor
            if (mouse.x !== null && mouse.y !== null) {
                const dx = p.x - mouse.x;
                const dy = p.y - mouse.y;
                const dist = Math.hypot(dx, dy);
                if (dist < mouse.radius) {
                    const alpha = (1 - dist / mouse.radius) * 0.18;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(mouse.x, mouse.y);
                    ctx.strokeStyle = `rgba(0, 200, 83, ${alpha.toFixed(3)})`;
                    ctx.lineWidth = 0.9;
                    ctx.stroke();
                }
            }
        }

        if (!reduceMotion) {
            requestAnimationFrame(dibujar);
        }
    }

    resize();
    dibujar();
}
