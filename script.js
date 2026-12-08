/* ==========================================================================
   Cauã Amorim - Proposta de site (página única)
   JavaScript puro, sem dependências.
   ========================================================================== */
(function () {
  'use strict';

  var WA_NUMBER = '5585986978352';
  /* Origem do contato: ?origem=instagram acrescenta a marca na mensagem do WhatsApp (sem coleta de dados) */
  var ORIGEM = (function () {
    var m = /[?&]origem=([^&#]*)/.exec(location.search || '');
    if (!m) return '';
    var v;
    try { v = decodeURIComponent(m[1]); } catch (e) { return ''; }
    return v.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  })();
  var GREETING = 'Olá, Cauã! Vim pelo seu site e gostaria de conversar sobre um diagnóstico na minha operação.' +
    (ORIGEM ? ' (origem: ' + ORIGEM + ')' : '');
  var THEME_KEY = 'portfolio-theme';

  /* Links antigos (versão em abas) continuam funcionando */
  var HASH_ALIASES = {
    'visao-geral': 'topo',
    'engenharia': 'aplicacoes'
  };

  var doc = document;
  var root = doc.documentElement;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function isFinePointer() { return !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches); }
  function prefersReducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function waUrl(text) { return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text); }

  if (ORIGEM) {
    Array.prototype.forEach.call(document.querySelectorAll('a[href^="https://wa.me/' + WA_NUMBER + '?text="]'), function (a) {
      a.setAttribute('href', waUrl(GREETING));
    });
  }

  var finePointer = isFinePointer();
  var reduceMotion = prefersReducedMotion();

  /* ---------- Aviso (toast) ---------- */
  var toastEl = $('#toast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-visible'); }, 1800);
  }

  /* ---------- Tema ---------- */
  var themeBtn = $('[data-theme-toggle]');
  var metaTheme = $('meta[name="theme-color"]');

  function applyTheme(theme, save) {
    if (theme === 'light') root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#F8FAFC' : '#09090B');
    if (themeBtn) themeBtn.setAttribute('aria-pressed', String(theme === 'light'));
    if (save) {
      try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* armazenamento indisponível */ }
    }
  }
  applyTheme(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark', false);
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applyTheme(root.getAttribute('data-theme') === 'light' ? 'dark' : 'light', true);
    });
  }

  /* ---------- Rolagem suave com inércia ----------
     Só com mouse ou trackpad (pointer: fine) e sem preferência por movimento reduzido.
     Em telas de toque a rolagem é 100% nativa. */
  var scroller = (function () {
    var inertial = !reduceMotion && finePointer;
    var EASE = 0.095;
    var current = window.pageYOffset;
    var target = current;
    var lastSet = current;
    var raf = 0;
    var lastTime = 0;
    var onIdle = null;
    var timed = null; /* animação com duração fixa, usada nas âncoras */

    function maxY() { return Math.max(0, root.scrollHeight - window.innerHeight); }
    function easeInOut(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

    function fireIdle(interrupted) {
      var callback = onIdle;
      onIdle = null;
      if (callback) callback(interrupted);
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      timed = null;
    }

    function sync() {
      current = target = lastSet = window.pageYOffset;
    }

    function frame(time) {
      if (timed) {
        var p = clamp((time - timed.start) / timed.duration, 0, 1);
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

      var dt = Math.min(50, time - lastTime || 16.7);
      lastTime = time;
      var k = 1 - Math.pow(1 - EASE, dt / 16.7);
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

    window.addEventListener('scroll', function () {
      if (!raf) { sync(); return; }
      /* Rolagem externa (teclado, barra, busca): abandona a animação */
      if (Math.abs(window.pageYOffset - lastSet) > 3) { stop(); sync(); fireIdle(true); }
    }, { passive: true });

    if (inertial) {
      window.addEventListener('wheel', function (event) {
        if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        var inner = event.target.closest && event.target.closest('textarea, select');
        if (inner && inner.scrollHeight > inner.clientHeight) return;

        event.preventDefault();
        if (!raf) sync();
        if (timed) { timed = null; target = current; }
        var unit = event.deltaMode === 1 ? 34 : event.deltaMode === 2 ? window.innerHeight : 1;
        target = clamp(target + event.deltaY * unit, 0, maxY());
        if (onIdle && raf) fireIdle(true);
        start();
      }, { passive: false });
    }

    return {
      to: function (y, idleCallback) {
        var destination = clamp(y, 0, maxY());
        onIdle = idleCallback || null;
        if (inertial) {
          stop();
          sync();
          var distance = Math.abs(destination - current);
          if (distance < 2) { fireIdle(); return; }
          target = destination;
          timed = {
            from: current,
            to: destination,
            start: performance.now(),
            duration: clamp(650 + distance * 0.22, 700, 1500)
          };
          raf = requestAnimationFrame(frame);
        } else {
          window.scrollTo({ top: destination, behavior: reduceMotion ? 'auto' : 'smooth' });
          if (idleCallback) {
            /* Rolagem nativa: espera o fim real do movimento antes de avisar */
            var previous = window.pageYOffset;
            var stable = 0;
            var moved = false;
            var startedAt = performance.now();
            var poll = setInterval(function () {
              var now = window.pageYOffset;
              if (Math.abs(now - previous) > 0.5) { moved = true; stable = 0; } else stable += 1;
              previous = now;
              var arrived = Math.abs(now - destination) <= 2;
              if (arrived || (moved && stable >= 3) || performance.now() - startedAt > 6000) {
                clearInterval(poll);
                fireIdle();
              }
            }, 100);
          }
        }
      },
      jump: function (y) {
        stop();
        window.scrollTo(0, clamp(y, 0, maxY()));
        sync();
      }
    };
  })();

  /* ---------- Menu, progresso, seção ativa e efeitos da rolagem ---------- */
  var topbar = $('#topbar');
  var menuBtn = $('.menu-toggle');
  var progressBar = $('.progress span');
  var navLinks = $$('.nav-link');
  var spySections = navLinks
    .map(function (l) { return doc.getElementById((l.getAttribute('href') || '').slice(1)); })
    .filter(Boolean);
  var hero = $('.hero');
  var photoFrame = $('.photo-frame');
  var timeline = $('.timeline');
  var timelineItems = $$('.timeline-item');
  var ticking = false;

  function setMenu(open) {
    if (!topbar || !menuBtn) return;
    topbar.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', function () {
      setMenu(!topbar.classList.contains('menu-open'));
    });
    navLinks.forEach(function (l) { l.addEventListener('click', function () { setMenu(false); }); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && topbar.classList.contains('menu-open')) {
        setMenu(false);
        menuBtn.focus();
      }
    });
    doc.addEventListener('click', function (e) {
      if (topbar.classList.contains('menu-open') && !topbar.contains(e.target)) setMenu(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 980) setMenu(false);
    });
  }

  function onScroll() {
    ticking = false;
    var y = window.pageYOffset || root.scrollTop || 0;
    var max = root.scrollHeight - window.innerHeight;
    if (topbar) topbar.classList.toggle('is-scrolled', y > 8);
    if (progressBar) progressBar.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max, 0, 1) : 0) + ')';

    /* Seção ativa no menu */
    var line = (topbar ? topbar.offsetHeight : 64) + 120;
    var currentId = null;
    spySections.forEach(function (sec) {
      if (sec.getBoundingClientRect().top <= line) currentId = sec.id;
    });
    if (max > 0 && y >= max - 4 && spySections.length) currentId = spySections[spySections.length - 1].id;
    navLinks.forEach(function (l) {
      if (l.getAttribute('href') === '#' + currentId) l.setAttribute('aria-current', 'true');
      else l.removeAttribute('aria-current');
    });

    /* Foto do hero com leve profundidade enquanto o topo está visível */
    if (photoFrame && !reduceMotion && y < window.innerHeight * 1.4) {
      photoFrame.style.setProperty('--py', clamp(y * 0.07, 0, 70).toFixed(1) + 'px');
      photoFrame.style.setProperty('--zoom', (1.04 + clamp(y * 0.00022, 0, 0.12)).toFixed(4));
    }

    /* Linha do tempo: a barra preenche e os marcadores acendem conforme a leitura */
    if (timeline) {
      var rect = timeline.getBoundingClientRect();
      var reading = window.innerHeight * 0.62;
      if (rect.height > 0) {
        timeline.style.setProperty('--tl', clamp((reading - rect.top) / rect.height, 0, 1).toFixed(4));
        timelineItems.forEach(function (item) {
          item.classList.toggle('is-lit', item.getBoundingClientRect().top + 30 < reading);
        });
      }
    }
  }

  function requestTick() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(onScroll);
  }
  window.addEventListener('scroll', requestTick, { passive: true });
  window.addEventListener('resize', requestTick);
  onScroll();

  /* ---------- Formulário: referências usadas pelos botões de contato ---------- */
  var form = $('#formulario');
  var fNome = $('#f-nome');
  var fContato = $('#f-contato');
  var fMotivo = $('#f-motivo');
  var fMsg = $('#f-mensagem');
  var lastAutoMsg = '';

  function errorEl(input) { return input ? doc.getElementById('e-' + input.id.replace('f-', '')) : null; }
  function setError(input, msg) {
    var el = errorEl(input);
    input.setAttribute('aria-invalid', 'true');
    if (el) el.textContent = msg;
  }
  function clearError(input) {
    var el = errorEl(input);
    input.removeAttribute('aria-invalid');
    if (el) el.textContent = '';
  }

  /* Pré-preenchimento pelos botões que levam ao formulário */
  function prefillFrom(a) {
    var motivo = a.getAttribute('data-motivo');
    var assunto = a.getAttribute('data-assunto');
    if (motivo && fMotivo) {
      var ok = Array.prototype.some.call(fMotivo.options, function (o) { return o.value === motivo; });
      if (ok) { fMotivo.value = motivo; clearError(fMotivo); }
    }
    if (assunto && fMsg && (!fMsg.value.trim() || fMsg.value === lastAutoMsg)) {
      fMsg.value = assunto;
      lastAutoMsg = assunto;
    }
  }

  /* Foco só em mouse e teclado físico: no celular o teclado cobriria a tela */
  function focusForm() {
    var target = fNome && !fNome.value.trim() ? fNome : (fMsg || fNome);
    if (target) target.focus({ preventScroll: true });
  }

  /* ---------- Navegação por âncoras e hash ---------- */
  function scrollOffset() {
    var pad = parseFloat(window.getComputedStyle(root).scrollPaddingTop);
    return isNaN(pad) ? (topbar ? topbar.offsetHeight : 64) + 16 : pad;
  }

  /* Posição no documento pelo layout, sem ser afetada por transformações de entrada */
  function docTop(el) {
    var y = 0;
    while (el) { y += el.offsetTop; el = el.offsetParent; }
    return y;
  }

  function anchorY(id) {
    if (id === 'topo') return 0;
    var el = doc.getElementById(id);
    return el ? Math.max(0, docTop(el) - scrollOffset()) : null;
  }

  function resolveAlias(id) { return HASH_ALIASES[id] || id; }

  function currentHashId() {
    var raw = (location.hash || '').slice(1);
    if (!raw) return '';
    try { return decodeURIComponent(raw); } catch (e) { return raw; }
  }

  function focusTarget(id) {
    var el = doc.getElementById(id);
    if (!el) return;
    if (!el.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      el.setAttribute('tabindex', '-1');
    }
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }

  function goTo(id, opts) {
    opts = opts || {};
    id = resolveAlias(id);
    var y = anchorY(id);
    if (y === null) return false;
    var hash = '#' + id;
    if (opts.push && location.hash !== hash) {
      try { history.pushState(null, '', hash); } catch (e) { /* ignora */ }
    }
    scroller.to(y, function (interrupted) {
      if (interrupted) return;
      if (opts.onArrive) opts.onArrive();
      else if (opts.focus) focusTarget(id);
    });
    return true;
  }

  doc.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var raw = (a.getAttribute('href') || '').slice(1);
    if (!raw) return;
    var id;
    try { id = decodeURIComponent(raw); } catch (err) { id = raw; }
    id = resolveAlias(id);
    if (anchorY(id) === null) return;

    var toForm = id === 'formulario';
    if (toForm) prefillFrom(a);
    e.preventDefault();
    goTo(id, {
      push: true,
      focus: e.detail === 0,
      onArrive: toForm && isFinePointer() ? focusForm : null
    });
  });

  var userMoved = false;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (evt) {
    window.addEventListener(evt, function () { userMoved = true; }, { passive: true, once: true });
  });

  function jumpToHash() {
    var id = currentHashId();
    if (!id) return;
    var canonical = resolveAlias(id);
    if (canonical !== id) {
      try { history.replaceState(null, '', '#' + canonical); } catch (e) { /* ignora */ }
    }
    var y = anchorY(canonical);
    if (y !== null) scroller.jump(y);
    else dropInvalidHash();
  }

  /* Hash sem destino: limpa a URL e mantém a página no topo */
  function dropInvalidHash() {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignora */ }
  }

  if (location.hash) {
    jumpToHash();
    window.addEventListener('load', function () {
      setTimeout(function () { if (!userMoved) jumpToHash(); }, 300);
    });
  }
  window.addEventListener('hashchange', function () {
    var id = currentHashId();
    if (!id) return;
    var canonical = resolveAlias(id);
    if (canonical !== id) {
      try { history.replaceState(null, '', '#' + canonical); } catch (e) { /* ignora */ }
    }
    if (!goTo(canonical, { push: false })) dropInvalidHash();
  });

  /* ---------- Aparecer ao rolar ---------- */
  var revealIO = null;
  var revealEls = $$('[data-reveal]');

  /* Depois da entrada, remove o controle para o hover do card voltar a ter transição própria */
  function finishReveal(el) {
    var delay = parseFloat(el.style.getPropertyValue('--d')) || 0;
    setTimeout(function () {
      el.removeAttribute('data-reveal');
      el.classList.remove('is-in');
      el.style.removeProperty('--d');
    }, delay + 1000);
  }

  function revealNow(el) {
    if (!revealIO || !el.hasAttribute('data-reveal') || el.classList.contains('is-in')) return;
    el.classList.add('is-in');
    revealIO.unobserve(el);
    finishReveal(el);
  }

  if ('IntersectionObserver' in window && !reduceMotion && revealEls.length) {
    root.classList.add('reveal-ready');
    revealEls.forEach(function (el) {
      var idx = Array.prototype.filter.call(el.parentNode.children, function (c) {
        return c.hasAttribute('data-reveal');
      }).indexOf(el);
      el.style.setProperty('--d', Math.min(Math.max(idx, 0), 4) * 80 + 'ms');
    });
    revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        /* Também revela o que já ficou para trás (salto por âncora ou rolagem rápida) */
        var passed = !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
        if (!entry.isIntersecting && !passed) return;
        revealNow(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { revealIO.observe(el); });
  }

  /* ---------- Filtro das aplicações ---------- */
  var filterBtns = $$('.filter-btn');
  var appCards = $$('.app-card');

  function setFilter(key, animate) {
    var order = 0;
    filterBtns.forEach(function (b) {
      var on = b.getAttribute('data-filter') === key;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    appCards.forEach(function (card) {
      var cats = (card.getAttribute('data-category') || '').split(/\s+/);
      var show = key === 'all' || cats.indexOf(key) !== -1;
      card.hidden = !show;
      card.classList.remove('is-entering');
      if (!show) return;
      revealNow(card);
      if (animate && !reduceMotion) {
        card.style.setProperty('--n', order++);
        void card.offsetWidth; /* reinicia a animação */
        card.classList.add('is-entering');
      }
    });
    requestTick();
  }
  filterBtns.forEach(function (b) {
    b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter'), true); });
  });
  appCards.forEach(function (card) {
    card.addEventListener('animationend', function (e) {
      if (e.target === card) card.classList.remove('is-entering');
    });
  });
  var allBtn = $('.filter-btn[data-filter="all"]');
  if (allBtn) allBtn.textContent = 'Todas (' + appCards.length + ')';
  $$('[data-apply-filter]').forEach(function (a) {
    a.addEventListener('click', function () { setFilter(a.getAttribute('data-apply-filter'), false); });
  });

  /* ---------- Hero: brilho que acompanha o cursor e foto inclinada ---------- */
  function initHero() {
    if (!hero || reduceMotion || !finePointer) return;

    var photo = $('.photo', hero);
    var tx = 72;
    var ty = 45;
    var cx = tx;
    var cy = ty;
    var loop = 0;
    var visible = true;

    function animate() {
      cx += (tx - cx) * 0.07;
      cy += (ty - cy) * 0.07;
      hero.style.setProperty('--gx', cx.toFixed(2) + '%');
      hero.style.setProperty('--gy', cy.toFixed(2) + '%');
      if (visible && (Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05)) loop = requestAnimationFrame(animate);
      else loop = 0;
    }

    hero.addEventListener('pointermove', function (event) {
      var rect = hero.getBoundingClientRect();
      tx = ((event.clientX - rect.left) / rect.width) * 100;
      ty = ((event.clientY - rect.top) / rect.height) * 100;
      if (!loop && visible) loop = requestAnimationFrame(animate);

      if (photo && photoFrame) {
        var p = photo.getBoundingClientRect();
        var nx = clamp((event.clientX - (p.left + p.width / 2)) / (window.innerWidth / 2), -1, 1);
        var ny = clamp((event.clientY - (p.top + p.height / 2)) / (window.innerHeight / 2), -1, 1);
        photoFrame.style.setProperty('--rx', (-ny * 5).toFixed(2) + 'deg');
        photoFrame.style.setProperty('--ry', (nx * 6).toFixed(2) + 'deg');
      }
    }, { passive: true });

    hero.addEventListener('pointerleave', function () {
      if (photoFrame) {
        photoFrame.style.setProperty('--rx', '0deg');
        photoFrame.style.setProperty('--ry', '0deg');
      }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }).observe(hero);
    }
  }

  /* ---------- Microinterações: foco de luz nos cards e botões magnéticos ---------- */
  function initPointerEffects() {
    if (!finePointer) return;

    doc.addEventListener('pointermove', function (event) {
      var card = event.target.closest && event.target.closest('.card, .cta-banner');
      if (!card) return;
      var rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', (event.clientX - rect.left).toFixed(0) + 'px');
      card.style.setProperty('--my', (event.clientY - rect.top).toFixed(0) + 'px');
    }, { passive: true });

    if (reduceMotion) return;
    $$('.btn:not(.btn-block)').forEach(function (btn) {
      btn.addEventListener('pointermove', function (event) {
        var rect = btn.getBoundingClientRect();
        var dx = (event.clientX - (rect.left + rect.width / 2)) * 0.16;
        var dy = (event.clientY - (rect.top + rect.height / 2)) * 0.22;
        btn.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      });
      btn.addEventListener('pointerleave', function () { btn.style.transform = ''; });
    });
  }

  initHero();
  initPointerEffects();

  /* ---------- Copiar contatos ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      ta.select();
      try { doc.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      doc.body.removeChild(ta);
    });
  }

  $$('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var label = $('.copy-text', btn);
      copyText(btn.getAttribute('data-copy')).then(function () {
        btn.classList.add('is-copied');
        if (label) label.textContent = 'Copiado!';
        toast('Copiado!');
        setTimeout(function () {
          btn.classList.remove('is-copied');
          if (label) label.textContent = 'Copiar';
        }, 1800);
      }).catch(function () { toast('Não foi possível copiar'); });
    });
  });

  /* ---------- Formulário: validação e envio para o WhatsApp ---------- */
  var feedback = $('#form-feedback');

  function validContact(value) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return true;
    var digits = value.replace(/\D/g, '');
    return /^[\d\s()+\-.]+$/.test(value) && digits.length >= 10 && digits.length <= 13;
  }

  function buildMessage() {
    var linhas = [GREETING, ''];
    linhas.push('Nome ou empresa: ' + fNome.value.trim());
    if (fContato.value.trim()) linhas.push('Retorno: ' + fContato.value.trim());
    linhas.push('Motivo: ' + fMotivo.value);
    if (fMsg.value.trim()) linhas.push('Mensagem: ' + fMsg.value.trim());
    return linhas.join('\n');
  }

  function showFeedback(message, url) {
    feedback.textContent = '';
    var title = doc.createElement('p');
    title.className = 'fb-title';
    title.textContent = 'Mensagem pronta. O WhatsApp deve abrir em instantes.';
    var hint = doc.createElement('p');
    hint.textContent = 'Se não abrir, use os botões abaixo.';
    var actions = doc.createElement('div');
    actions.className = 'fb-actions';

    var open = doc.createElement('a');
    open.className = 'btn btn-primary btn-sm';
    open.href = url;
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
    open.textContent = 'Abrir WhatsApp novamente';

    var copy = doc.createElement('button');
    copy.type = 'button';
    copy.className = 'btn btn-ghost btn-sm';
    copy.textContent = 'Copiar mensagem pronta';
    copy.addEventListener('click', function () {
      copyText(message).then(function () { toast('Mensagem copiada!'); })
        .catch(function () { toast('Não foi possível copiar'); });
    });

    actions.appendChild(open);
    actions.appendChild(copy);
    feedback.appendChild(title);
    feedback.appendChild(hint);
    feedback.appendChild(actions);
    feedback.hidden = false;
  }

  if (form) {
    [fNome, fContato, fMotivo].forEach(function (inp) {
      inp.addEventListener('input', function () { clearError(inp); });
      inp.addEventListener('change', function () { clearError(inp); });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var firstInvalid = null;

      if (fNome.value.trim().length < 2) {
        setError(fNome, 'Informe seu nome ou o nome da empresa.');
        firstInvalid = firstInvalid || fNome;
      } else clearError(fNome);

      var contato = fContato.value.trim();
      if (contato && !validContact(contato)) {
        setError(fContato, 'Use um e-mail válido ou um telefone com DDD, ou deixe o campo em branco.');
        firstInvalid = firstInvalid || fContato;
      } else clearError(fContato);

      if (!fMotivo.value) {
        setError(fMotivo, 'Selecione o motivo do contato.');
        firstInvalid = firstInvalid || fMotivo;
      } else clearError(fMotivo);

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      var message = buildMessage();
      var url = waUrl(message);
      showFeedback(message, url);

      if (isFinePointer()) {
        var win = window.open(url, '_blank', 'noopener');
        if (!win) toast('Use o botão para abrir o WhatsApp');
      } else {
        /* No celular, abrir na mesma aba evita bloqueio de pop-up */
        window.location.href = url;
      }
    });
  }

  /* ---------- Barra fixa de ação (celular) ---------- */
  var sticky = $('#sticky-cta');
  var heroActions = $('.hero .hero-actions');
  var contatoSec = $('#contato');
  if (sticky && heroActions && contatoSec && 'IntersectionObserver' in window) {
    var heroPassed = false;
    var contactVisible = false;
    var updateSticky = function () { sticky.classList.toggle('is-visible', heroPassed && !contactVisible); };

    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        heroPassed = !en.isIntersecting && en.boundingClientRect.top < 0;
        updateSticky();
      });
    }, { threshold: 0 }).observe(heroActions);

    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        contactVisible = en.isIntersecting;
        updateSticky();
      });
    }, { threshold: 0.12 }).observe(contatoSec);
  }

  /* ---------- Currículo em PDF (impressão) ---------- */
  var originalTitle = doc.title;
  window.addEventListener('beforeprint', function () {
    originalTitle = doc.title;
    doc.title = 'Cauã Amorim - Currículo';
  });
  window.addEventListener('afterprint', function () { doc.title = originalTitle; });
  $$('[data-print]').forEach(function (b) {
    b.addEventListener('click', function () { window.print(); });
  });
})();
