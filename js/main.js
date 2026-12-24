(() => {
  'use strict';
  const root = document.documentElement;
  gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin, SplitText);
  gsap.config({ nullTargetWarn: false });
  ScrollTrigger.config({ ignoreMobileResize: true });

  const STAGE = '(min-width: 900px) and (min-height: 540px) and (min-aspect-ratio: 5/4)'; // même condition que style.css
  const SCENES = window.AUDAIA_SCENES;
  const START = .3, DRAW = 10, REST = 3.2; // la ligne se trace pendant DRAW, puis la planche se pose
  const HOLD = .8;                         // part d'écran pendant laquelle une planche reste en place
  const pages = [...document.querySelectorAll('.page')];

  /* ------------------------------------------------------------------ mesure */
  /* Points d'un tracé (commandes absolues M L H V C Q A Z), avec la distance parcourue `l`.
     getPointAtLength donne la même chose, mais bloque Chrome plusieurs secondes sur quinze dessins. */
  function flatten(d) {
    const out = [];
    let x = 0, y = 0, x0 = 0, y0 = 0, l = 0;
    const put = (X, Y) => { l += Math.hypot(X - x, Y - y); x = X; y = Y; out.push({ x, y, l }); };
    for (const [, c, args] of d.matchAll(/([MLHVCQAZ])([^A-Z]*)/g)) {
      const v = (args.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
      if (c === 'M') { x = x0 = v[0]; y = y0 = v[1]; out.push({ x, y, l }); for (let i = 2; i < v.length; i += 2) put(v[i], v[i + 1]); }
      else if (c === 'L') for (let i = 0; i < v.length; i += 2) put(v[i], v[i + 1]);
      else if (c === 'H') v.forEach(X => put(X, y));
      else if (c === 'V') v.forEach(Y => put(x, Y));
      else if (c === 'Z') put(x0, y0);
      else if (c === 'C') for (let i = 0; i < v.length; i += 6) {
        const [ax, ay, bx, by, X, Y] = v.slice(i, i + 6), sx = x, sy = y;
        for (let k = 1; k <= 48; k++) {
          const t = k / 48, u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t;
          put(p * sx + q * ax + r * bx + s * X, p * sy + q * ay + r * by + s * Y);
        }
      } else if (c === 'Q') for (let i = 0; i < v.length; i += 4) {
        const [ax, ay, X, Y] = v.slice(i, i + 4), sx = x, sy = y;
        for (let k = 1; k <= 32; k++) { const t = k / 32, u = 1 - t; put(u * u * sx + 2 * u * t * ax + t * t * X, u * u * sy + 2 * u * t * ay + t * t * Y); }
      } else for (let i = 0; i < v.length; i += 7) {
        let [rx, ry, tilt, large, sweep, X, Y] = v.slice(i, i + 7);
        const phi = tilt * Math.PI / 180, cos = Math.cos(phi), sin = Math.sin(phi), hx = (x - X) / 2, hy = (y - Y) / 2;
        const ux = cos * hx + sin * hy, uy = cos * hy - sin * hx, grow = Math.max(1, Math.hypot(ux / rx, uy / ry));
        rx *= grow; ry *= grow;
        const m = (rx * uy) ** 2 + (ry * ux) ** 2, k0 = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 - m) / m);
        const cx = k0 * rx * uy / ry, cy = -k0 * ry * ux / rx, mx = (x + X) / 2 + cos * cx - sin * cy, my = (y + Y) / 2 + sin * cx + cos * cy;
        const a = Math.atan2((uy - cy) / ry, (ux - cx) / rx);
        let da = Math.atan2((-uy - cy) / ry, (-ux - cx) / rx) - a;
        if (sweep && da < 0) da += 2 * Math.PI; else if (!sweep && da > 0) da -= 2 * Math.PI;
        for (let k = 1; k <= 96; k++) { const e = a + da * k / 96, ex = rx * Math.cos(e), ey = ry * Math.sin(e); put(mx + cos * ex - sin * ey, my + sin * ex + cos * ey); }
      }
    }
    return out;
  }
  /* n + 1 points régulièrement espacés le long du tracé. */
  function spaced(d, n) {
    const raw = flatten(d), len = raw[raw.length - 1].l, pts = new Array(n + 1);
    for (let i = 0, j = 1; i <= n; i++) {
      const l = len * i / n;
      while (j < raw.length - 1 && raw[j].l < l) j++;
      const a = raw[j - 1], b = raw[j], k = b.l > a.l ? (l - a.l) / (b.l - a.l) : 0;
      pts[i] = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    return pts;
  }

  /* ------------------------------------------------------------------ dessin */
  class Drawing {
    constructor(svg, win) {
      this.svg = svg;
      this.win = win;
      this.end = START + DRAW;
      this.acts = [];
      this.visible = false;
      this.mains = this.q('main');
      this.pens = this.mains.map(m => this.sample(m));
      this.tl = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate: () => this.sync() });
      const rest = [...svg.querySelectorAll('path, circle')].filter(el => !el.classList.contains('main'));
      gsap.set(rest.map(el => el.closest('g') || el), { autoAlpha: 0 });
      this.mains.forEach((m, i) => {
        const { from, to } = this.pens[i];
        gsap.set(m, { autoAlpha: 0 });
        this.tl.set(m, { autoAlpha: 1 }, START)
          .fromTo(m, { drawSVG: `${from * 100}% ${from * 100}%` }, { drawSVG: `${from * 100}% ${to * 100}%`, duration: DRAW }, START);
      });
      this.tl.to({}, { duration: REST }, this.end);
    }
    q(name) { return [...this.svg.querySelectorAll('.' + name)]; }
    x(el) { const b = el.getBBox(); return b.x + b.width / 2; }

    /* Échantillonne un tracé : quelle fraction de sa longueur a été parcourue en arrivant à x ? */
    sample(path) {
      const n = 900, pts = spaced(path.getAttribute('d'), n);
      const dir = pts[n].x >= pts[0].x ? 1 : -1;
      const lo = dir > 0 ? this.win[0] : -this.win[1], hi = dir > 0 ? this.win[1] : -this.win[0];
      let a = 0, b = n;
      while (a < n && pts[a].x * dir < lo - .01) a++;
      while (b > 0 && pts[b].x * dir > hi + .01) b--;
      if (a > 0) a--;
      if (b < n) b++;
      const frac = x => { let i = a; while (i < b && pts[i].x * dir < x * dir) i++; return (i - a) / Math.max(1, b - a); };
      return { pts, dir, from: a / n, to: b / n, frac };
    }
    at(x) {
      const pen = this.pens.find(p => { const [s, e] = [p.pts[0].x, p.pts[p.pts.length - 1].x]; return p.dir > 0 ? x <= e : x >= e; }) || this.pens[0];
      return START + DRAW * pen.frac(x);
    }
    penPoint(path, t) {
      const pen = this.pens[this.mains.indexOf(path)], k = gsap.utils.clamp(0, 1, (t - START) / DRAW);
      const { pts } = pen, i = (pts.length - 1) * (pen.from + (pen.to - pen.from) * k), a = pts[Math.floor(i)], b = pts[Math.ceil(i)], f = i % 1;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    /* Trace un second trait en même temps que la ligne, et rend sa propre horloge x → t. */
    along(path, t0, t1) {
      if (!path) return;
      this.tl.set(path, { autoAlpha: 1 }, t0).fromTo(path, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: t1 - t0 }, t0);
    }
    follow(path, t0, t1) { const { frac } = this.sample(path); return x => t0 + (t1 - t0) * frac(x); }

    /* Hauteur du centre d'une bille de rayon r posée sur le tracé en x. */
    track(path, r) {
      const { pts } = this.pens[this.mains.indexOf(path)];
      return x => {
        let y = Infinity;
        for (const p of pts) { const dx = p.x - x; if (dx > -r && dx < r) y = Math.min(y, p.y - Math.sqrt(r * r - dx * dx)); }
        return y === Infinity ? pts[0].y - r : y;
      };
    }

    on(t, build) {
      const tl = gsap.timeline({ paused: true, onComplete: () => this.sync() });
      build(tl);
      if (tl.duration()) this.acts.push({ t: Math.min(t, this.end + REST - .1), tl, on: false });
    }
    idle(t, build) {
      const tl = gsap.timeline({ paused: true, repeat: -1 });
      build(tl);
      if (tl.duration()) this.acts.push({ t: Math.min(t, this.end + REST - .1), tl, on: false, loop: true });
    }
    stroke(tl, els, at = 0, duration = .6, each = .1, ease = 'power1.inOut', from = '0% 0%') {
      (typeof els === 'string' ? this.q(els) : els).filter(Boolean).forEach((el, i) => {
        const t = at + i * each + .001;
        tl.set(el, { autoAlpha: 1 }, t).fromTo(el, { drawSVG: from }, { drawSVG: '0% 100%', duration, ease }, t);
      });
    }
    pop(tl, els, at = 0, each = .1) {
      (typeof els === 'string' ? this.q(els) : els).filter(Boolean).forEach((el, i) => {
        const t = at + i * each + .001;
        tl.set(el, { autoAlpha: 1 }, t).fromTo(el, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, transformOrigin: '50% 50%', duration: .45, ease: 'back.out(2.6)' }, t);
      });
    }
    sync() {
      const now = this.tl.time();
      /* Une boucle part de l'état final des objets : elle attend que leurs apparitions soient finies. */
      const settling = () => this.acts.some(a => !a.loop && a.on && a.tl.progress() < 1);
      for (const a of this.acts) {
        const on = now >= a.t && (!a.loop || (this.visible && (a.on || !settling())));
        if (on === a.on) continue;
        a.on = on;
        if (a.loop) on ? a.tl.play() : a.tl.pause();
        else on ? a.tl.timeScale(1).play() : a.tl.timeScale(2.4).reverse();
      }
    }
    show(v) { this.visible = v; this.sync(); }
    kill() { this.acts.forEach(a => a.tl.kill()); this.tl.kill(); }
  }

  /* ------------------------------------------------------------------ texte */
  const words = el => el.matches('.folio') ? [el] : SplitText.create(el, { type: 'words', wordDelimiter: ' ', reduceWhiteSpace: false, aria: 'none', tag: 'span' }).words;
  const HIDDEN = { opacity: 0, yPercent: 38 }, SHOWN = { opacity: 1, yPercent: 0 };

  const letters = (tl, logo, at = 0, each = .07, duration = .7) => {
    const paths = logo.querySelectorAll('path'), dots = logo.querySelectorAll('circle');
    paths.forEach((p, i) => tl.set(p, { autoAlpha: 1 }, at + i * each + .001).fromTo(p, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration, ease: 'power2.inOut' }, at + i * each + .001));
    tl.set(dots, { autoAlpha: 1 }, at + .5 * duration + 5 * each)
      .fromTo(dots, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, transformOrigin: '50% 50%', duration: .4, stagger: .09, ease: 'back.out(3)' }, at + .5 * duration + 5 * each);
  };
  const hideLogo = logo => gsap.set(logo.children, { autoAlpha: 0 });

  /* Sur la planche, chaque bloc apparaît quand la ligne passe à son aplomb. */
  function stageText(page, d) {
    const column = new Map();
    const blocks = [...page.querySelectorAll('.t, .rule, .logo')]
      .map(el => ({ el, x: parseFloat(el.style.getPropertyValue('--x')), y: parseFloat(el.style.getPropertyValue('--y')) }))
      .sort((a, b) => a.y - b.y);
    const full = d.pens[0].pts[0].x <= 1;
    blocks.forEach(({ el, x }) => {
      if (el.closest('.foot') || el.matches('.logo')) {
        const t = el.matches('.logo--label') ? d.at(700) : START + DRAW * .72;
        if (el.matches('.logo')) { hideLogo(el); d.on(t, c => letters(c, el, 0, .06, .55)); }
        else d.tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: .8 }, t);
        return;
      }
      const row = column.get(x) || 0;
      column.set(x, row + 1);
      const title = el.matches('.title');
      const base = title ? 0 : Math.min(full ? d.at(x) : START + DRAW * .75 * x / 1920, START + DRAW * .7);
      const t = title ? 0 : base + (x < 200 ? row - 1 : row) * .5;
      if (el.matches('.rule')) { d.tl.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 2.2, ease: 'power1.out' }, t); return; }
      const w = words(el);
      d.tl.fromTo(w, HIDDEN, { ...SHOWN, duration: 1, ease: 'power2.out', stagger: { amount: Math.min(1.8, w.length * .11) } }, t);
    });
  }

  function flowText(page) {
    page.querySelectorAll('.t').forEach(el => {
      const w = words(el);
      gsap.fromTo(w, HIDDEN, { ...SHOWN, duration: .6, ease: 'power2.out', stagger: { amount: Math.min(.7, w.length * .035) }, scrollTrigger: { trigger: el, start: 'clamp(top 92%)', once: true } });
    });
    page.querySelectorAll('.rule').forEach(el => gsap.from(el, { scaleX: 0, duration: 1.1, ease: 'power2.inOut', scrollTrigger: { trigger: el, start: 'clamp(top 94%)', once: true } }));
    page.querySelectorAll('.logo').forEach(el => {
      hideLogo(el);
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'clamp(top 96%)', once: true } });
      letters(tl, el);
    });
  }

  /* ------------------------------------------------------------------ couverture */
  function cover(page, d) {
    const logo = page.querySelector('.logo--hero'), text = [...page.querySelectorAll('.t')].map(words);
    hideLogo(logo);
    const intro = gsap.timeline({ paused: true });
    letters(intro, logo, .1, .11, 1);
    intro.fromTo(text[0], HIDDEN, { ...SHOWN, duration: .7, ease: 'power2.out', stagger: .07 }, .9)
      .fromTo(text[1], HIDDEN, { ...SHOWN, duration: .7, ease: 'power2.out', stagger: .07 }, 1.5)
      .fromTo(d.tl, { time: 0 }, { time: d.tl.duration(), duration: 5.6, ease: 'none' }, .4);
    if (window.scrollY > innerHeight * .6) intro.progress(1); else intro.play();
  }

  /* ------------------------------------------------------------------ suspentes que l'on pince au passage du pointeur */
  function strings(page, svg, signal) {
    const list = [...svg.querySelectorAll('.hanger')].map(el => {
      const b = el.getBBox();
      return { el, x: b.x + b.width / 2, y0: b.y, y1: b.y + b.height, a: 0 };
    });
    if (!list.length) return;
    let last = null;
    page.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      if (last) for (const s of list) {
        const crossed = (last.x - s.x) * (p.x - s.x) < 0 && p.y > s.y0 - 6 && p.y < s.y1 + 6;
        if (!crossed || gsap.getProperty(s.el, 'opacity') < 1) continue;
        const h = s.y1 - s.y0, amp = gsap.utils.clamp(-11, 11, (p.x - last.x) * .7) * Math.min(1, h / 90);
        gsap.killTweensOf(s);
        gsap.set(s.el, { strokeDasharray: 'none' });
        gsap.fromTo(s, { a: amp }, { a: 0, duration: 1.3, ease: 'elastic.out(1.1, .12)', onUpdate: () => s.el.setAttribute('d', `M${s.x} ${s.y0}Q${s.x + s.a * 2} ${(s.y0 + s.y1) / 2} ${s.x} ${s.y1}`) });
      }
      last = p;
    }, { signal });
    page.addEventListener('pointerleave', () => { last = null; }, { signal });
  }

  /* ------------------------------------------------------------------ mises en place */
  /* La ligne court jusqu'aux bords de l'écran, même au-delà de la planche. */
  function bleed(svg) {
    const scale = svg.getBoundingClientRect().width / 1920;
    const extra = Math.max(0, Math.ceil((innerWidth / scale - 1920) / 2) + 4);
    svg.querySelectorAll('path').forEach(p => {
      p.setAttribute('d', p.getAttribute('d').replace(/^M0 /, `M${-extra} `).replace(/^M1920 /, `M${1920 + extra} `).replace(/(H|L|C[^A-Z]* )1920( \d+)?$/, m => m.startsWith('H') ? `H${1920 + extra}` : `${m}H${1920 + extra}`));
    });
    return extra;
  }

  /* En colonne, le grand dessin est recadré motif par motif, au-dessus du texte qu'il illustre. */
  function crops(page) {
    const art = page.querySelector('.art');
    return [...page.querySelectorAll('[data-crop]')].map(host => {
      const [x, y, w, h] = host.dataset.crop.split(' ').map(Number);
      const svg = art.cloneNode(true);
      svg.setAttribute('class', 'crop');
      svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
      svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
      host.prepend(svg);
      const pan = host.dataset.pan && host.dataset.pan.split(' ').map(Number);
      const win = pan || [x, x + w];
      svg.style.setProperty('--k', Math.max(1, 1.7 * w / svg.getBoundingClientRect().width / 3).toFixed(3));
      svg.querySelectorAll('path, circle').forEach(el => {
        if (el.matches('.main')) return;
        const b = el.getBBox();
        if (b.x + b.width < win[0] || b.x > win[1]) el.remove();
      });
      svg.querySelectorAll('g').forEach(g => { if (!g.children.length) g.remove(); });
      return { svg, win, pan, box: [x, y, w, h] };
    });
  }

  /* Les dessins tels que livrés : chaque nouvelle mise en place repart d'eux. */
  const ORIGINALS = new Map([...document.querySelectorAll('.art')].map(art => [art, art.innerHTML]));

  function build() {
    const mm = gsap.matchMedia();
    mm.add({ stage: STAGE, reduce: '(prefers-reduced-motion: reduce)', any: 'all' }, ({ conditions: { stage, reduce } }) => {
      const made = [], drawings = [], abort = new AbortController();
      root.classList.toggle('has-motion', !reduce);
      root.classList.toggle('has-crops', !stage);

      pages.forEach(page => {
        const n = +page.dataset.page, art = page.querySelector('.art');
        page.style.setProperty('--hold', stage && !reduce && n > 1 ? HOLD : 0);

        if (stage) {
          const extra = bleed(art);
          if (reduce) return;
          const d = new Drawing(art, [-extra, 1920 + extra]);
          SCENES[n](d);
          drawings.push(d);
          strings(page, art, abort.signal);
          if (n === 1) cover(page, d);
          else {
            stageText(page, d);
            ScrollTrigger.create({ trigger: page, start: 'top 72%', end: 'bottom bottom', scrub: .7, animation: d.tl });
          }
          ScrollTrigger.create({ trigger: page, start: 'top bottom', end: 'bottom top', onToggle: s => d.show(s.isActive), onRefresh: s => d.show(s.isActive) });
          return;
        }

        const parts = crops(page);
        parts.forEach(p => made.push(p.svg));
        if (reduce) return;
        const all = parts.map(({ svg, win, pan, box: [, y, w, h] }) => {
          const d = new Drawing(svg, win);
          SCENES[n](d);
          drawings.push(d);
          if (pan) d.tl.fromTo(svg, { attr: { viewBox: `${pan[0]} ${y} ${w} ${h}` } }, { attr: { viewBox: `${pan[1] - w} ${y} ${w} ${h}` }, duration: DRAW, ease: 'sine.inOut' }, START);
          if (n > 1) ScrollTrigger.create({ trigger: svg, start: 'clamp(top 88%)', end: pan ? 'clamp(top 12%)' : 'clamp(center 45%)', scrub: .7, animation: d.tl });
          ScrollTrigger.create({ trigger: svg, start: 'top bottom', end: 'bottom top', onToggle: s => d.show(s.isActive), onRefresh: s => d.show(s.isActive) });
          return d;
        });
        if (n === 1) cover(page, all[0]); else flowText(page);
      });

      return () => {
        abort.abort();
        drawings.forEach(d => d.kill());
        made.forEach(svg => svg.remove());
        ORIGINALS.forEach((markup, art) => { art.innerHTML = markup; });
      };
    });
    return mm;
  }

  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    let mm = build(), size = [innerWidth, innerHeight], wait;
    root.classList.remove('is-loading');
    ScrollTrigger.refresh();
    /* Les prolongements de la ligne et l'horloge des tracés dépendent du format de la fenêtre. */
    addEventListener('resize', () => {
      clearTimeout(wait);
      wait = setTimeout(() => {
        const stage = matchMedia(STAGE).matches, [w, h] = size;
        if (innerWidth === w && (!stage || innerHeight === h)) return;
        size = [innerWidth, innerHeight];
        const page = pages.findIndex(p => p.getBoundingClientRect().bottom > innerHeight * .5), before = pages[page];
        const k = before ? -before.getBoundingClientRect().top / before.offsetHeight : 0;
        mm.revert();
        mm = build();
        ScrollTrigger.refresh();
        if (before && page > 0) scrollTo(0, before.offsetTop + k * before.offsetHeight);
      }, 220);
    });
  });
})();
