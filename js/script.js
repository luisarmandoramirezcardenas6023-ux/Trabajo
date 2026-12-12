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
    // 'desarrollo-web', // Oculta temporalmente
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
});

// ==========================================
// 4. FILTRO Y BUSCADOR DE ACTIVIDADES EMPRESARIALES
// ==========================================
let categoriaActividadActiva = 'todas';

function normalizarTexto(str) {
    return (str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function seleccionarCategoriaActividad(categoria, boton) {
    categoriaActividadActiva = categoria;
    document.querySelectorAll('.emp-filter-btn').forEach(b => b.classList.remove('active'));
    if (boton) boton.classList.add('active');
    aplicarFiltroActividades();
}

function aplicarFiltroActividades() {
    const input = document.getElementById('empSearch');
    const texto = normalizarTexto(input ? input.value.trim() : '');
    const tarjetas = document.querySelectorAll('.emp-card');
    let visibles = 0;

    tarjetas.forEach(card => {
        const cat = card.getAttribute('data-cat') || '';
        const contenido = normalizarTexto(card.textContent);
        const okCat = categoriaActividadActiva === 'todas' || cat === categoriaActividadActiva;
        const okTxt = !texto || contenido.includes(texto);
        const mostrar = okCat && okTxt;
        card.classList.toggle('hidden', !mostrar);
        card.style.display = mostrar ? '' : 'none';
        if (mostrar) visibles++;
    });

    const contador = document.getElementById('empCount');
    if (contador) {
        contador.textContent = visibles === 0
            ? 'Sin resultados para esa búsqueda'
            : `Mostrando ${visibles} de ${tarjetas.length} actividades`;
    }
}

window.seleccionarCategoriaActividad = seleccionarCategoriaActividad;
window.aplicarFiltroActividades = aplicarFiltroActividades;

// Delegación de eventos (respaldo automático para contenido cargado dinámicamente)
document.addEventListener('input', (event) => {
    if (event.target && event.target.id === 'empSearch') {
        aplicarFiltroActividades();
    }
});

document.addEventListener('click', (event) => {
    const btn = event.target?.closest?.('.emp-filter-btn');
    if (btn && btn.dataset.filter) {
        seleccionarCategoriaActividad(btn.dataset.filter, btn);
    }
});
