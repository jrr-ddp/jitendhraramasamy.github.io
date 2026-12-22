/* =====================================================================
   JRR Portfolio — interactions
   Works without GSAP/Lenis (content stays visible); enhances when present.
   ===================================================================== */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2 = (n) => String(n).padStart(2, '0');

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const animate = hasGSAP && !reduceMotion;

  if (hasGSAP) gsap.registerPlugin(ScrollTrigger);

  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

  /* ==================== SMOOTH SCROLL (Lenis) ==================== */
  let lenis = null;
  if (window.Lenis && !reduceMotion) {
    lenis = new window.Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    if (hasGSAP) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
  }

  const scrollToTarget = (target) => {
    if (lenis) lenis.scrollTo(target, { duration: 1.4 });
    else if (target === 0) window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    else target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (hash.length < 2) return;
    const target = hash === '#home' ? 0 : document.querySelector(hash);
    if (target === null) return;
    e.preventDefault();
    scrollToTarget(target);
  });

  /* ==================== YEAR ==================== */
  const yearEl = $('#currentYear');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ==================== THEME ==================== */
  const themeBtn = $('#theme-button');
  const metaTheme = $('meta[name="theme-color"]');

  const syncTheme = () => {
    const light = root.dataset.theme === 'light';
    themeBtn.querySelector('i').className = light ? 'ri-sun-line' : 'ri-moon-line';
    themeBtn.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    if (metaTheme) metaTheme.setAttribute('content', light ? '#f6f4ef' : '#0b0e15');
  };

  const applyTheme = (light) => {
    root.dataset.theme = light ? 'light' : 'dark';
    try { localStorage.setItem('jrr-theme', light ? 'light' : 'dark'); } catch (err) { /* private mode */ }
    syncTheme();
    emit('theme:change', { light });
  };

  if (themeBtn) {
    syncTheme();
    themeBtn.addEventListener('click', () => {
      const light = root.dataset.theme !== 'light';
      if (!document.startViewTransition || reduceMotion) return applyTheme(light);

      const r = themeBtn.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const transition = document.startViewTransition(() => applyTheme(light));
      transition.ready.then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
          { duration: 750, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(() => {});
    });
  }

  /* ==================== MOBILE MENU ==================== */
  const navToggle = $('#nav-toggle');
  const mobileMenu = $('#mobile-menu');

  const setMenu = (open) => {
    root.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mobileMenu.setAttribute('aria-hidden', String(!open));
    mobileMenu.inert = !open;
    if (lenis) open ? lenis.stop() : lenis.start();
    else document.body.style.overflow = open ? 'hidden' : '';
  };

  if (navToggle && mobileMenu) {
    mobileMenu.inert = true;
    navToggle.addEventListener('click', () => setMenu(!root.classList.contains('nav-open')));
    $$('a', mobileMenu).forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && root.classList.contains('nav-open')) setMenu(false);
    });
    window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  /* ==================== NAV INDICATOR + ACTIVE SECTION ==================== */
  const header = $('#header');
  const navList = $('#nav-list');
  const navIndicator = $('.nav__indicator');
  const navLinks = $$('.nav__link');
  const sections = $$('main section[id], footer[id]');
  let currentSection = '';

  const moveIndicator = (link) => {
    if (!navIndicator || !link || !navList.offsetParent) return;
    navIndicator.style.width = link.offsetWidth + 'px';
    navIndicator.style.transform = `translateX(${link.offsetLeft}px)`;
    navIndicator.style.opacity = '1';
  };

  const setActiveSection = (id) => {
    if (id === currentSection) return;
    currentSection = id;
    window.__jrrSection = id;
    emit('section:change', { id });

    const navId = { testimonials: 'portfolio', footer: 'contact' }[id] || id;
    let activeLink = null;
    navLinks.forEach((a) => {
      const on = a.dataset.section === navId;
      a.classList.toggle('is-active', on);
      if (on) { a.setAttribute('aria-current', 'true'); activeLink = a; }
      else a.removeAttribute('aria-current');
    });
    moveIndicator(activeLink);
  };

  const detectSection = () => {
    const line = window.innerHeight * 0.6;
    let id = sections[0] ? sections[0].id : 'home';
    for (const s of sections) {
      if (s.getBoundingClientRect().top <= line) id = s.id;
    }
    setActiveSection(id);
  };

  /* ==================== SCROLL UI ==================== */
  const progressBar = $('#scroll-progress-bar');
  const scrollUpBtn = $('#scroll-up');
  let ticking = false;

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressBar) progressBar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      if (header) header.classList.toggle('is-scrolled', y > 30);
      if (scrollUpBtn) scrollUpBtn.classList.toggle('is-visible', y > 700);
      detectSection();
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    const active = navLinks.find((a) => a.classList.contains('is-active'));
    moveIndicator(active);
    onScroll();
  });
  onScroll();

  /* ==================== TYPEWRITER ==================== */
  const typeEl = $('#typewriter-text');
  const roles = ['Full Stack Developer', 'Software Consultant', 'Integration & Automation Specialist', 'Analyst', 'Aspiring AI Engineer'];

  const startTypewriter = () => {
    if (!typeEl) return;
    let ri = 0;
    let ci = roles[0].length;
    let deleting = true;
    typeEl.textContent = roles[0];

    const step = () => {
      const word = roles[ri];
      if (deleting) {
        ci -= 1;
        typeEl.textContent = word.slice(0, ci);
        if (ci <= 0) {
          deleting = false;
          ri = (ri + 1) % roles.length;
          return setTimeout(step, 350);
        }
        return setTimeout(step, 38);
      }
      const next = roles[ri];
      ci += 1;
      typeEl.textContent = next.slice(0, ci);
      if (ci >= next.length) {
        deleting = true;
        return setTimeout(step, 2300);
      }
      return setTimeout(step, 80);
    };
    setTimeout(step, 2600);
  };

  /* ==================== COUNTERS ==================== */
  const runCounters = () => {
    if (reduceMotion) return;
    $$('.stat__num[data-target]').forEach((el, i) => {
      const end = parseInt(el.dataset.target, 10);
      const dur = 1800 + i * 200;
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min((now - t0) / dur, 1);
        const eased = 1 - Math.pow(1 - p, 4);
        el.textContent = pad2(Math.round(eased * end));
        if (p < 1) requestAnimationFrame(step);
      };
      el.textContent = '00';
      requestAnimationFrame(step);
    });
  };

  /* ==================== HERO INTRO ==================== */
  if (animate) {
    gsap.set('.reveal-line__inner', { yPercent: 115, rotate: 3 });
    gsap.set('[data-hero-fade]', { y: 30, opacity: 0 });
    gsap.set('.hero-card', { opacity: 0, y: 70, rotateY: -28, rotateX: 12, scale: 0.9, transformPerspective: 1200 });
    gsap.set('.chip', { opacity: 0, y: 24 });
  }

  const heroIntro = () => {
    startTypewriter();
    if (!animate) return;
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.to('.reveal-line__inner', { yPercent: 0, rotate: 0, duration: 1.5, stagger: 0.12 }, 0.1)
      .to('.hero-card', { opacity: 1, y: 0, rotateY: 0, rotateX: 0, scale: 1, duration: 1.8 }, 0.15)
      .to('[data-hero-fade]', { y: 0, opacity: 1, duration: 1.2, stagger: 0.08 }, 0.35)
      .to('.chip', { opacity: 1, y: 0, duration: 1, stagger: 0.12, ease: 'back.out(1.8)' }, 0.9)
      .add(runCounters, 0.6);
  };

  /* ==================== PRELOADER ==================== */
  const preloader = $('#preloader');

  const runPreloader = () => new Promise((resolve) => {
    if (!preloader || reduceMotion) {
      if (preloader) preloader.classList.add('is-done');
      resolve();
      return;
    }
    const countEl = $('#preloader-count');
    const bar = $('#preloader-bar');
    const t0 = performance.now();
    const minTime = 1100;
    let loaded = document.readyState === 'complete';
    window.addEventListener('load', () => { loaded = true; }, { once: true });
    setTimeout(() => { loaded = true; }, 3200);

    let shown = 0;
    const tick = (now) => {
      const elapsed = now - t0;
      const goal = loaded && elapsed > minTime ? 100 : Math.min(90, (elapsed / minTime) * 90);
      shown += (goal - shown) * 0.14;
      if (goal === 100 && shown > 99.4) shown = 100;
      if (countEl) countEl.textContent = Math.round(shown);
      if (bar) bar.style.transform = `scaleX(${shown / 100})`;
      if (shown >= 100) {
        setTimeout(() => { preloader.classList.add('is-done'); resolve(); }, 180);
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  runPreloader().then(heroIntro);

  /* ==================== TABS (shared) ==================== */
  const initTabs = (tabsEl, key, onSelect) => {
    if (!tabsEl) return;
    const btns = $$('.tabs__btn', tabsEl);
    const ind = $('.tabs__indicator', tabsEl);

    const place = (btn, instant) => {
      if (!ind || !btn) return;
      if (instant) ind.style.transition = 'none';
      ind.style.width = btn.offsetWidth + 'px';
      ind.style.height = btn.offsetHeight + 'px';
      ind.style.transform = `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)`;
      if (instant) { void ind.offsetWidth; ind.style.transition = ''; }
    };

    const select = (btn) => {
      btns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      place(btn);
      if (tabsEl.scrollWidth > tabsEl.clientWidth) {
        tabsEl.scrollTo({ left: btn.offsetLeft - (tabsEl.clientWidth - btn.offsetWidth) / 2, behavior: 'smooth' });
      }
      onSelect(btn.dataset[key]);
    };

    btns.forEach((b) => {
      b.tabIndex = b.classList.contains('is-active') ? 0 : -1;
      b.addEventListener('click', () => select(b));
    });

    tabsEl.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const i = btns.findIndex((b) => b.classList.contains('is-active'));
      let n = i;
      if (e.key === 'ArrowRight') n = (i + 1) % btns.length;
      if (e.key === 'ArrowLeft') n = (i - 1 + btns.length) % btns.length;
      if (e.key === 'Home') n = 0;
      if (e.key === 'End') n = btns.length - 1;
      btns[n].focus();
      select(btns[n]);
    });

    const replace = () => place(btns.find((b) => b.classList.contains('is-active')), true);
    replace();
    window.addEventListener('resize', replace);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(replace);
  };

  /* ==================== SKILLS ==================== */
  const fillBars = (panel) => {
    const skills = $$('.skill', panel);
    skills.forEach((s) => s.classList.remove('is-filled'));
    void panel.offsetWidth;
    skills.forEach((s, i) => setTimeout(() => s.classList.add('is-filled'), 120 + i * 80));
  };

  let skillsSeen = false;
  initTabs($('.skills__tabs'), 'tab', (id) => {
    $$('.skills__panel').forEach((p) => { p.hidden = p.dataset.panel !== id; p.classList.toggle('is-active', p.dataset.panel === id); });
    const panel = $(`.skills__panel[data-panel="${id}"]`);
    if (!panel) return;
    if (animate) {
      gsap.fromTo($$('.skill', panel),
        { opacity: 0, y: 26, rotateX: -18, transformPerspective: 900 },
        { opacity: 1, y: 0, rotateX: 0, duration: 0.8, ease: 'expo.out', stagger: 0.06, clearProps: 'transform' });
    }
    if (skillsSeen) fillBars(panel);
    if (hasGSAP) ScrollTrigger.refresh();
  });

  const skillsSection = $('#skills');
  if (skillsSection && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) {
        skillsSeen = true;
        const panel = $('.skills__panel:not([hidden])');
        if (panel) fillBars(panel);
        io.disconnect();
      }
    }, { threshold: 0.25 });
    io.observe(skillsSection);
  } else {
    $$('.skill').forEach((s) => s.classList.add('is-filled'));
    skillsSeen = true;
  }

  /* ==================== JOURNEY TIMELINE ==================== */
  const timelines = $$('.timeline');
  const markReached = (tl) => {
    const line = window.innerHeight * 0.7;
    $$('.tl-item', tl).forEach((item) => item.classList.toggle('is-reached', item.getBoundingClientRect().top < line));
  };

  timelines.forEach((tl) => {
    const progress = $('.timeline__progress', tl);
    const items = $$('.tl-item', tl);

    if (!hasGSAP) {
      tl.classList.add('no-scrub');
      items.forEach((i) => i.classList.add('is-reached'));
      return;
    }

    gsap.to(progress, {
      scaleY: 1,
      ease: 'none',
      scrollTrigger: { trigger: tl, start: 'top 70%', end: 'bottom 70%', scrub: 0.4 },
    });

    items.forEach((item) => {
      ScrollTrigger.create({
        trigger: item,
        start: 'top 70%',
        onEnter: () => item.classList.add('is-reached'),
        onLeaveBack: () => item.classList.remove('is-reached'),
      });
    });

    // Scroll reveal only for the panel visible at load
    if (animate && !tl.hidden) {
      const wide = window.matchMedia('(min-width: 768px)').matches;
      items.forEach((item, i) => {
        const dir = wide ? (i % 2 === 0 ? -1 : 1) : 1;
        gsap.from($('.tl-card', item), {
          opacity: 0,
          x: dir * 70,
          rotateY: dir * -24,
          transformPerspective: 1000,
          duration: 1.1,
          ease: 'expo.out',
          scrollTrigger: { trigger: item, start: 'top 88%', once: true },
        });
      });
    }
  });

  initTabs($('.journey__tabs'), 'qtab', (id) => {
    timelines.forEach((tl) => {
      const show = tl.dataset.qpanel === id;
      tl.hidden = !show;
      tl.classList.toggle('is-active', show);
    });
    const shown = $(`.timeline[data-qpanel="${id}"]`);
    if (!shown) return;
    if (hasGSAP) ScrollTrigger.refresh();
    markReached(shown);
    if (animate) {
      gsap.fromTo($$('.tl-card', shown),
        { opacity: 0, y: 30, rotateX: -15, transformPerspective: 900 },
        { opacity: 1, y: 0, rotateX: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05, clearProps: 'transform' });
    }
  });

  /* ==================== SCROLL REVEALS ==================== */
  // fromTo with explicit end values, never gsap.from: a from() tween reads its end
  // state from the element, and ScrollTrigger re-reads it on every refresh. On cards
  // with a CSS transform transition (.spotlight) that read lands mid-transition, so
  // the start offset was recorded as the end and the cards never moved up.
  if (animate) {
    const settled = { opacity: 1, x: 0, y: 0, rotateX: 0, rotateY: 0, scale: 1 };

    $$('[data-reveal]').forEach((el) => {
      const type = el.dataset.reveal;
      const from = { opacity: 0, y: 40 };
      if (type === 'left') Object.assign(from, { x: -70, y: 0, rotateY: 22, transformPerspective: 1200 });
      if (type === 'title') Object.assign(from, { y: 50, rotateX: -40, transformPerspective: 900, transformOrigin: '50% 100%' });
      if (type === 'scale') Object.assign(from, { y: 70, scale: 0.94 });
      gsap.fromTo(el, from, {
        ...settled,
        duration: 1.3,
        ease: 'expo.out',
        clearProps: 'transform',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
    });

    $$('[data-reveal-group]').forEach((group) => {
      const is3d = group.dataset.revealGroup === '3d';
      gsap.fromTo(group.children, {
        opacity: 0,
        y: 60,
        rotateX: is3d ? 28 : 0,
        transformPerspective: 1000,
        transformOrigin: '50% 100%',
      }, {
        ...settled,
        duration: 1.2,
        ease: 'expo.out',
        stagger: 0.09,
        clearProps: 'transform',
        scrollTrigger: { trigger: group, start: 'top 85%', once: true },
      });
    });

    // Hero parallax on scroll
    gsap.to('.hero__content', {
      yPercent: -14, opacity: 0.15, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });
    gsap.to('.hero__visual', {
      yPercent: 16, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });

    // Marquee rows drift with scroll for extra depth
    gsap.to('.marquee__row:not(.marquee__row--reverse)', {
      xPercent: -6, ease: 'none',
      scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true },
    });
    gsap.to('.marquee__row--reverse', {
      xPercent: 6, ease: 'none',
      scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true },
    });

    // Footer word rises in
    gsap.from('.footer__word', {
      yPercent: 60, opacity: 0, duration: 1.6, ease: 'expo.out',
      scrollTrigger: { trigger: '.footer', start: 'top 90%', once: true },
    });
  }

  /* ==================== PROJECTS (pinned horizontal gallery) ==================== */
  const projSection = $('#portfolio');
  const projViewport = $('#projects-viewport');
  const projTrack = $('#projects-track');

  if (projSection && projViewport && projTrack) {
    const cards = $$('.project', projTrack);
    const total = cards.length;
    const curEl = $('#project-current');
    const totalEl = $('#project-total');
    const progEl = $('#project-progress');
    if (totalEl) totalEl.textContent = pad2(total);

    const updateMeta = (p) => {
      const idx = clamp(Math.round(p * (total - 1)), 0, total - 1);
      if (curEl) curEl.textContent = pad2(idx + 1);
      if (progEl) progEl.style.transform = `scaleX(${Math.max(0.06, p)})`;
    };

    const coverflow = () => {
      const vw = window.innerWidth;
      cards.forEach((card) => {
        const r = card.getBoundingClientRect();
        const t = clamp((r.left + r.width / 2 - vw / 2) / vw, -0.8, 0.8);
        card.style.setProperty('--ry', `${(-t * 26).toFixed(2)}deg`);
      });
    };

    projViewport.addEventListener('scroll', () => {
      const max = projViewport.scrollWidth - projViewport.clientWidth;
      updateMeta(max > 0 ? projViewport.scrollLeft / max : 0);
    }, { passive: true });

    if (animate) {
      gsap.matchMedia().add('(min-width: 1024px)', () => {
        projSection.classList.add('is-horizontal');
        projViewport.classList.add('is-pinned');
        const dist = () => Math.max(0, projTrack.scrollWidth - projViewport.clientWidth);

        gsap.to(projTrack, {
          x: () => -dist(),
          ease: 'none',
          scrollTrigger: {
            trigger: projSection,
            start: 'top top',
            end: () => '+=' + dist(),
            pin: true,
            scrub: 0.7,
            invalidateOnRefresh: true,
            anticipatePin: 1,
            onUpdate: (self) => { updateMeta(self.progress); coverflow(); },
            onRefresh: coverflow,
          },
        });

        return () => {
          projSection.classList.remove('is-horizontal');
          projViewport.classList.remove('is-pinned');
          cards.forEach((c) => c.style.removeProperty('--ry'));
        };
      });

      gsap.from(cards, {
        opacity: 0, y: 80, rotateY: -20, transformPerspective: 1200,
        duration: 1.2, ease: 'expo.out', stagger: 0.08,
        scrollTrigger: { trigger: projViewport, start: 'top 85%', once: true },
      });
    }
  }

  /* ==================== TESTIMONIALS (3D carousel) ==================== */
  const carousel = $('#carousel');
  if (carousel) {
    const stage = $('#carousel-stage');
    const ring = $('#carousel-ring');
    const cards = $$('.tcard', ring);
    const n = cards.length;
    const dotsWrap = $('#carousel-dots');
    const mod = (a, b) => ((a % b) + b) % b;
    let step = 0;
    let timer = null;
    let inView = false;
    let hovering = false;

    carousel.style.setProperty('--n', n);

    const dots = cards.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'carousel__dot';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', `Show testimonial ${i + 1}`);
      b.addEventListener('click', () => { goTo(i); restart(); });
      dotsWrap.appendChild(b);
      return b;
    });

    const layout = () => {
      const w = cards[0].offsetWidth;
      const radius = Math.round((w / 2) / Math.tan(Math.PI / n) + Math.min(80, w * 0.2));
      carousel.style.setProperty('--ring-r', radius + 'px');
      cards.forEach((c) => { c.style.minHeight = ''; });
      const h = Math.max(...cards.map((c) => c.offsetHeight));
      cards.forEach((c) => { c.style.minHeight = h + 'px'; });
      stage.style.height = (h + 70) + 'px';
    };

    const render = () => {
      carousel.style.setProperty('--rot', `${(-step * 360) / n}deg`);
      const active = mod(step, n);
      cards.forEach((c, i) => {
        const d = Math.min(mod(i - active, n), mod(active - i, n));
        c.classList.toggle('is-front', d === 0);
        c.classList.toggle('is-side', d === 1);
        c.setAttribute('aria-hidden', String(d !== 0));
      });
      dots.forEach((d, i) => {
        d.classList.toggle('is-active', i === active);
        d.setAttribute('aria-selected', String(i === active));
      });
    };

    const goTo = (i) => {
      let diff = i - mod(step, n);
      if (diff > n / 2) diff -= n;
      if (diff < -n / 2) diff += n;
      step += diff;
      render();
    };
    const next = () => { step += 1; render(); };
    const prev = () => { step -= 1; render(); };

    const stop = () => { clearInterval(timer); timer = null; };
    const restart = () => {
      stop();
      if (!reduceMotion && inView && !hovering) timer = setInterval(next, 5500);
    };

    $('#carousel-next').addEventListener('click', () => { next(); restart(); });
    $('#carousel-prev').addEventListener('click', () => { prev(); restart(); });

    carousel.addEventListener('pointerenter', () => { hovering = true; stop(); });
    carousel.addEventListener('pointerleave', () => { hovering = false; restart(); });
    carousel.addEventListener('focusin', () => { hovering = true; stop(); });
    carousel.addEventListener('focusout', () => { hovering = false; restart(); });
    carousel.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { next(); restart(); }
      if (e.key === 'ArrowLeft') { prev(); restart(); }
    });

    // Drag / swipe with live rotation
    let dragX = null;
    let dragDx = 0;
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragX = e.clientX;
      dragDx = 0;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('is-dragging');
      ring.style.transition = 'none';
      stop();
    });
    stage.addEventListener('pointermove', (e) => {
      if (dragX === null) return;
      dragDx = e.clientX - dragX;
      carousel.style.setProperty('--rot', `${(-step * 360) / n + dragDx * 0.25}deg`);
    });
    const endDrag = () => {
      if (dragX === null) return;
      dragX = null;
      stage.classList.remove('is-dragging');
      ring.style.transition = '';
      const moved = Math.round((dragDx * 0.25) / (360 / n));
      if (moved !== 0) step -= moved;
      else if (dragDx < -40) step += 1;
      else if (dragDx > 40) step -= 1;
      render();
      restart();
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        inView = entries.some((en) => en.isIntersecting);
        restart();
      }, { threshold: 0.35 }).observe(carousel);
    }
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : restart()));

    layout();
    render();
    window.addEventListener('resize', layout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  }

  /* ==================== POINTER EFFECTS ==================== */
  if (finePointer) {
    // Spotlight cards: track mouse position
    document.addEventListener('pointermove', (e) => {
      const el = e.target instanceof Element ? e.target.closest('.spotlight') : null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });
  }

  if (finePointer && !reduceMotion) {
    // 3D tilt
    $$('[data-tilt]').forEach((el) => {
      const inner = $('.tilt__inner', el);
      if (!inner) return;
      const max = parseFloat(el.dataset.tiltMax || '8');
      const scope = el.dataset.tiltScope ? $(el.dataset.tiltScope) || el : el;
      let raf = 0;

      scope.addEventListener('pointerenter', () => el.classList.add('is-tilting'));
      scope.addEventListener('pointermove', (e) => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const r = el.getBoundingClientRect();
          let nx;
          let ny;
          if (scope !== el) {
            const s = scope.getBoundingClientRect();
            nx = (e.clientX - (r.left + r.width / 2)) / (s.width / 2);
            ny = (e.clientY - (r.top + r.height / 2)) / (s.height / 2);
          } else {
            nx = ((e.clientX - r.left) / r.width) * 2 - 1;
            ny = ((e.clientY - r.top) / r.height) * 2 - 1;
          }
          nx = clamp(nx, -1, 1);
          ny = clamp(ny, -1, 1);
          inner.style.setProperty('--ry', `${(nx * max).toFixed(2)}deg`);
          inner.style.setProperty('--rx', `${(-ny * max).toFixed(2)}deg`);
          el.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
          el.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
        });
      });
      scope.addEventListener('pointerleave', () => {
        cancelAnimationFrame(raf);
        el.classList.remove('is-tilting');
        inner.style.setProperty('--rx', '0deg');
        inner.style.setProperty('--ry', '0deg');
      });
    });

    // Magnetic buttons
    $$('.magnetic').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        btn.style.transform = `translate(${(x * 0.2).toFixed(1)}px, ${(y * 0.3).toFixed(1)}px)`;
      });
      btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
    });
  }

  /* ==================== PROJECT DETAILS POPUP ==================== */
  const pmodal = $('#project-modal');
  const projectCards = $$('#projects-track .project');

  if (pmodal && projectCards.length && typeof pmodal.showModal === 'function') {
    // PDF.js renders the user manuals as page images inside the popup
    const PDFJS = new URL('assets/vendor/pdfjs/', document.baseURI).href;
    let pdfjsLib = null;
    const loadPdfjs = () => {
      if (!pdfjsLib) {
        pdfjsLib = import(PDFJS + 'pdf.min.js').then((lib) => {
          lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
          return lib;
        });
        pdfjsLib.catch(() => { pdfjsLib = null; });
      }
      return pdfjsLib;
    };

    const tagEl = $('#pmodal-tag');
    const titleEl = $('#pmodal-title');
    const countEl = $('#pmodal-count');
    const bodyEl = $('#pmodal-body');
    const mediaEl = $('#pmodal-media');
    const metaEl = $('#pmodal-meta');
    const contentEl = $('#pmodal-content');
    const docEl = $('#pmodal-doc');
    const total = projectCards.length;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    let current = 0;
    let session = 0; // bumps on every project change so stale async work is dropped
    let docTask = null;
    let pageObserver = null;
    let closeTimer = null;

    const teardownDoc = () => {
      session++;
      if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }
      if (docTask) { docTask.destroy().catch(() => {}); docTask = null; }
      docEl.innerHTML = '';
    };

    const renderLocked = () => {
      docEl.innerHTML = `
        <div class="pm-locked">
          <span class="pm-locked__icon"><i class="ri-lock-2-line"></i></span>
          <h3>Documentation is confidential</h3>
          <p>This project was delivered under a client confidentiality agreement, so its screens and manuals can't be shared publicly. I'm happy to walk you through the scope and how it was built.</p>
          <a href="#contact" class="btn btn--primary btn--sm" data-pm="contact"><i class="ri-chat-3-line"></i><span>Discuss this project</span></a>
        </div>`;
    };

    const renderDoc = async (path, title) => {
      const id = session;
      const url = encodeURI(path);
      docEl.innerHTML = `
        <div class="pm-doc__bar">
          <div class="pm-doc__label">
            <span class="pm-doc__icon"><i class="ri-file-text-line"></i></span>
            <span><strong>User manual</strong><small class="mono" data-doc-status>Loading document</small></span>
          </div>
          <div class="pm-doc__btns">
            <a class="btn btn--ghost btn--sm" href="${url}" target="_blank" rel="noopener noreferrer"><i class="ri-external-link-line"></i><span>Open</span></a>
            <a class="btn btn--primary btn--sm" href="${url}" download><i class="ri-download-2-line"></i><span>Download</span></a>
          </div>
        </div>
        <div class="pm-doc__pages" data-doc-pages></div>`;
      const statusEl = $('[data-doc-status]', docEl);
      const pagesEl = $('[data-doc-pages]', docEl);

      try {
        const lib = await loadPdfjs();
        if (id !== session) return;
        // verbosity 0 = errors only: the manuals' embedded fonts make PDF.js log harmless "TT: undefined function" warnings
        docTask = lib.getDocument({ url, isEvalSupported: false, verbosity: 0 });
        const pdf = await docTask.promise;
        if (id !== session) return;

        const n = pdf.numPages;
        statusEl.textContent = `PDF, ${n} page${n === 1 ? '' : 's'}`;
        const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
        if (id !== session) return;

        const figs = [];
        for (let i = 1; i <= n; i++) {
          const a = document.createElement('a');
          a.className = 'pm-page';
          a.href = `${url}#page=${i}`;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.dataset.page = String(i);
          a.style.aspectRatio = `${first.width} / ${first.height}`;
          a.setAttribute('aria-label', `${title}, page ${i} of ${n}, opens the PDF`);
          a.innerHTML = `<span class="pm-page__num mono">${i} / ${n}</span>`;
          figs.push(a);
        }
        pagesEl.append(...figs);

        // Render pages one at a time as they approach the visible area
        const queue = [];
        let busy = false;
        const renderPage = async (fig) => {
          const page = await pdf.getPage(+fig.dataset.page);
          if (id !== session) return;
          const base = page.getViewport({ scale: 1 });
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const vp = page.getViewport({ scale: (fig.clientWidth * dpr) / base.width });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
          if (id !== session) return;
          fig.prepend(canvas);
          fig.classList.add('is-rendered');
        };
        const pump = async () => {
          if (busy) return;
          busy = true;
          while (queue.length && id === session) {
            const fig = queue.shift();
            try { await renderPage(fig); } catch (err) { fig.classList.add('is-error'); }
          }
          busy = false;
        };

        const scroller = getComputedStyle(docEl).overflowY === 'auto' ? docEl : bodyEl;
        const obs = new IntersectionObserver((entries) => {
          entries.forEach((en) => {
            if (!en.isIntersecting) return;
            obs.unobserve(en.target);
            queue.push(en.target);
          });
          pump();
        }, { root: scroller, rootMargin: '900px 0px' });
        pageObserver = obs;
        figs.forEach((f) => obs.observe(f));
      } catch (err) {
        if (id !== session) return;
        // PDF.js unavailable: fall back to the browser's own PDF viewer
        statusEl.textContent = 'PDF document';
        pagesEl.innerHTML = `<iframe class="pm-doc__frame" src="${url}#view=FitH" title="${esc(title)} user manual"></iframe>`;
      }
    };

    const fill = (i) => {
      teardownDoc();
      current = (i + total) % total;
      const card = projectCards[current];
      const title = ($('.project__title', card) || {}).textContent || '';
      tagEl.textContent = ($('.project__tag', card) || {}).textContent || '';
      titleEl.textContent = title;
      countEl.textContent = `${pad2(current + 1)} / ${pad2(total)}`;

      mediaEl.innerHTML = '';
      const media = $('.project__media', card);
      if (media) {
        const clone = media.cloneNode(true);
        $$('img', clone).forEach((img) => { img.loading = 'eager'; });
        mediaEl.appendChild(clone);
      }

      const { platform, version, doc } = card.dataset;
      const docCell = doc
        ? '<button type="button" class="pmodal__doclink" data-pm="doc">View user manual <i class="ri-arrow-down-line"></i></button>'
        : 'Confidential';
      const rows = [['Platform', platform && esc(platform)], ['Release', version && esc(version)], ['Documentation', docCell]];
      metaEl.innerHTML = rows.filter((r) => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

      contentEl.innerHTML = '';
      const tpl = $('template.project__more', card);
      if (tpl) contentEl.appendChild(tpl.content.cloneNode(true));

      bodyEl.scrollTop = 0;
      docEl.scrollTop = 0;
      $('.pmodal__info', pmodal).scrollTop = 0;
      if (doc) renderDoc(doc, title);
      else renderLocked();
    };

    // Rapid prev/next presses accumulate; the content swaps once they settle
    let swapTimer = null;
    const swap = (i) => {
      current = (i + total) % total;
      countEl.textContent = `${pad2(current + 1)} / ${pad2(total)}`;
      if (reduceMotion) return fill(current);
      bodyEl.classList.add('is-swapping');
      clearTimeout(swapTimer);
      swapTimer = setTimeout(() => {
        fill(current);
        bodyEl.classList.remove('is-swapping');
      }, 220);
    };

    const openModal = (i) => {
      clearTimeout(closeTimer);
      fill(i);
      if (!pmodal.open) pmodal.showModal();
      root.classList.add('modal-open');
      if (lenis) lenis.stop();
      requestAnimationFrame(() => requestAnimationFrame(() => pmodal.classList.add('is-open')));
    };

    const closeModal = () => {
      if (!pmodal.open || !pmodal.classList.contains('is-open')) return;
      pmodal.classList.remove('is-open');
      root.classList.remove('modal-open');
      if (lenis) lenis.start();
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        pmodal.close();
        teardownDoc();
      }, reduceMotion ? 0 : 420);
    };

    projectCards.forEach((card, i) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        if (window.getSelection && String(window.getSelection()).length) return;
        openModal(i);
      });
    });

    // Close only when a click both starts and ends on the dimmed area
    let downOnScrim = false;
    pmodal.addEventListener('pointerdown', (e) => { downOnScrim = e.target === pmodal; });
    pmodal.addEventListener('click', (e) => {
      if (e.target === pmodal) {
        if (downOnScrim) closeModal();
        return;
      }
      const btn = e.target.closest('[data-pm]');
      if (!btn) return;
      const act = btn.dataset.pm;
      if (act === 'prev') swap(current - 1);
      else if (act === 'next') swap(current + 1);
      else if (act === 'doc') {
        // Phones: the manual sits below the details, so bring it into view
        if (getComputedStyle(docEl).overflowY === 'auto') docEl.scrollTo({ top: 0, behavior: 'smooth' });
        else bodyEl.scrollTo({ top: docEl.offsetTop - bodyEl.offsetTop, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      else closeModal(); // close, or "Discuss this project" (the #contact link then scrolls)
    });
    pmodal.addEventListener('cancel', (e) => { e.preventDefault(); closeModal(); });
    pmodal.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') swap(current - 1);
      else if (e.key === 'ArrowRight') swap(current + 1);
    });
  }

  /* ==================== CONTACT CARD ==================== */
  const contactPanel = $('.contact__panel');
  if (contactPanel) {
    // The border light only animates while the card is on screen
    if (!reduceMotion && 'IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        contactPanel.classList.toggle('is-live', entries[0].isIntersecting);
      }).observe(contactPanel);
    }

    if (finePointer) {
      let raf = 0;
      contactPanel.addEventListener('pointermove', (e) => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const r = contactPanel.getBoundingClientRect();
          contactPanel.style.setProperty('--px', `${e.clientX - r.left}px`);
          contactPanel.style.setProperty('--py', `${e.clientY - r.top}px`);
        });
      }, { passive: true });
    }
  }

  // Local time in Dubai and India, so visitors in other time zones know when to expect a reply
  const clocks = $$('.contact__clock[data-tz]').map((clock) => {
    const timeZone = clock.dataset.tz;
    try {
      return {
        clock,
        timeEl: $('time', clock),
        icon: $('i', clock),
        timeFmt: new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }),
        hourFmt: new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }),
      };
    } catch (err) { return null; /* no time zone data: leave this clock hidden */ }
  }).filter(Boolean);

  if (clocks.length) {
    const tick = () => {
      const now = new Date();
      clocks.forEach(({ timeEl, icon, timeFmt, hourFmt }) => {
        const hour = parseInt(hourFmt.format(now), 10);
        timeEl.textContent = timeFmt.format(now);
        timeEl.dateTime = now.toISOString();
        icon.className = hour >= 6 && hour < 19 ? 'ri-sun-line' : 'ri-moon-clear-line';
      });
    };
    tick();
    clocks.forEach(({ clock }) => { clock.hidden = false; });
    setTimeout(() => { tick(); setInterval(tick, 60000); }, 60050 - (Date.now() % 60000));
  }

  /* ==================== CONTACT FORM (EmailJS) ==================== */
  const form = $('#contact-form');
  if (form) {
    const out = $('#contact-message');
    const submit = $('#contact-submit');
    const fields = [$('#contact-name'), $('#contact-email'), $('#contact-project')];
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    const setMsg = (text, type) => {
      out.textContent = text;
      out.classList.toggle('is-error', type === 'error');
      out.classList.toggle('is-success', type === 'success');
    };

    // Gold line on top of the form fills as each field becomes valid
    const isFilled = (f) => {
      const v = f.value.trim();
      return !!v && (f.type !== 'email' || emailRe.test(v));
    };
    const updateProgress = () => {
      const done = fields.filter(isFilled).length;
      form.style.setProperty('--progress', done / fields.length);
      form.classList.toggle('is-complete', done === fields.length);
      if (done === fields.length && out.classList.contains('is-error')) setMsg('', '');
    };

    const flyPlane = () => {
      if (reduceMotion) return;
      const from = $('i', submit).getBoundingClientRect();
      const box = form.getBoundingClientRect();
      const plane = document.createElement('i');
      plane.className = 'ri-send-plane-fill contact__plane';
      plane.setAttribute('aria-hidden', 'true');
      plane.style.left = `${from.left - box.left - 3}px`;
      plane.style.top = `${from.top - box.top - 4}px`;
      plane.addEventListener('animationend', () => plane.remove());
      form.appendChild(plane);
    };

    fields.forEach((f) => f.addEventListener('input', () => {
      f.closest('.field').classList.remove('is-invalid');
      updateProgress();
    }));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let ok = true;
      fields.forEach((f) => {
        const v = f.value.trim();
        const bad = !v || (f.type === 'email' && !emailRe.test(v));
        f.closest('.field').classList.toggle('is-invalid', bad);
        if (bad) ok = false;
      });
      if (!ok) {
        setMsg('Please fill in all the details with a valid email address.', 'error');
        return;
      }
      if (!window.emailjs) {
        setMsg('The message service is unavailable right now. Please email or WhatsApp me directly.', 'error');
        return;
      }

      const label = $('span', submit);
      const icon = $('i', submit);
      submit.classList.add('is-loading');
      label.textContent = 'Sending…';
      icon.className = 'ri-loader-4-line';

      const restore = () => {
        submit.classList.remove('is-sent');
        label.textContent = 'Send Message';
        icon.className = 'ri-send-plane-line';
      };

      try {
        await window.emailjs.sendForm('service_22zun55', 'template_aza5dvj', form, 'FMUmsp_OxWTjXq0YF');
        submit.classList.remove('is-loading');
        flyPlane();
        submit.classList.add('is-sent');
        label.textContent = 'Message sent';
        icon.className = 'ri-check-line';
        setMsg('Thank you, your message has been sent. I will get back to you soon.', 'success');
        form.reset();
        updateProgress();
        setTimeout(restore, 3200);
        setTimeout(() => setMsg('', ''), 6000);
      } catch (err) {
        submit.classList.remove('is-loading');
        restore();
        setMsg('Something went wrong. Please try again or reach me on WhatsApp.', 'error');
      }
    });
  }

  /* ==================== FINAL REFRESH ==================== */
  if (hasGSAP) {
    window.addEventListener('load', () => ScrollTrigger.refresh());
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
})();
