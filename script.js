// Sorting algorithm visualizer.
// Each algorithm is a generator that yields the indices it is touching, so the
// page can advance one comparison or write per step and draw every frame.
(function () {
    'use strict';

    var canvas = document.getElementById('viz');
    if (!canvas) return;

    var ctx = canvas.getContext('2d');
    var el = {
        algo: document.getElementById('viz-algo'),
        size: document.getElementById('viz-size'),
        sizeOut: document.getElementById('viz-size-out'),
        speed: document.getElementById('viz-speed'),
        shuffle: document.getElementById('viz-shuffle'),
        run: document.getElementById('viz-run'),
        compare: document.getElementById('viz-compare'),
        writes: document.getElementById('viz-writes'),
        complexity: document.getElementById('viz-complexity'),
        status: document.getElementById('viz-status')
    };

    // ---------- Algorithms ----------
    // Each one counts its own comparisons and writes in `stats`.

    function swap(a, i, j, stats) {
        var t = a[i]; a[i] = a[j]; a[j] = t;
        stats.writes += 2;
    }

    function* bubble(a, stats) {
        for (var end = a.length - 1; end > 0; end--) {
            var swapped = false;
            for (var j = 0; j < end; j++) {
                stats.comparisons++;
                yield [j, j + 1];
                if (a[j] > a[j + 1]) {
                    swap(a, j, j + 1, stats);
                    swapped = true;
                    yield [j, j + 1];
                }
            }
            if (!swapped) return;
        }
    }

    function* insertion(a, stats) {
        for (var i = 1; i < a.length; i++) {
            for (var j = i; j > 0; j--) {
                stats.comparisons++;
                yield [j - 1, j];
                if (a[j - 1] <= a[j]) break;
                swap(a, j - 1, j, stats);
                yield [j - 1, j];
            }
        }
    }

    function* selection(a, stats) {
        for (var i = 0; i < a.length - 1; i++) {
            var min = i;
            for (var j = i + 1; j < a.length; j++) {
                stats.comparisons++;
                yield [min, j];
                if (a[j] < a[min]) min = j;
            }
            if (min !== i) {
                swap(a, i, min, stats);
                yield [i, min];
            }
        }
    }

    function* merge(a, stats, lo, hi) {
        if (lo === undefined) { lo = 0; hi = a.length - 1; }
        if (lo >= hi) return;
        var mid = (lo + hi) >> 1;
        yield* merge(a, stats, lo, mid);
        yield* merge(a, stats, mid + 1, hi);

        var left = a.slice(lo, mid + 1);
        var right = a.slice(mid + 1, hi + 1);
        var i = 0, j = 0, k = lo;
        while (i < left.length && j < right.length) {
            stats.comparisons++;
            yield [lo + i, mid + 1 + j];
            a[k] = left[i] <= right[j] ? left[i++] : right[j++];
            stats.writes++;
            yield [k++];
        }
        while (i < left.length) { a[k] = left[i++]; stats.writes++; yield [k++]; }
        while (j < right.length) { a[k] = right[j++]; stats.writes++; yield [k++]; }
    }

    function* quick(a, stats, lo, hi) {
        if (lo === undefined) { lo = 0; hi = a.length - 1; }
        if (lo >= hi) return;
        var pivot = a[hi];
        var store = lo;
        for (var j = lo; j < hi; j++) {
            stats.comparisons++;
            yield [j, hi];
            if (a[j] < pivot) {
                if (store !== j) swap(a, store, j, stats);
                store++;
                yield [store - 1, j];
            }
        }
        if (store !== hi) swap(a, store, hi, stats);
        yield [store, hi];
        yield* quick(a, stats, lo, store - 1);
        yield* quick(a, stats, store + 1, hi);
    }

    var ALGORITHMS = {
        bubble: { name: 'Bubble sort', run: bubble, text: 'O(n²) average and worst case' },
        insertion: { name: 'Insertion sort', run: insertion, text: 'O(n²) average and worst case' },
        selection: { name: 'Selection sort', run: selection, text: 'O(n²) average and worst case' },
        merge: { name: 'Merge sort', run: merge, text: 'O(n log n) average and worst case' },
        quick: { name: 'Quicksort', run: quick, text: 'O(n log n) average, O(n²) worst case' }
    };

    // ---------- State ----------
    var base = [];            // the starting order, so algorithms can be compared on the same input
    var arr = [];             // the working copy being sorted
    var stats = { comparisons: 0, writes: 0 };
    var gen = null;
    var mode = 'idle';        // idle, running, paused, finishing, done
    var active = [];          // indices to highlight this frame
    var sortedCount = 0;      // bars already confirmed sorted during the final sweep
    var rafId = 0;
    var credit = 0;           // fractional steps carried between frames
    var colors = {};
    var dpr = window.devicePixelRatio || 1;

    function shuffled(n) {
        var a = [];
        for (var i = 0; i < n; i++) a.push(i + 1);
        for (var j = n - 1; j > 0; j--) {
            var k = Math.floor(Math.random() * (j + 1));
            var t = a[j]; a[j] = a[k]; a[k] = t;
        }
        return a;
    }

    function isSorted(a) {
        for (var i = 1; i < a.length; i++) if (a[i - 1] > a[i]) return false;
        return true;
    }

    // Steps per frame, from 0.12 at speed 1 to about 17 at speed 10.
    function stepsPerFrame() {
        return 0.12 * Math.pow(1.75, Number(el.speed.value) - 1);
    }

    // ---------- Drawing ----------
    function readColors() {
        var s = getComputedStyle(document.documentElement);
        colors.bar = s.getPropertyValue('--bar').trim();
        colors.active = s.getPropertyValue('--active').trim();
        colors.done = s.getPropertyValue('--done').trim();
    }

    function resize() {
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(canvas.clientWidth * dpr);
        canvas.height = Math.round(canvas.clientHeight * dpr);
        draw();
    }

    function draw() {
        var w = canvas.clientWidth;
        var h = canvas.clientHeight;
        var n = arr.length;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        var slot = w / n;
        var gap = slot > 4 ? 1 : 0;
        for (var i = 0; i < n; i++) {
            var barH = (arr[i] / n) * (h - 6);
            ctx.fillStyle = i < sortedCount ? colors.done : (active.indexOf(i) !== -1 ? colors.active : colors.bar);
            ctx.fillRect(i * slot, h - barH, slot - gap, barH);
        }
    }

    function updateStats() {
        el.compare.textContent = stats.comparisons.toLocaleString();
        el.writes.textContent = stats.writes.toLocaleString();
    }

    function updateControls() {
        el.run.textContent = { idle: 'Sort', running: 'Pause', paused: 'Resume', finishing: 'Sort', done: 'Sort again' }[mode];
        el.run.disabled = mode === 'finishing';
        el.complexity.textContent = ALGORITHMS[el.algo.value].text;
    }

    // ---------- Control flow ----------
    function reset(newArray) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        if (newArray) base = shuffled(Number(el.size.value));
        arr = base.slice();
        stats.comparisons = 0;
        stats.writes = 0;
        gen = null;
        active = [];
        sortedCount = 0;
        credit = 0;
        mode = 'idle';
        el.status.textContent = '';
        updateControls();
        updateStats();
        draw();
    }

    function finish() {
        mode = 'done';
        active = [];
        sortedCount = arr.length;
        el.status.textContent = isSorted(arr)
            ? 'Sorted ' + arr.length + ' items with ' + stats.comparisons.toLocaleString() +
              ' comparisons and ' + stats.writes.toLocaleString() + ' writes.'
            : 'Error: the result is not sorted.';
        updateControls();
    }

    function tick() {
        rafId = 0;
        if (mode === 'running') {
            credit += stepsPerFrame();
            var steps = Math.floor(credit);
            credit -= steps;
            while (steps-- > 0) {
                var r = gen.next();
                if (r.done) { mode = 'finishing'; active = []; updateControls(); break; }
                active = r.value;
            }
        } else if (mode === 'finishing') {
            sortedCount = Math.min(arr.length, sortedCount + Math.max(1, Math.ceil(arr.length / 40)));
            if (sortedCount >= arr.length) finish();
        }
        draw();
        updateStats();
        if (mode === 'running' || mode === 'finishing') rafId = requestAnimationFrame(tick);
    }

    function onRun() {
        if (mode === 'done') reset(false);
        if (mode === 'idle') {
            gen = ALGORITHMS[el.algo.value].run(arr, stats);
            mode = 'running';
            el.status.textContent = ALGORITHMS[el.algo.value].name + ' is running.';
        } else if (mode === 'running') {
            mode = 'paused';
            cancelAnimationFrame(rafId);
            rafId = 0;
            el.status.textContent = 'Paused.';
        } else if (mode === 'paused') {
            mode = 'running';
            el.status.textContent = ALGORITHMS[el.algo.value].name + ' is running.';
        }
        updateControls();
        if (mode === 'running' && !rafId) rafId = requestAnimationFrame(tick);
    }

    el.run.addEventListener('click', onRun);
    el.shuffle.addEventListener('click', function () { reset(true); });
    el.algo.addEventListener('change', function () { reset(false); });
    el.size.addEventListener('input', function () {
        el.sizeOut.textContent = el.size.value;
        reset(true);
    });

    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize);

    readColors();
    reset(true);
    resize();
})();


