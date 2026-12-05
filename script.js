(() => {
  'use strict';

  const WHATSAPP_NUMBER = '5585986978352';
  const DEFAULT_TAB = 'visao-geral';
  const FORM_HASH = 'formulario';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollBehavior = reduceMotion ? 'auto' : 'smooth';

  /* ------------------------------------------------------------------
     Abas com sincronização de hash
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

    function activate(id, { updateHash = true, focus = false, scroll = true } = {}) {
      if (!ids.includes(id)) id = DEFAULT_TAB;

      tabs.forEach((tab) => {
        const selected = tab.dataset.tab === id;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        const panel = panelOf(tab.dataset.tab);
        if (panel) panel.hidden = !selected;
        if (selected) {
          centerTab(tab);
          if (focus) tab.focus();
        }
      });

      if (updateHash && window.location.hash !== '#' + id) {
        history.replaceState(null, '', '#' + id);
      }
      if (scroll) keepContentInView();
    }

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => activate(tab.dataset.tab));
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
      activate(tabs[next].dataset.tab, { focus: true, scroll: false });
    });

    return { activate, ids };
  }

  /* ------------------------------------------------------------------
     Atalho de conversão: abre a aba Contato e rola até o formulário
     ------------------------------------------------------------------ */
  function goToForm(tabs, { updateHash = true } = {}) {
    tabs.activate('contato', { updateHash, scroll: false });
    const form = document.getElementById('formulario');
    if (!form) return;
    // O painel já está visível (hidden removido de forma síncrona), então o layout é válido
    const bar = document.querySelector('.tabbar');
    const offset = (bar ? bar.offsetHeight : 0) + 16;
    const top = form.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top, behavior: scrollBehavior });
    const first = form.querySelector('input, select, textarea');
    if (first) first.focus({ preventScroll: true });
  }

  function initFormShortcuts(tabs) {
    document.querySelectorAll('[data-goto-form]').forEach((el) => {
      el.addEventListener('click', (event) => {
        event.preventDefault();
        goToForm(tabs);
      });
    });
  }

  function applyHash(tabs, { initial = false } = {}) {
    const hash = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (hash === FORM_HASH) {
      goToForm(tabs, { updateHash: false });
      return;
    }
    tabs.activate(tabs.ids.includes(hash) ? hash : DEFAULT_TAB, {
      updateHash: false,
      scroll: !initial,
    });
  }

  /* ------------------------------------------------------------------
     Cópia rápida de contatos
     ------------------------------------------------------------------ */
  function initCopy() {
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

      const url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(buildMessage());
      const opened = window.open(url, '_blank', 'noopener');

      if (feedback) {
        feedback.textContent = '';
        feedback.append('Mensagem preparada. O WhatsApp foi aberto em uma nova aba para concluir o envio. ');
        if (!opened) {
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Se não abriu, clique aqui.';
          feedback.append(link);
        }
        feedback.hidden = false;
      }
      form.reset();
    });
  }

  /* ------------------------------------------------------------------
     Inicialização
     ------------------------------------------------------------------ */
  function init() {
    const tabs = initTabs();
    if (tabs) {
      initFormShortcuts(tabs);
      applyHash(tabs, { initial: true });
      window.addEventListener('hashchange', () => applyHash(tabs));
    }
    initCopy();
    initForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
