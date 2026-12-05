(() => {
  'use strict';

  const WHATSAPP_NUMBER = '5585986978352';
  const DEFAULT_TAB = 'visao-geral';
  const FORM_HASH = 'formulario';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollBehavior = reduceMotion ? 'auto' : 'smooth';

  /* ------------------------------------------------------------------
     Utilitários compartilhados
     ------------------------------------------------------------------ */
  const toast = document.getElementById('toast');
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
     Abas com sincronização de URL e histórico
     ------------------------------------------------------------------ */
  function initTabs() {
    const tablist = document.querySelector('[role="tablist"]');
    const tabbar = document.querySelector('.tabbar');
    const panelsWrap = document.querySelector('.panels');
    if (!tablist || !tabbar || !panelsWrap) return null;

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const ids = tabs.map((tab) => tab.dataset.tab);
    const panelOf = (id) => document.getElementById('panel-' + id);

    function centerTab(tab) {
      if (tablist.scrollWidth <= tablist.clientWidth) return;
      const left = tab.offsetLeft - (tablist.clientWidth - tab.offsetWidth) / 2;
      tablist.scrollTo({ left, behavior: scrollBehavior });
    }

    function keepContentInView() {
      const barHeight = tabbar.offsetHeight;
      const top = panelsWrap.getBoundingClientRect().top;
      if (top < barHeight) {
        window.scrollTo({ top: window.scrollY + top - barHeight, behavior: scrollBehavior });
      }
    }

    function activate(id, { updateHash = true, push = false, focus = false, scroll = true, animate = true } = {}) {
      if (!ids.includes(id)) id = DEFAULT_TAB;

      tabs.forEach((tab) => {
        const selected = tab.dataset.tab === id;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        const panel = panelOf(tab.dataset.tab);
        if (panel) {
          panel.hidden = !selected;
          panel.classList.toggle('is-animating', selected && animate);
        }
        if (selected) {
          centerTab(tab);
          if (focus) tab.focus();
        }
      });

      if (updateHash && window.location.hash !== '#' + id) {
        if (push && history.pushState) history.pushState(null, '', '#' + id);
        else history.replaceState(null, '', '#' + id);
      }
      if (scroll) keepContentInView();
    }

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => activate(tab.dataset.tab, { push: true }));
    });

    tablist.addEventListener('keydown', (event) => {
      const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
      let next = null;
      if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      activate(tabs[next].dataset.tab, { focus: true, scroll: false, push: true });
    });

    return { activate, ids };
  }

  /* ------------------------------------------------------------------
     Atalhos de navegação e pré-preenchimento do formulário
     ------------------------------------------------------------------ */
  function goToForm(tabs, { updateHash = true, push = true, motivo = '', assunto = '' } = {}) {
    tabs.activate('contato', { updateHash, push, scroll: false });
    const form = document.getElementById('formulario');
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

    const target = form.closest('.block') || form;
    requestAnimationFrame(() => {
      const bar = document.querySelector('.tabbar');
      const offset = (bar ? bar.offsetHeight : 0) + 16;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top, behavior: scrollBehavior });

      const firstEmpty = form.elements.nome && !form.elements.nome.value.trim()
        ? form.elements.nome
        : form.querySelector('input, select, textarea');
      if (firstEmpty) firstEmpty.focus({ preventScroll: true });
    });
  }

  function initShortcuts(tabs) {
    document.querySelectorAll('[data-goto-form]').forEach((el) => {
      el.addEventListener('click', (event) => {
        event.preventDefault();
        goToForm(tabs, {
          motivo: el.dataset.motivo || '',
          assunto: el.dataset.assunto || '',
        });
      });
    });

    document.querySelectorAll('[data-goto-tab]').forEach((el) => {
      el.addEventListener('click', (event) => {
        event.preventDefault();
        tabs.activate(el.dataset.gotoTab, { push: true, scroll: true });
      });
    });
  }

  function applyHash(tabs, { initial = false } = {}) {
    const hash = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (hash === FORM_HASH) {
      goToForm(tabs, { updateHash: false, push: false });
      return;
    }
    tabs.activate(tabs.ids.includes(hash) ? hash : DEFAULT_TAB, {
      updateHash: false,
      scroll: !initial,
      animate: !initial,
    });
  }

  /* ------------------------------------------------------------------
     Filtro de Cases por área
     ------------------------------------------------------------------ */
  function initCaseFilters() {
    const buttons = Array.from(document.querySelectorAll('[data-filter]'));
    const cards = Array.from(document.querySelectorAll('#cases-grid .case'));
    if (!buttons.length || !cards.length) return;

    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        const filter = button.dataset.filter;
        buttons.forEach((btn) => {
          const active = btn === button;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', String(active));
        });

        cards.forEach((card) => {
          const categories = (card.dataset.category || '').split(/\s+/);
          card.hidden = filter !== 'all' && !categories.includes(filter);
        });
      });
    });
  }

  /* ------------------------------------------------------------------
     Cópia rápida de contatos
     ------------------------------------------------------------------ */
  function initCopy() {
    document.querySelectorAll('[data-copy]').forEach((button) => {
      const label = button.querySelector('.copy-text');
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
    const form = document.getElementById('formulario');
    if (!form) return;

    const feedback = document.getElementById('form-feedback');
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
     Seletor de tema (Escuro / Claro)
     ------------------------------------------------------------------ */
  function initTheme() {
    const buttons = Array.from(document.querySelectorAll('[data-theme-value]'));
    if (!buttons.length) return;

    const root = document.documentElement;
    const themeMeta = document.querySelector('meta[name="theme-color"]');

    function applyTheme(theme, { persist = true } = {}) {
      const isLight = theme === 'light';
      if (isLight) root.setAttribute('data-theme', 'light');
      else root.removeAttribute('data-theme');

      if (themeMeta) {
        themeMeta.setAttribute('content', isLight ? '#F8FAFC' : '#09090B');
      }

      buttons.forEach((btn) => {
        const active = btn.dataset.themeValue === (isLight ? 'light' : 'dark');
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      if (persist) {
        try { localStorage.setItem('portfolio-theme', isLight ? 'light' : 'dark'); } catch (_) {}
      }
    }

    const current = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(current, { persist: false });

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeValue));
    });
  }

  /* ------------------------------------------------------------------
     Inicialização
     ------------------------------------------------------------------ */
  function init() {
    initTheme();
    const tabs = initTabs();
    if (tabs) {
      initShortcuts(tabs);
      applyHash(tabs, { initial: true });
      window.addEventListener('hashchange', () => applyHash(tabs));
      window.addEventListener('popstate', () => applyHash(tabs));
    }
    initCaseFilters();
    initCopy();
    initForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