// Background: a few dots drifting slowly, joined by faint lines when close.
(function () {
    'use strict';
    var c = document.getElementById('bg');
    if (!c || !c.getContext) return;
    var ctx = c.getContext('2d');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var dots = [], w = 0, h = 0, dpr = 1, raf = 0, LINK = 170, POINTER = 190;
    var pointer = null;
    document.addEventListener('pointermove', function (e) { pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', function () { pointer = null; });

    function size() {
        dpr = window.devicePixelRatio || 1;
        w = window.innerWidth; h = window.innerHeight;
        c.width = w * dpr; c.height = h * dpr;
        var n = Math.min(60, Math.round(w * h / 28000));
        while (dots.length < n) dots.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25 });
        dots.length = n;
        draw();
    }
    function step() {
        for (var i = 0; i < dots.length; i++) {
            var d = dots[i];
            d.x += d.vx; d.y += d.vy;
            if (d.x < 0 || d.x > w) d.vx *= -1;
            if (d.y < 0 || d.y > h) d.vy *= -1;
        }
    }
    function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        for (var i = 0; i < dots.length; i++) {
            for (var j = i + 1; j < dots.length; j++) {
                var dx = dots[i].x - dots[j].x, dy = dots[i].y - dots[j].y;
                var dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < LINK) {
                    ctx.strokeStyle = 'rgba(143,179,201,' + (0.16 * (1 - dist / LINK)) + ')';
                    ctx.beginPath(); ctx.moveTo(dots[i].x, dots[i].y); ctx.lineTo(dots[j].x, dots[j].y); ctx.stroke();
                }
            }
        }
        if (pointer) {
            for (var p = 0; p < dots.length; p++) {
                var px = dots[p].x - pointer.x, py = dots[p].y - pointer.y;
                var pd = Math.sqrt(px * px + py * py);
                if (pd < POINTER) {
                    ctx.strokeStyle = 'rgba(143,179,201,' + (0.3 * (1 - pd / POINTER)) + ')';
                    ctx.beginPath(); ctx.moveTo(dots[p].x, dots[p].y); ctx.lineTo(pointer.x, pointer.y); ctx.stroke();
                }
            }
        }
        ctx.fillStyle = 'rgba(170,195,212,0.45)';
        for (var k = 0; k < dots.length; k++) ctx.fillRect(dots[k].x - 1, dots[k].y - 1, 2, 2);
    }
    function loop() { step(); draw(); raf = requestAnimationFrame(loop); }
    function start() { if (!reduce && !raf && !document.hidden) raf = requestAnimationFrame(loop); }
    function stop() { cancelAnimationFrame(raf); raf = 0; }

    window.addEventListener('resize', size);
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    size(); start();
})();


