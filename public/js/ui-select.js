/* Combobox próprio acessível: opera sobre [data-ui-combobox] renderizado no servidor
   (com <input type="hidden"> portador do valor) e, como fallback, substitui qualquer
   <select> dinâmico por listbox próprio. */
(function () {
  if (window.__uiSelects) return;
  window.__uiSelects = true;

  /* Chevron de estado com morph de mola (sem bundler: equivalente à mão, sem CDN).
     Fechado/aberto seguem o aria-expanded do botão; reduced-motion troca direto. */
  function morphChevron(botao, seta, tamanho, espessura) {
    seta.innerHTML =
      '<svg width="' + tamanho + '" height="' + tamanho + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + espessura + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    const caminho = seta.querySelector('path');
    let t = botao.getAttribute('aria-expanded') === 'true' ? 1 : 0;
    let velocidade = 0;
    let quadro = 0;
    const pintar = () => {
      caminho.setAttribute('d', 'm6 ' + (9 + 6 * t) + ' 6 ' + (6 - 12 * t) + ' 6 ' + (12 * t - 6));
    };
    pintar();
    new MutationObserver(() => {
      const alvo = botao.getAttribute('aria-expanded') === 'true' ? 1 : 0;
      cancelAnimationFrame(quadro);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        t = alvo;
        velocidade = 0;
        pintar();
        return;
      }
      let anterior = performance.now();
      const passo = (agora) => {
        const dt = Math.min(0.032, (agora - anterior) / 1000);
        anterior = agora;
        velocidade += (320 * (alvo - t) - 26 * velocidade) * dt;
        t += velocidade * dt;
        pintar();
        if (Math.abs(alvo - t) > 0.001 || Math.abs(velocidade) > 0.01) {
          quadro = requestAnimationFrame(passo);
        } else {
          t = alvo;
          velocidade = 0;
          pintar();
        }
      };
      quadro = requestAnimationFrame(passo);
    }).observe(botao, { attributes: true, attributeFilter: ['aria-expanded'] });
  }

  function closeAll(except) {
    document.querySelectorAll('[data-ui-combobox] .ui-select-list').forEach(function (list) {
      var wrap = list.closest('[data-ui-combobox]');
      if (except && wrap === except) return;
      if (!list.hidden) {
        list.hidden = true;
        var btn = wrap && wrap.querySelector('.ui-select-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function wireCombobox(wrap) {
    if (wrap.dataset.uiComboboxReady) return;
    wrap.dataset.uiComboboxReady = '1';

    var input = wrap.querySelector('input[type="hidden"]');
    var button = wrap.querySelector('.ui-select-btn');
    var text = wrap.querySelector('.ui-select-text');
    var list = wrap.querySelector('.ui-select-list');
    if (!input || !button || !list) return;

    var baseLabel = wrap.dataset.label || list.getAttribute('aria-label') || '';
    var caret = wrap.querySelector('.ui-select-caret');
    if (caret) morphChevron(button, caret, 14, 3);

    function options() {
      return Array.from(list.querySelectorAll('[role="option"]'));
    }

    function sync() {
      var opts = options();
      var current = opts.find(function (o) {
        return o.dataset.value === input.value;
      }) || opts[0];
      opts.forEach(function (o) {
        var sel = o === current;
        o.setAttribute('aria-selected', String(sel));
        o.classList.toggle('selected', sel);
      });
      var labelTxt = current ? current.textContent.trim() : '';
      if (text) text.textContent = labelTxt;
      if (baseLabel) button.setAttribute('aria-label', baseLabel + ': ' + labelTxt);
    }

    function close(focusBtn) {
      list.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (focusBtn) button.focus();
    }

    function open() {
      closeAll(wrap);
      sync();
      list.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      var sel = list.querySelector('[aria-selected="true"]') || options()[0];
      if (sel) sel.focus();
    }

    function choose(value) {
      if (input.value !== value) {
        input.value = value;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      sync();
      close(true);
    }

    list.addEventListener('click', function (event) {
      var opt = event.target.closest('[role="option"]');
      if (opt && list.contains(opt)) {
        choose(opt.dataset.value || '');
      }
    });

    button.addEventListener('click', function () {
      if (list.hidden) open();
      else close(false);
    });

    button.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });

    var typeBuffer = '';
    var typeTimer = null;

    list.addEventListener('keydown', function (event) {
      var items = options();
      if (!items.length) return;
      var at = items.indexOf(document.activeElement);
      if (event.key === 'Escape') {
        close(true);
      } else if (event.key === 'Tab') {
        close(false);
        return;
      } else if (event.key === 'ArrowDown') {
        items[Math.min(at + 1, items.length - 1)].focus();
      } else if (event.key === 'ArrowUp') {
        items[Math.max(at - 1, 0)].focus();
      } else if (event.key === 'Home') {
        items[0].focus();
      } else if (event.key === 'End') {
        items[items.length - 1].focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (document.activeElement && document.activeElement.matches('[role="option"]')) {
          choose(document.activeElement.dataset.value || '');
        }
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        typeBuffer += event.key.toLowerCase();
        clearTimeout(typeTimer);
        typeTimer = setTimeout(function () {
          typeBuffer = '';
        }, 500);
        var match = items.find(function (o) {
          return o.textContent.trim().toLowerCase().startsWith(typeBuffer);
        });
        if (match) match.focus();
      } else {
        return;
      }
      event.preventDefault();
    });

    document.addEventListener('click', function (event) {
      if (!wrap.contains(event.target)) close(false);
    });

    input.addEventListener('change', sync);

    if (input.id) {
      var label = document.querySelector('label[for="' + CSS.escape(input.id) + '"]');
      if (label) {
        label.addEventListener('click', function (event) {
          event.preventDefault();
          button.focus();
        });
      }
    }

    sync();
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-ui-combobox]').forEach(wireCombobox);
  }

  function start() {
    scan(document);
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        record.addedNodes.forEach(function (node) {
          if (node instanceof HTMLElement) {
            if (node.matches('[data-ui-combobox]')) wireCombobox(node);
            scan(node);
          }
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
