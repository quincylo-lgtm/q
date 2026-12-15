// Mobile menu only. Everything else on the site is plain HTML and CSS.
(function () {
    var bar = document.querySelector('.bar');
    var nav = document.querySelector('.site-nav');
    if (!bar || !nav) return;

    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle';
    toggle.textContent = 'Menu';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'site-nav');
    bar.insertBefore(toggle, nav);

    function setOpen(open) {
        nav.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? 'Close' : 'Menu';
    }

    toggle.addEventListener('click', function () {
        setOpen(!nav.classList.contains('open'));
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') setOpen(false);
    });

    window.matchMedia('(min-width: 721px)').addEventListener('change', function (e) {
        if (e.matches) setOpen(false);
    });
})();