// Footer penguin: the pupils follow the pointer.
(function () {
    'use strict';
    var svg = document.getElementById('penguin');
    if (!svg) return;
    var pupils = svg.querySelectorAll('.pupil');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    var MAX = 2.6; // how far a pupil can move inside the eye, in svg units

    document.addEventListener('pointermove', function (e) {
        var box = svg.getBoundingClientRect();
        var scale = box.width / 80;
        for (var i = 0; i < pupils.length; i++) {
            var p = pupils[i];
            var cx = box.left + Number(p.getAttribute('cx')) * scale;
            var cy = box.top + Number(p.getAttribute('cy')) * scale;
            var dx = e.clientX - cx, dy = e.clientY - cy;
            var dist = Math.sqrt(dx * dx + dy * dy) || 1;
            var k = Math.min(MAX, dist / 40);
            p.style.transform = 'translate(' + (dx / dist * k) + 'px,' + (dy / dist * k) + 'px)';
        }
    });
})();


// Penguin extras: random blinking, and a hop with flapping wings on click.
(function () {
    'use strict';
    var svg = document.getElementById('penguin');
    if (!svg) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    function blink() {
        svg.classList.add('blink');
        setTimeout(function () { svg.classList.remove('blink'); }, 140);
        setTimeout(blink, 2200 + Math.random() * 3500);
    }
    setTimeout(blink, 2500);

    svg.addEventListener('click', function () {
        svg.classList.remove('hop');
        void svg.getBoundingClientRect(); // restart the animation if clicked again
        svg.classList.add('hop');
    });
    svg.addEventListener('animationend', function (e) {
        if (e.animationName === 'hop') svg.classList.remove('hop');
    });
})();


