/* Une fonction par planche. `d` est un Drawing (voir main.js) :
   d.at(x)          instant où la ligne principale atteint l'abscisse x
   d.on(t, build)   joue un petit timeline quand la ligne passe l'instant t (et le rembobine au retour)
   d.idle(t, build) boucle douce, seulement quand la planche est visible et dessinée
   d.stroke / d.pop trace un trait / fait apparaître un point
   Les abscisses sont celles du PDF (planche de 1920 × 1080). */
window.AUDAIA_SCENES = (() => {
  'use strict';

  const waves = (d, t) => {
    d.on(t, c => d.stroke(c, 'wave', 0, .8, .25));
    d.idle(t + 1, c => c.to(d.q('wave'), { keyframes: { x: [0, 9, 0, -9, 0] }, duration: 4.5, ease: 'sine.inOut', stagger: .5 }));
  };

  /* Pont suspendu : le câble suit la ligne de sol, pylônes et suspentes naissent au passage. */
  const bridge = (d, x0, x1, towers) => {
    const cable = d.q('cable')[0];
    if (!cable) return;
    const t0 = d.at(x0), t1 = d.at(x1);
    const pen = d.follow(cable, t0, t1);
    d.along(cable, t0, t1);
    towers.forEach((x, i) => d.on(pen(x) - .5, c => {
      d.stroke(c, [d.q('tower')[i]], 0, .7);
      d.pop(c, [d.q('ring')[i]], .55);
    }));
    d.q('hanger').forEach(h => d.on(pen(d.x(h)), c => d.stroke(c, [h], 0, .45)));
    waves(d, t1);
  };

  const flag = (d, x, y, t) => {
    d.on(t, c => { d.stroke(c, 'pole', 0, .4); d.stroke(c, 'flag', .3, .6); });
    d.idle(t + .8, c => c.to(d.q('flag'), { keyframes: { skewY: [0, -7, 0, 6, 0], scaleX: [1, .95, 1, .93, 1] }, svgOrigin: `${x} ${y}`, duration: 2.6, ease: 'sine.inOut' }));
  };

  const robot = (d, t) => {
    d.on(t, c => { d.stroke(c, 'antenna', 0, .3); d.pop(c, 'bulbdot', .2); d.pop(c, 'eye', .35, .12); });
    d.idle(t + 1, c => c
      .to(d.q('eye'), { scaleY: .08, transformOrigin: '50% 50%', duration: .09, repeat: 1, yoyo: true }, 1.6)
      .to(d.q('eye'), { scaleY: .08, transformOrigin: '50% 50%', duration: .09, repeat: 1, yoyo: true }, 1.95)
      .to(d.q('bulbdot'), { scale: 1.3, transformOrigin: '50% 50%', duration: .5, repeat: 3, yoyo: true, ease: 'sine.inOut' }, 2.4)
      .to({}, { duration: 1 }));
  };

  return {
    /* L'architecte trace le pont : le crayon quitte la main, suit le câble, puis revient. */
    1(d) {
      const main = d.mains[0], pencil = d.q('pencil');
      const hold = d.at(1078);
      d.on(d.at(985), c => c.set(pencil, { autoAlpha: 1 }, .001).from(pencil, { scale: 0, rotation: -40, svgOrigin: '1078 768', duration: .5, ease: 'back.out(2)' }, .001));
      const follow = { p: 0 };
      d.tl.fromTo(follow, { p: 0 }, { p: 1, duration: d.end - hold, onUpdate() {
        const p = d.penPoint(main, hold + (d.end - hold) * follow.p);
        gsap.set(pencil, { x: p.x - 1078, y: p.y - 768 });
      } }, hold);
      d.tl.fromTo(pencil, { x: 582, y: 112 }, { x: 0, y: 0, duration: 2, ease: 'power2.inOut', immediateRender: false }, d.end);

      d.along(d.q('deck')[0], d.at(1040), d.end);
      d.on(d.at(1070), c => d.stroke(c, 'leg', 0, .4));
      [1280, 1520].forEach((x, i) => d.on(d.at(x - 38), c => {
        d.stroke(c, [d.q('tower')[i]], 0, .6);
        d.pop(c, [d.q('ring')[i]], .45);
      }));
      d.q('hanger').forEach(h => d.on(d.at(d.x(h)), c => d.stroke(c, [h], 0, .4)));
      waves(d, d.at(1540));
      d.on(d.end, c => {
        d.stroke(c, 'sky', 0, .6, .1);
        d.stroke(c, 'chart', .5, .7);
        d.pop(c, 'node', .5, .17);
        d.pop(c, 'goal', 1.1);
      });
      d.idle(d.end + 2, c => c.to(d.q('goal'), { scale: 1.28, transformOrigin: '50% 50%', duration: .8, repeat: 1, yoyo: true, ease: 'sine.inOut' }).to({}, { duration: .8 }));
    },

    2(d) {
      d.on(d.at(1500), c => d.stroke(c, 'question', 0, 1.7, 0, 'power2.inOut'));
      d.idle(d.end, c => c.to(d.q('question'), { keyframes: { rotation: [0, 4, 0, -4, 0] }, svgOrigin: '1560 614', duration: 5, ease: 'sine.inOut' }));
    },

    /* La bille roule sur la ligne et s'arrête dans le creux. */
    3(d) {
      const ball = d.q('ball')[0], R = 82, floor = d.track(d.mains[0], R);
      const fix = 718 - floor(860), s = { x: d.win[0] - 100 };
      const put = () => { const x = s.x; ball.setAttribute('cx', x); ball.setAttribute('cy', floor(x) + fix * gsap.utils.clamp(0, 1, 1 - Math.abs(x - 860) / 200)); };
      d.on(d.at(1100), c => c
        .set(ball, { autoAlpha: 1 }, .001)
        .fromTo(s, { x: d.win[0] - 100 }, { x: 800, duration: 1.5, ease: 'power1.in', onUpdate: put }, .001)
        .to(s, { x: 972, duration: .42, ease: 'power2.out', onUpdate: put })
        .to(s, { x: 772, duration: .62, ease: 'sine.inOut', onUpdate: put })
        .to(s, { x: 922, duration: .58, ease: 'sine.inOut', onUpdate: put })
        .to(s, { x: 822, duration: .54, ease: 'sine.inOut', onUpdate: put })
        .to(s, { x: 882, duration: .5, ease: 'sine.inOut', onUpdate: put })
        .to(s, { x: 860, duration: .5, ease: 'sine.inOut', onUpdate: put }));
      flag(d, 1560, 512, d.at(1560));
    },

    4(d) {
      d.on(d.at(240), c => {
        d.stroke(c, 'desk', 0, .5);
        c.set(d.q('g-bag1'), { autoAlpha: 1 }, .3).from(d.q('g-bag1'), { y: -90, duration: .7, ease: 'bounce.out' }, .3);
      });
      [['arm2', 'g-bag2', 391, '402 416'], ['arm3', 'g-bag3', 500, '511 416']].forEach(([arm, bag, x, o]) => d.on(d.at(x), c => {
        d.stroke(c, arm, 0, .35);
        c.set(d.q(bag), { autoAlpha: 1 }, .25)
          .from(d.q(bag), { scale: 0, svgOrigin: o, duration: .3, ease: 'power2.out' }, .25)
          .fromTo(d.q(bag), { rotation: 32, svgOrigin: o }, { rotation: 0, svgOrigin: o, duration: 1.6, ease: 'elastic.out(1, .28)' }, .3);
      }));
      d.on(d.at(672), c => {
        d.stroke(c, 'tring', 0, .7, .15);
        c.set(d.q('g-arrow'), { autoAlpha: 1 }, .7)
          .from(d.q('g-arrow'), { x: 300, y: -121, duration: .3, ease: 'power2.in' }, .7)
          .fromTo(d.q('g-arrow'), { rotation: 5, svgOrigin: '638 358.7' }, { rotation: 0, svgOrigin: '638 358.7', duration: 1.2, ease: 'elastic.out(1.4, .14)', immediateRender: false }, 1)
          .fromTo(d.q('tring'), { scale: .9, transformOrigin: '50% 50%' }, { scale: 1, transformOrigin: '50% 50%', duration: .9, ease: 'elastic.out(1.3, .25)', immediateRender: false }, 1);
      });
      d.on(d.at(1209), c => { d.stroke(c, 'stand', 0, .35); d.stroke(c, 'standfoot', .3, .3, 0, 'power2.out', '50% 50%'); });
      d.on(d.at(1254), c => { d.stroke(c, 'screen', 0, .7); d.stroke(c, 'plot', .6, .7); });
      robot(d, d.at(1360));
      flag(d, 1737, 257, d.at(1737));
    },

    5() {},

    6(d) { bridge(d, 1400, 1840, [1520, 1720]); },

    7(d) {
      [1070, 1140, 1220].forEach((x, i) => d.on(d.at(x), c => d.pop(c, d.q('node').filter(n => Math.abs(d.x(n) - x) < 2))));
      d.on(d.at(1650), c => {
        d.stroke(c, 'base', 0, .35);
        d.stroke(c, 'ray', .4, .35, .07, 'power2.out');
      });
      d.idle(d.at(1650) + 1, c => c.to(d.q('ray'), { scale: 1.09, svgOrigin: '1600 484', duration: .9, stagger: .06, repeat: 1, yoyo: true, ease: 'sine.inOut' }).to({}, { duration: .3 }));
    },

    /* Le tronc pousse, les racines descendent chercher les données, le code tombe comme des feuilles. */
    8(d) {
      d.on(d.at(1440), c => {
        d.stroke(c, 'trunk', 0, 1.1);
        d.stroke(c, 'branch', .8, .5, .15, 'power2.out');
        d.stroke(c, 'root', .3, .8);
        d.stroke(c, 'db', .9, .6, .12);
        d.stroke(c, 'dbtop', 1.05, .5, .12);
        d.stroke(c, 'dbmid', 1.2, .4, .12);
      });
      d.on(d.at(1562), c => d.q('g-leaf').forEach((el, i) => {
        const at = i * .16 + .001, side = i % 2 ? 1 : -1;
        c.set(el, { autoAlpha: 1 }, at)
          .from(el, { y: -190 - i * 12, duration: 1.9, ease: 'sine.out' }, at)
          .from(el, { keyframes: { x: [side * 26, side * -30, side * 16, 0], rotation: [side * 80, side * -46, side * 20, 0] }, transformOrigin: '50% 50%', duration: 1.9, ease: 'sine.inOut' }, at);
      }));
      d.idle(d.end + .6, c => d.q('g-leaf').forEach((el, i) => {
        const s = i % 2 ? 1 : -1;
        c.to([...el.children], { keyframes: { y: [0, 6, 0, -6, 0], x: [0, 4 * s, 0, -4 * s, 0] }, duration: 5, ease: 'sine.inOut' }, i * .12);
      }));
    },

    9(d) {
      d.on(d.at(270), c => { d.stroke(c, 'div', 0, .4); d.stroke(c, 'box', .15, .8); d.stroke(c, 'tape', .6, .4, .1); });
      d.on(d.at(640), c => {
        d.stroke(c, 'tick', 0, .3, .1);
        d.stroke(c, 'needle', .2, .35);
        c.from(d.q('needle'), { rotation: -118, svgOrigin: '580 526', duration: 1.9, ease: 'elastic.out(1, .38)' }, .35);
      });
      d.idle(d.at(640) + 2.4, c => c.to(d.q('needle'), { keyframes: { rotation: [0, 3, -2, 4, 0] }, svgOrigin: '580 526', duration: 3.2, ease: 'sine.inOut' }));
      const mer = d.q('mer')[0], RX = 74, a = Math.asin(32 / RX), spin = { a };
      d.on(d.at(1099), c => { d.stroke(c, 'par', 0, .6, .12); d.stroke(c, 'mer', .3, .8); });
      if (mer) d.idle(d.at(1099) + 1.6, c => c.set(mer, { strokeDasharray: 'none' }, 0).fromTo(spin, { a }, { a: a + Math.PI, duration: 6, ease: 'none', immediateRender: false, onUpdate() {
        const r = Math.max(.01, Math.abs(RX * Math.sin(spin.a))).toFixed(2);
        mer.setAttribute('d', `M1090 336A${r} 74 0 0 0 1090 484A${r} 74 0 0 0 1090 336Z`);
      } }, 0));
      d.on(d.at(1360), c => {
        d.stroke(c, 'fold', 0, .35);
        d.q('check').forEach((el, i) => { d.stroke(c, [el], .3 + i * .38, .28, 0, 'power2.out'); d.stroke(c, [d.q('item')[i]], .46 + i * .38, .3); });
      });
    },

    10(d) {
      d.on(d.at(168), c => { d.stroke(c, 'bubble', 0, 1.1); d.stroke(c, 'word', .9, .5); });
      d.on(d.at(670), c => d.stroke(c, 'cube', 0, .7, .3));
      [1037, 1087, 1137].forEach(x => d.on(d.at(x), c => d.pop(c, d.q('node').filter(n => Math.abs(d.x(n) - x) < 2))));
      d.on(d.at(1137) + .1, c => d.stroke(c, 'link', 0, .5));
    },

    11() {},

    12(d) {
      robot(d, d.at(203));
      d.on(d.at(640), c => d.stroke(c, 'tickmark', 0, .5, 0, 'power2.out'));
      d.on(d.at(1192), c => d.stroke(c, 'puzzle', 0, .9));
    },

    13(d) {
      d.on(d.at(1660), c => {
        d.stroke(c, 'sand', 0, .7);
        d.stroke(c, 'stream', .5, .8, 0, 'power2.in');
        d.stroke(c, 'pile', 1.25, .8, 0, 'power2.out', '50% 50%');
      });
      d.idle(d.end + 1.4, c => c
        .to(d.q('sand'), { keyframes: { y: [0, 3, 0], rotation: [0, 1.2, 0, -1.2, 0] }, transformOrigin: '50% 50%', duration: 3.6, ease: 'sine.inOut' }, 0)
        .fromTo(d.q('stream'), { drawSVG: '0% 100%' }, { drawSVG: '100% 100%', duration: .8, ease: 'power1.in', immediateRender: false }, 1)
        .fromTo(d.q('stream'), { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: .8, ease: 'power1.in', immediateRender: false }, 1.85));
    },

    /* Observer, dessiner, construire. */
    14(d) {
      d.on(d.at(240), c => { d.stroke(c, 'ferrule', 0, .2); d.stroke(c, 'lens', .1, .9); d.stroke(c, 'bar', .8, .4, .12, 'back.out(1.6)'); });
      d.on(d.at(956), c => {
        d.stroke(c, 'title', 0, .3);
        d.stroke(c, 'mini-deck', .25, .5);
        d.stroke(c, 'mini-cable', .45, 1);
        d.stroke(c, 'mini-tower', .7, .4, .3);
        d.stroke(c, 'dimt', 1.35, .25, .1);
        d.stroke(c, 'dim', 1.4, .5);
      });
      bridge(d, 1310, 1750, [1430, 1630]);
    },

    /* Deux personnes, une ligne chacune : elles se rejoignent au milieu du pont. */
    15(d) {
      d.on(d.at(950), c => d.stroke(c, 'box', 0, 1.2));
      [1120, 1360].forEach((x, i) => d.on(d.at(x) - .45, c => {
        d.stroke(c, [d.q('tower')[i]], 0, .6);
        d.pop(c, [d.q('ring')[i]], .5);
      }));
      d.q('hanger').forEach(h => d.on(d.at(d.x(h)), c => d.stroke(c, [h], 0, .45)));
      waves(d, d.end);
    }
  };
})();
