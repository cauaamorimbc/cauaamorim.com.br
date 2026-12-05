(() => {
  'use strict';

  const WHATSAPP_NUMBER = '5585986978352';
  const FORM_HASH = 'formulario';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  /* ------------------------------------------------------------------
     Utilitários compartilhados
     ------------------------------------------------------------------ */
  const toast = $('#toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 1800);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) { /* usa o fallback */ }
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    area.remove();
    return ok;
  }

  /* ------------------------------------------------------------------
     Rolagem suave com inércia (sem dependências)
     Em dispositivos de toque ou com movimento reduzido, usa a rolagem nativa.
     ------------------------------------------------------------------ */
  const scroller = (() => {
    const inertial = !reduceMotion && finePointer;
    const EASE = 0.095;
    let current = window.scrollY;
    let target = current;
    let lastSet = current;
    let raf = 0;
    let lastTime = 0;
    let onIdle = null;
    let timed = null; // animação com duração fixa (usada em navegação por âncora)

    const maxY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

    function fireIdle() {
      const callback = onIdle;
      onIdle = null;
      if (callback) callback();
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      timed = null;
    }

    function frame(time) {
      if (timed) {
        const p = clamp((time - timed.start) / timed.duration, 0, 1);
        current = timed.from + (timed.to - timed.from) * easeInOut(p);
        lastSet = current;
        window.scrollTo(0, current);
        if (p >= 1) {
          current = target = timed.to;
          timed = null;
          raf = 0;
          fireIdle();
          return;
        }
        raf = requestAnimationFrame(frame);
        return;
      }

      const dt = Math.min(50, time - lastTime || 16.7);
      lastTime = time;
      const k = 1 - Math.pow(1 - EASE, dt / 16.7);
      current += (target - current) * k;
      if (Math.abs(target - current) < 0.4) current = target;
      lastSet = current;
      window.scrollTo(0, current);
      if (current === target) {
        raf = 0;
        fireIdle();
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (raf) return;
      lastTime = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function sync() {
      current = target = lastSet = window.scrollY;
    }

    window.addEventListener('scroll', () => {
      if (!raf) { sync(); return; }
      // Rolagem externa (teclado, barra, busca): abandona a animação
      if (Math.abs(window.scrollY - lastSet) > 3) { stop(); sync(); fireIdle(); }
    }, { passive: true });

    if (inertial) {
      window.addEventListener('wheel', (event) => {
        if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        const inner = event.target.closest && event.target.closest('textarea, select');
        if (inner && inner.scrollHeight > inner.clientHeight) return;

        event.preventDefault();
        if (!raf) sync();
        if (timed) { timed = null; target = current; }
        const unit = event.deltaMode === 1 ? 34 : event.deltaMode === 2 ? window.innerHeight : 1;
        target = clamp(target + event.deltaY * unit, 0, maxY());
        if (onIdle && raf) { const interrupted = onIdle; onIdle = null; interrupted(true); }
        start();
      }, { passive: false });
    }

    return {
      to(y, idleCallback) {
        const destination = clamp(y, 0, maxY());
        onIdle = idleCallback || null;
        if (inertial) {
          stop();
          sync();
          const distance = Math.abs(destination - current);
          if (distance < 2) { fireIdle(); return; }
          target = destination;
          timed = {
            from: current,
            to: destination,
            start: performance.now(),
            duration: clamp(650 + distance * 0.22, 700, 1500),
          };
          raf = requestAnimationFrame(frame);
        } else {
          window.scrollTo({ top: destination, behavior: reduceMotion ? 'auto' : 'smooth' });
          if (idleCallback) {
            // Rolagem nativa: aguarda o fim real do movimento antes de liberar a navegação
            let previous = window.scrollY;
            let stable = 0;
            let moved = false;
            const startedAt = performance.now();
            const poll = setInterval(() => {
              const now = window.scrollY;
              if (Math.abs(now - previous) > 0.5) { moved = true; stable = 0; } else stable += 1;
              previous = now;
              const arrived = Math.abs(now - destination) <= 2;
              if (arrived || (moved && stable >= 3) || performance.now() - startedAt > 6000) {
                clearInterval(poll);
                idleCallback();
              }
            }, 100);
          }
        }
      },
      jump(y) {
        stop();
        window.scrollTo({ top: clamp(y, 0, maxY()), behavior: 'instant' });
        sync();
      },
      cancel() { stop(); sync(); },
    };
  })();

  /* ------------------------------------------------------------------
     Navegação por abas, menu mobile e sincronização de URL
     ------------------------------------------------------------------ */
  const DEFAULT_TAB = 'visao-geral';
  const topbar = $('#topbar');
  const nav = $('#site-nav');
  const tabs = $$('[role="tab"]', nav);
  const tabIds = tabs.map((tab) => tab.dataset.tab);
  const indicator = $('.nav-indicator', nav);
  const menuToggle = $('.menu-toggle');
  const panelsWrap = $('#conteudo');
  const panelOf = (id) => document.getElementById('panel-' + id);

  let currentTab = DEFAULT_TAB;
  let userMoved = false;
  let revealApi = null; // preenchido por initReveal

  const barHeight = () => (topbar ? topbar.offsetHeight : 64);

  function setHash(id, push) {
    const next = '#' + id;
    if (window.location.hash === next) return;
    try {
      if (push) history.pushState(null, '', next);
      else history.replaceState(null, '', next);
    } catch (_) { /* ambiente sem History API */ }
  }

  function moveIndicator(id) {
    if (!indicator) return;
    const tab = tabs.find((item) => item.dataset.tab === id);
    if (!tab || nav.offsetParent === null || getComputedStyle(indicator).display === 'none') {
      indicator.classList.remove('is-ready');
      return;
    }
    const padding = 14;
    indicator.style.width = Math.max(0, tab.offsetWidth - padding * 2) + 'px';
    indicator.style.transform = 'translateX(' + (tab.offsetLeft + padding) + 'px)';
    indicator.classList.add('is-ready');
  }

  function contentTop() {
    return panelsWrap.getBoundingClientRect().top + window.scrollY - barHeight() + 1;
  }

  function activate(id, { updateHash = true, push = false, focus = false, scroll = false, immediate = false } = {}) {
    if (!tabIds.includes(id)) id = DEFAULT_TAB;
    const changed = id !== currentTab;

    tabs.forEach((tab) => {
      const selected = tab.dataset.tab === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });

    tabIds.forEach((panelId) => {
      const panel = panelOf(panelId);
      if (!panel) return;
      if (panelId === id) {
        if (changed && revealApi) revealApi.reset(panel);
        panel.hidden = false;
      } else {
        panel.hidden = true;
      }
    });

    currentTab = id;
    moveIndicator(id);
    if (updateHash) setHash(id, push);

    if (scroll) {
      if (immediate) scroller.jump(contentTop());
      else scroller.to(contentTop());
    }
    requestTick();
  }

  function goToForm({ push = true, immediate = false, motivo = '', assunto = '' } = {}) {
    activate('contato', { updateHash: false });
    const form = $('#formulario');
    if (!form) return;

    if (motivo && form.elements.motivo) {
      const hasOption = Array.from(form.elements.motivo.options).some((opt) => opt.value === motivo);
      if (hasOption) {
        form.elements.motivo.value = motivo;
        form.elements.motivo.dispatchEvent(new Event('change'));
      }
    }
    if (assunto && form.elements.mensagem && !form.elements.mensagem.value.trim()) {
      form.elements.mensagem.value = assunto;
    }

    setHash(FORM_HASH, push);
    const block = form.closest('.block') || form;
    const y = block.getBoundingClientRect().top + window.scrollY - barHeight() - 24;
    if (immediate) scroller.jump(y);
    else scroller.to(y);

    const firstField = form.elements.nome && !form.elements.nome.value.trim()
      ? form.elements.nome
      : form.querySelector('input, select, textarea');
    if (firstField) firstField.focus({ preventScroll: true });
  }

  function applyHash({ initial = false } = {}) {
    const hash = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (hash === FORM_HASH) {
      goToForm({ push: false, immediate: initial });
      return;
    }
    activate(tabIds.includes(hash) ? hash : DEFAULT_TAB, { updateHash: false, scroll: !initial });
  }

  function initNavigation() {
    document.addEventListener('click', (event) => {
      const el = event.target.closest && event.target.closest('[data-tab], [data-goto-tab], [data-goto-top], [data-goto-form]');
      if (!el) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();

      if (el.hasAttribute('data-goto-form')) {
        goToForm({ motivo: el.dataset.motivo || '', assunto: el.dataset.assunto || '' });
      } else if (el.hasAttribute('data-goto-top')) {
        scroller.to(0);
      } else {
        activate(el.dataset.tab || el.dataset.gotoTab, { push: true, scroll: true });
      }
      closeMenu();
    });

    nav.addEventListener('keydown', (event) => {
      const index = tabIds.indexOf(currentTab);
      let next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      activate(tabIds[next], { push: true, focus: true });
    });

    window.addEventListener('hashchange', () => applyHash());

    ['wheel', 'touchstart', 'keydown'].forEach((name) => {
      window.addEventListener(name, (event) => {
        if (name === 'keydown' && !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) return;
        userMoved = true;
      }, { passive: true });
    });

    // Reposiciona o #formulario inicial depois que fontes e imagens definem a altura final
    const settle = () => {
      if (userMoved) return;
      if (decodeURIComponent(window.location.hash.replace(/^#/, '')) === FORM_HASH) applyHash({ initial: true });
    };
    window.addEventListener('load', settle);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
  }

  /* Menu mobile */
  function closeMenu() {
    if (!topbar || !menuToggle) return;
    topbar.classList.remove('menu-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Abrir menu');
  }

  function initMenu() {
    if (!topbar || !menuToggle) return;
    menuToggle.addEventListener('click', () => {
      const open = !topbar.classList.contains('menu-open');
      topbar.classList.toggle('menu-open', open);
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && topbar.classList.contains('menu-open')) {
        closeMenu();
        menuToggle.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (topbar.classList.contains('menu-open') && !topbar.contains(event.target)) closeMenu();
    });
    window.matchMedia('(min-width: 861px)').addEventListener('change', (event) => {
      if (event.matches) closeMenu();
    });
  }

  /* ------------------------------------------------------------------
     Efeitos guiados pela rolagem (progresso, topbar, parallax, timeline)
     ------------------------------------------------------------------ */
  const hero = $('.hero');
  const photoFrame = $('.photo-frame');
  const timeline = $('.timeline');
  const timelineItems = $$('.timeline-item');
  let ticking = false;

  function onScroll() {
    ticking = false;
    const y = window.scrollY;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    document.documentElement.style.setProperty('--progress', clamp(y / max, 0, 1).toFixed(4));
    if (topbar) topbar.classList.toggle('is-scrolled', y > 24);

    if (photoFrame && !reduceMotion && y < window.innerHeight * 1.4) {
      photoFrame.style.setProperty('--py', clamp(y * 0.07, 0, 70).toFixed(1) + 'px');
      photoFrame.style.setProperty('--zoom', (1.04 + clamp(y * 0.00022, 0, 0.12)).toFixed(4));
    }

    if (timeline && !timeline.closest('[hidden]')) {
      const rect = timeline.getBoundingClientRect();
      const line = window.innerHeight * 0.62;
      if (rect.height > 0) {
        timeline.style.setProperty('--tl', clamp((line - rect.top) / rect.height, 0, 1).toFixed(4));
        timelineItems.forEach((item) => {
          item.classList.toggle('is-lit', item.getBoundingClientRect().top + 30 < line);
        });
      }
    }
  }

  function requestTick() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(onScroll);
  }

  function initScrollEffects() {
    window.addEventListener('scroll', requestTick, { passive: true });
    window.addEventListener('resize', () => {
      requestTick();
      moveIndicator(currentTab);
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => moveIndicator(currentTab));
    }
    onScroll();
  }

  /* ------------------------------------------------------------------
     Revelação progressiva ao rolar
     ------------------------------------------------------------------ */
  function initReveal() {
    if (reduceMotion || !('IntersectionObserver' in window)) return;

    const selector = [
      '.section-kicker', '.section-title', '.lead-text', '.about-header',
      '.card', '.cta-banner', '.notice', '.filter-bar',
      '.contact-lead', '.contact-sub', '#contato .hero-actions', '.form-intro',
    ].join(',');

    const items = $$(selector).filter((el) => !el.closest('.hero') && !(el.parentElement && el.parentElement.closest(selector)));
    const counters = new Map();

    items.forEach((el) => {
      const parent = el.parentElement;
      const index = counters.get(parent) || 0;
      counters.set(parent, index + 1);
      el.style.setProperty('--d', Math.min(index, 5) * 85 + 'ms');
      el.setAttribute('data-reveal', '');
    });

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -8% 0px' });

    items.forEach((el) => observer.observe(el));

    // Ao abrir uma aba, os elementos dela voltam ao estado inicial e são revelados de novo
    revealApi = {
      reset(panel) {
        items.forEach((el) => {
          if (!panel.contains(el)) return;
          el.classList.remove('is-in');
          observer.observe(el);
        });
      },
    };
  }

  /* ------------------------------------------------------------------
     Hero: título em palavras, contadores, brilho e inclinação da foto
     ------------------------------------------------------------------ */
  function splitTitle() {
    const title = $('.hero-title');
    if (!title || title.dataset.split) return;
    const text = title.textContent.trim();
    title.setAttribute('aria-label', text);
    title.dataset.split = 'true';
    title.textContent = '';

    text.split(/\s+/).forEach((word, index, list) => {
      const mask = document.createElement('span');
      mask.className = 'w' + (/^Automação/.test(word) ? ' is-accent' : '');
      mask.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span');
      inner.textContent = word;
      inner.style.setProperty('--i', index);
      mask.appendChild(inner);
      title.appendChild(mask);
      if (index < list.length - 1) title.appendChild(document.createTextNode(' '));
    });
  }

  function countUp() {
    if (reduceMotion) return;
    $$('.proof-strip .proof-value').forEach((el) => {
      const original = el.textContent;
      const match = original.match(/(\d[\d.]*)/);
      if (!match) return;
      const final = parseInt(match[1].replace(/\./g, ''), 10);
      if (!Number.isFinite(final) || final < 2) return;
      const before = original.slice(0, match.index);
      const after = original.slice(match.index + match[1].length);
      const format = new Intl.NumberFormat('pt-BR');
      const duration = 1700;
      const begin = performance.now() + 250;

      el.setAttribute('aria-label', original);
      const step = (now) => {
        const progress = clamp((now - begin) / duration, 0, 1);
        const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
        el.textContent = before + format.format(Math.round(final * eased)) + after;
        if (progress < 1) requestAnimationFrame(step);
        else { el.textContent = original; el.removeAttribute('aria-label'); }
      };
      el.textContent = before + '0' + after;
      requestAnimationFrame(step);
    });
  }

  function initCounters() {
    const strip = $('.proof-strip');
    if (!strip || reduceMotion || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      countUp();
    }, { threshold: 0.4 });
    observer.observe(strip);
  }

  function initHero() {
    if (!hero) return;

    $$('.hero-copy > *:not(.hero-title)', hero).forEach((el, index) => el.style.setProperty('--k', index));
    if (!reduceMotion) splitTitle();

    const reveal = () => {
      hero.classList.remove('hero--pending');
      hero.classList.add('is-ready');
    };
    const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([fontsReady, new Promise((resolve) => setTimeout(resolve, 900))]).then(() => requestAnimationFrame(reveal));

    if (reduceMotion || !finePointer) return;

    // Brilho que acompanha o cursor (com suavização) e leve inclinação da foto
    let tx = 72;
    let ty = 45;
    let cx = tx;
    let cy = ty;
    let loop = 0;
    let visible = true;
    const photo = $('.photo', hero);

    const animate = () => {
      cx += (tx - cx) * 0.07;
      cy += (ty - cy) * 0.07;
      hero.style.setProperty('--gx', cx.toFixed(2) + '%');
      hero.style.setProperty('--gy', cy.toFixed(2) + '%');
      if (visible && (Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05)) loop = requestAnimationFrame(animate);
      else loop = 0;
    };

    hero.addEventListener('pointermove', (event) => {
      const rect = hero.getBoundingClientRect();
      tx = ((event.clientX - rect.left) / rect.width) * 100;
      ty = ((event.clientY - rect.top) / rect.height) * 100;
      if (!loop && visible) loop = requestAnimationFrame(animate);

      if (photo && photoFrame) {
        const p = photo.getBoundingClientRect();
        const nx = clamp((event.clientX - (p.left + p.width / 2)) / (window.innerWidth / 2), -1, 1);
        const ny = clamp((event.clientY - (p.top + p.height / 2)) / (window.innerHeight / 2), -1, 1);
        photoFrame.style.setProperty('--rx', (-ny * 5).toFixed(2) + 'deg');
        photoFrame.style.setProperty('--ry', (nx * 6).toFixed(2) + 'deg');
      }
    }, { passive: true });

    hero.addEventListener('pointerleave', () => {
      if (photoFrame) {
        photoFrame.style.setProperty('--rx', '0deg');
        photoFrame.style.setProperty('--ry', '0deg');
      }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }).observe(hero);
    }
  }

  /* ------------------------------------------------------------------
     Microinterações: foco de luz nos cards e botões magnéticos
     ------------------------------------------------------------------ */
  function initPointerEffects() {
    if (!finePointer) return;

    document.addEventListener('pointermove', (event) => {
      const card = event.target.closest && event.target.closest('.card, .cta-banner');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', (event.clientX - rect.left).toFixed(0) + 'px');
      card.style.setProperty('--my', (event.clientY - rect.top).toFixed(0) + 'px');
    }, { passive: true });

    if (reduceMotion) return;
    $$('.btn:not(.btn-block)').forEach((btn) => {
      btn.addEventListener('pointermove', (event) => {
        const rect = btn.getBoundingClientRect();
        const dx = (event.clientX - (rect.left + rect.width / 2)) * 0.16;
        const dy = (event.clientY - (rect.top + rect.height / 2)) * 0.22;
        btn.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      });
      btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
    });
  }

  /* ------------------------------------------------------------------
     Filtro de Cases por área
     ------------------------------------------------------------------ */
  function initCaseFilters() {
    const buttons = $$('[data-filter]');
    const cards = $$('#cases-grid .case');
    if (!buttons.length || !cards.length) return;

    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        const filter = button.dataset.filter;
        buttons.forEach((btn) => {
          const active = btn === button;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', String(active));
        });

        let order = 0;
        cards.forEach((card) => {
          const categories = (card.dataset.category || '').split(/\s+/);
          const show = filter === 'all' || categories.includes(filter);
          card.hidden = !show;
          card.classList.remove('is-entering');
          if (show) {
            card.classList.add('is-in');
            card.style.setProperty('--n', order++);
            void card.offsetWidth;
            card.classList.add('is-entering');
          }
        });
        requestTick();
      });
    });

    cards.forEach((card) => card.addEventListener('animationend', () => card.classList.remove('is-entering')));
  }

  /* ------------------------------------------------------------------
     Cópia rápida de contatos
     ------------------------------------------------------------------ */
  function initCopy() {
    $$('[data-copy]').forEach((button) => {
      const label = $('.copy-text', button);
      const original = label ? label.textContent : '';
      let resetTimer = null;

      button.addEventListener('click', async () => {
        const ok = await copyText(button.dataset.copy);
        if (!ok) {
          showToast('Não foi possível copiar');
          return;
        }
        button.classList.add('is-copied');
        if (label) label.textContent = 'Copiado!';
        showToast('Copiado!');
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          button.classList.remove('is-copied');
          if (label) label.textContent = original;
        }, 1800);
      });
    });
  }

  /* ------------------------------------------------------------------
     Formulário com envio para o WhatsApp
     ------------------------------------------------------------------ */
  function initForm() {
    const form = $('#formulario');
    if (!form) return;

    const feedback = $('#form-feedback');
    const fields = {
      nome: form.elements.nome,
      contato: form.elements.contato,
      motivo: form.elements.motivo,
      mensagem: form.elements.mensagem,
    };

    const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    const isPhone = (value) => {
      const digits = value.replace(/\D/g, '');
      return /^[\d\s()+\-.]+$/.test(value) && digits.length >= 10 && digits.length <= 13;
    };

    const rules = {
      nome: (value) => (value ? '' : 'Nome ou empresa obrigatório.'),
      contato: (value) => (isEmail(value) || isPhone(value) ? '' : 'WhatsApp ou e-mail válido obrigatório.'),
      motivo: (value) => (value ? '' : 'Motivo do contato obrigatório.'),
    };

    function setError(name, message) {
      const field = fields[name];
      const output = document.getElementById('e-' + name);
      if (!field || !output) return;
      output.textContent = message;
      if (message) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    }

    function validate() {
      let firstInvalid = null;
      Object.keys(rules).forEach((name) => {
        const message = rules[name](fields[name].value.trim());
        setError(name, message);
        if (message && !firstInvalid) firstInvalid = fields[name];
      });
      return firstInvalid;
    }

    Object.keys(rules).forEach((name) => {
      const clear = () => {
        if (fields[name].getAttribute('aria-invalid') === 'true') {
          setError(name, rules[name](fields[name].value.trim()));
        }
      };
      fields[name].addEventListener('input', clear);
      fields[name].addEventListener('change', clear);
    });

    function buildMessage() {
      const lines = [
        'Olá, Cauã! Vim pelo seu portfólio e gostaria de conversar.',
        '',
        '*Nome ou empresa:* ' + fields.nome.value.trim(),
        '*Contato para retorno:* ' + fields.contato.value.trim(),
        '*Motivo do contato:* ' + fields.motivo.value,
      ];
      const extra = fields.mensagem.value.trim();
      if (extra) lines.push('*Mensagem:* ' + extra);
      return lines.join('\n');
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (feedback) feedback.hidden = true;

      const invalid = validate();
      if (invalid) {
        invalid.focus();
        return;
      }

      const message = buildMessage();
      const url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message);
      window.open(url, '_blank', 'noopener');

      if (feedback) {
        feedback.textContent = '';

        const statusText = document.createElement('p');
        statusText.textContent = 'Mensagem preparada. O WhatsApp foi aberto em uma nova aba para concluir o envio.';

        const actions = document.createElement('div');
        actions.className = 'feedback-actions';

        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'btn btn-ghost btn-sm';
        link.textContent = 'Abrir WhatsApp novamente';

        const copyMsgBtn = document.createElement('button');
        copyMsgBtn.type = 'button';
        copyMsgBtn.className = 'copy-btn';
        copyMsgBtn.textContent = 'Copiar mensagem pronta';
        copyMsgBtn.addEventListener('click', async () => {
          const ok = await copyText(message);
          showToast(ok ? 'Mensagem copiada!' : 'Não foi possível copiar');
        });

        actions.append(link, copyMsgBtn);
        feedback.append(statusText, actions);
        feedback.hidden = false;
      }
      form.reset();
    });
  }

  /* ------------------------------------------------------------------
     Tema (Escuro / Claro)
     ------------------------------------------------------------------ */
  function initTheme() {
    const button = $('[data-theme-toggle]');
    if (!button) return;

    const root = document.documentElement;
    const themeMeta = $('meta[name="theme-color"]');

    function applyTheme(theme, { persist = true } = {}) {
      const isLight = theme === 'light';
      if (isLight) root.setAttribute('data-theme', 'light');
      else root.removeAttribute('data-theme');

      if (themeMeta) themeMeta.setAttribute('content', isLight ? '#F8FAFC' : '#09090B');
      button.setAttribute('aria-pressed', String(isLight));

      if (persist) {
        try { localStorage.setItem('portfolio-theme', isLight ? 'light' : 'dark'); } catch (_) {}
      }
    }

    applyTheme(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark', { persist: false });
    button.addEventListener('click', () => {
      applyTheme(root.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
    });
  }

  /* ------------------------------------------------------------------
     Inicialização
     ------------------------------------------------------------------ */
  function init() {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    initTheme();
    initMenu();
    initNavigation();
    initScrollEffects();
    initReveal();
    initCounters();
    initHero();
    initPointerEffects();
    initCaseFilters();
    initCopy();
    initForm();
    applyHash({ initial: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