// Header: a terminal-style line that types a few short facts, then rests.
(function () {
    'use strict';
    var out = document.getElementById('kicker-text');
    if (!out) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var lines = ['whoami', 'cat major.txt  # computer science', 'echo $LOCATION  # Ann Arbor, MI', 'whoami'];
    var li = 0, ci = 0, deleting = false;

    function tick() {
        var line = lines[li];
        if (!deleting) {
            out.textContent = line.slice(0, ++ci);
            if (ci === line.length) {
                if (li === lines.length - 1) return; // end on "whoami" and stay
                deleting = true;
                return setTimeout(tick, 1600);
            }
            return setTimeout(tick, 55 + Math.random() * 60);
        }
        out.textContent = line.slice(0, --ci);
        if (ci === 0) { deleting = false; li++; return setTimeout(tick, 350); }
        setTimeout(tick, 25);
    }
    out.textContent = '';
    setTimeout(tick, 600);
})();


// Nav: underline the section currently on screen.
(function () {
    'use strict';
    if (!window.IntersectionObserver) return;
    var links = {};
    document.querySelectorAll('.nav-main a[href^="#"]').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var map = { education: 'top' }; // sections without their own nav link
    var current = null;
    function set(id) {
        id = map[id] || id;
        if (!links[id] || id === current) return;
        if (current && links[current]) links[current].classList.remove('current');
        links[id].classList.add('current');
        current = id;
    }
    var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) set(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('header[id], section[id]').forEach(function (s) { io.observe(s); });
    set('top');
})();


// Penguin says hi: a short line in a speech bubble on click or Enter.
// It also cheers when the sorting visualizer finishes.
(function () {
    'use strict';
    var svg = document.getElementById('penguin');
    var bubble = document.getElementById('bubble');
    if (!svg || !bubble) return;
    var lines = [
        'Hi! I\u2019m the site mascot.',
        'Try the sorting visualizer up top.',
        'Quicksort is my favorite. Don\u2019t tell merge sort.',
        'Go Blue!',
        'Fun fact: penguins can\u2019t fly, but this site loads fast.',
        'Want to chat? The email link is right there.'
    ];
    var i = 0, hideTimer = 0;

    function say(text) {
        bubble.textContent = text;
        bubble.classList.add('show');
        clearTimeout(hideTimer);
        hideTimer = setTimeout(function () { bubble.classList.remove('show'); }, 3200);
    }
    function next() { say(lines[i]); i = (i + 1) % lines.length; }

    svg.addEventListener('click', next);
    svg.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); svg.dispatchEvent(new MouseEvent('click')); }
    });
    svg.addEventListener('mouseenter', function () {
        svg.classList.remove('wave'); void svg.getBoundingClientRect(); svg.classList.add('wave');
    });
    svg.addEventListener('animationend', function (e) { if (e.animationName === 'wave') svg.classList.remove('wave'); });

    // Watch the visualizer's status line; when a sort finishes, cheer.
    var status = document.getElementById('viz-status');
    if (status && window.MutationObserver) {
        new MutationObserver(function () {
            if (/^Sorted /.test(status.textContent)) {
                var m = status.textContent.match(/with ([\d,]+) comparisons/);
                say(m ? 'Sorted in ' + m[1] + ' comparisons. Nice!' : 'Sorted. Nice!');
                svg.classList.remove('hop'); void svg.getBoundingClientRect(); svg.classList.add('hop');
            }
        }).observe(status, { childList: true, characterData: true, subtree: true });
    }
})();

