// Minimal, quiet interactions. All visuals live in style.css.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const navbar = document.querySelector('.navbar');

// ---------- Navbar border on scroll ----------
function onScroll() {
    if (navbar) navbar.classList.toggle('scrolled', window.pageYOffset > 20);
}
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ---------- Smooth anchor links (safe for href="#") ----------
document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
        const href = link.getAttribute('href');
        if (!href || href.length < 2) return;
        const target = document.querySelector(href);
        if (target) {
            e.preventDefault();
            target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        }
    });
});

// ---------- Scroll reveal (classes are removed after, so hovers stay normal) ----------
if (!reduceMotion && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target;
            observer.unobserve(el);
            el.classList.add('visible');
            setTimeout(() => el.classList.remove('reveal', 'visible'), 700);
        }
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

    document.querySelectorAll(
        '.fact-card, .project-card, .interest-card, .education-item, .experience-item, ' +
        '.activity-item, .quality-item, .section-title, .stat'
    ).forEach((el) => {
        el.classList.add('reveal');
        observer.observe(el);
    });

    // Stat counters (skips non-numeric values)
    const counters = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target;
            counters.unobserve(el);
            const end = parseInt(el.textContent, 10);
            if (Number.isNaN(end)) continue;
            const suffix = el.textContent.replace(/[0-9]/g, '');
            let start = null;
            const step = (ts) => {
                if (start === null) start = ts;
                const p = Math.min((ts - start) / 1200, 1);
                el.textContent = Math.floor((1 - (1 - p) * (1 - p)) * end) + suffix;
                if (p < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        }
    });
    document.querySelectorAll('.stat-number').forEach((el) => counters.observe(el));
}

// ---------- Mobile nav ----------
const navMenu = document.querySelector('.nav-menu');
const navContainer = document.querySelector('.nav-container');

if (navMenu && navContainer) {
    const toggle = document.createElement('button');
    toggle.className = 'nav-toggle';
    toggle.setAttribute('aria-label', 'Toggle menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<span></span><span></span><span></span>';
    navContainer.appendChild(toggle);

    const setOpen = (open) => {
        navMenu.classList.toggle('open', open);
        toggle.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', () => setOpen(!navMenu.classList.contains('open')));
    navMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    window.addEventListener('resize', () => { if (window.innerWidth > 768) setOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
}
