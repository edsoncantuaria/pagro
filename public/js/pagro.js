/* PAGRO — interações compartilhadas: reveal, popovers, toasts, modal e gaveta de recibo */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  (function () {
    var itens = $$('[data-rev]');
    if (!itens.length || !('IntersectionObserver' in window)) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.documentElement.classList.add('js-rev');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('in', e.isIntersecting); });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    itens.forEach(function (el) { io.observe(el); });
  })();

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.info>button');
    $$('.info.open').forEach(function (el) {
      if (!btn || !el.contains(btn)) {
        el.classList.remove('open');
        var ob = el.querySelector(':scope > button');
        if (ob) ob.setAttribute('aria-expanded', 'false');
      }
    });
    if (btn) {
      var opened = btn.parentElement.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(opened));
      e.stopPropagation();
    }

    var menuBtn = e.target.closest('.ui-menu-btn');
    var insideMenu = e.target.closest('.ui-menu');
    $$('.ui-menu').forEach(function (m) {
      if (!insideMenu || m !== insideMenu) {
        var b = m.querySelector('.ui-menu-btn');
        var l = m.querySelector('.ui-menu-list');
        if (b) b.setAttribute('aria-expanded', 'false');
        if (l) l.hidden = true;
      }
    });
    if (menuBtn) {
      var list = menuBtn.parentElement.querySelector('.ui-menu-list');
      if (list) {
        var open = list.hidden;
        list.hidden = !open;
        menuBtn.setAttribute('aria-expanded', String(open));
        if (open) {
          var first = list.querySelector('[role="menuitem"]');
          if (first) first.focus();
        }
      }
    } else if (e.target.closest('.ui-menu-item')) {
      var parentMenu = e.target.closest('.ui-menu');
      if (parentMenu) {
        var mb = parentMenu.querySelector('.ui-menu-btn');
        var ml = parentMenu.querySelector('.ui-menu-list');
        if (mb) mb.setAttribute('aria-expanded', 'false');
        if (ml) ml.hidden = true;
      }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') {
      var aberto = $('.modal-backdrop.open, .drawer-backdrop.open');
      if (!aberto) return;
      var f = $$("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])", aberto)
        .filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var a = f[0], z = f[f.length - 1], fora = !aberto.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === a || fora)) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && (document.activeElement === z || fora)) { e.preventDefault(); a.focus(); }
    } else if (e.key === 'Escape') {
      $$('.info.open').forEach(function (el) {
        el.classList.remove('open');
        var ob = el.querySelector(':scope > button');
        if (ob) {
          ob.setAttribute('aria-expanded', 'false');
          ob.focus();
        }
      });
      $$('.ui-menu').forEach(function (m) {
        var b = m.querySelector('.ui-menu-btn');
        var l = m.querySelector('.ui-menu-list');
        if (l && !l.hidden) {
          l.hidden = true;
          if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
        }
      });
      window.closeModal();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && document.activeElement && document.activeElement.closest('.ui-menu-list')) {
      var list = document.activeElement.closest('.ui-menu-list');
      var items = $$('[role="menuitem"]', list);
      var idx = items.indexOf(document.activeElement);
      if (items.length) {
        e.preventDefault();
        var next = e.key === 'ArrowDown' ? Math.min(idx + 1, items.length - 1) : Math.max(idx - 1, 0);
        items[next].focus();
      }
    }
  });

  // barra inferior no mobile: traz o item atual para dentro da área visível
  var ativo = $('.sidebar .nav-item.active');
  if (ativo) {
    var barra = ativo.parentNode;
    if (barra.scrollWidth > barra.clientWidth) {
      barra.scrollLeft = ativo.offsetLeft - (barra.clientWidth - ativo.offsetWidth) / 2;
    }
  }

  var toastTimer = null;
  window.pagroToast = function (msg, ok, action) {
    var t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.replaceChildren();
    var span = document.createElement('span');
    span.textContent = msg;
    t.appendChild(span);
    if (action && action.label) {
      var act = action.href ? document.createElement('a') : document.createElement('button');
      act.className = 'toast-action';
      act.textContent = action.label;
      if (action.href) {
        act.href = action.href;
      } else {
        act.type = 'button';
        act.addEventListener('click', function () {
          t.classList.remove('show');
          if (typeof action.onClick === 'function') action.onClick();
        });
      }
      t.appendChild(act);
    }
    t.classList.toggle('ok', !!ok);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, action ? 5200 : 3600);
  };

  var lastFocus = null;
  window.openModal = function (id) {
    var m = document.getElementById(id);
    if (!m) return;
    lastFocus = document.activeElement;
    m.classList.add('open');
    var b = m.querySelector('.btn-primary, .btn-danger, button');
    if (b) b.focus();
  };
  window.closeModal = function () {
    $$('.modal-backdrop.open, .drawer-backdrop.open').forEach(function (m) { m.classList.remove('open'); });
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  $$('.modal-backdrop').forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target === m) window.closeModal(); });
  });
  $$('[data-close-modal]').forEach(function (b) { b.addEventListener('click', window.closeModal); });

  window.pagroBRL = function (centavos) {
    var neg = centavos < 0;
    var txt = (Math.abs(centavos) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return neg ? '− ' + txt : txt;
  };

  window.pagroCopy = function (texto, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).catch(function () {});
    }
    window.pagroToast(msg || 'Copiado.', true);
  };

  var btnSair = $('#btn-sair');
  if (btnSair) {
    btnSair.addEventListener('click', function () {
      fetch('/api/auth/logout', { method: 'POST' }).then(function () {
        window.location.href = '/login';
      });
    });
  }

  // todo dado vindo da API ou do usuário passa por aqui antes de entrar em innerHTML (texto ou atributo)
  var ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ENTIDADES[c]; });
  }
  window.pagroEsc = esc;
  function ensureDrawer() {
    var d = $('#drawer-recibo');
    if (d) return d;
    d = document.createElement('div');
    d.id = 'drawer-recibo';
    d.className = 'drawer-backdrop';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-label', 'Recibo da venda');
    d.innerHTML = '<div class="drawer"><div class="d-close"><button type="button" class="btn btn-sm" data-close-drawer>Fechar ✕</button></div><div class="receipt" id="drawer-receipt"></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-close-drawer]')) window.closeModal();
    });
    return d;
  }

  function linhaParcela(p) {
    var aberta = p.status === 'pendente' || p.status === 'vencida';
    var acao = aberta
      ? ' <a href="/checkout?parcela=' + encodeURIComponent(p.id) + '" class="btn btn-dark btn-sm">Pagar</a>'
      : '';
    return '<div class="r-line"><span>Parcela ' + esc(p.numero) + '/' + esc(p.total) + ' · ' + esc(p.vencimento) + ' · ' + esc(p.status) + '</span><span>' + window.pagroBRL(p.valorCentavos) + acao + '</span></div>';
  }

  window.pagroRecibo = function (reg) {
    var d = ensureDrawer();
    var st = String(reg.status).toLowerCase();
    var paga = st === 'paga' || st === 'aprovado';
    var parcial = st === 'parcial';
    var pend = st === 'pendente';
    var estor = st === 'reembolsada' || st === 'reembolsado';
    var venc = st === 'vencida';
    var pago = reg.pagoCentavos != null ? reg.pagoCentavos : (paga || estor ? reg.valorCentavos : 0);
    var taxa = reg.taxaCentavos || 0;
    var reemb = reg.reembolsadoCentavos || 0;
    var linhas = [['Cliente', reg.cliente], ['Item', reg.item], ['Método', reg.metodo.replace(/ · \d+×/, '')], ['Data', reg.quando]];
    var rot = 'Você recebe', val = pago - taxa - reemb;
    var extra = [['Valor cobrado', window.pagroBRL(reg.valorCentavos)]];
    if (parcial) extra.push(['Pago até agora', window.pagroBRL(pago)]);
    if (taxa) extra.push(['Taxas do provedor', '− ' + window.pagroBRL(taxa)]);
    if (reemb) extra.push(['Estornado', '− ' + window.pagroBRL(reemb)]);
    if (pend) { rot = 'A receber ao compensar'; val = reg.valorCentavos; }
    if (venc) { rot = 'Em aberto'; val = reg.valorCentavos - pago; }
    if (estor) { rot = 'Saldo da venda'; val = 0; }
    var carimbo = paga ? 'Paga' : parcial ? 'Parcial' : pend ? 'Pendente' : venc ? 'Vencida' : 'Reembolsada';
    var cls = paga ? '' : (parcial || pend) ? ' amber' : estor ? ' estorno' : ' red';
    var n = 0;
    function ln(k, v) { return '<div class="r-line print-line" style="animation-delay:' + (n++ * 60) + 'ms"><span>' + esc(k) + '</span><span>' + esc(v) + '</span></div>'; }
    var html = '<h4>' + esc(reg.nomeLoja) + ' — ' + esc(reg.tipoRef || 'Recibo') + '</h4><div class="r-dash"></div>';
    linhas.forEach(function (l) { html += ln(l[0], l[1]); });
    html += '<div class="r-dash"></div>';
    extra.forEach(function (l) { html += ln(l[0], l[1]); });
    html += '<div class="r-total print-line" style="animation-delay:' + (n * 60) + 'ms"><span>' + rot + '</span><span>' + window.pagroBRL(val) + '</span></div>';
    if (reg.parcelas && reg.parcelas.length > 1) {
      html += '<div class="r-dash"></div>' + reg.parcelas.map(linhaParcela).join('');
    }
    html += '<div class="r-dash"></div><p class="r-center">' + esc(reg.ref) + '</p>';
    html += '<p class="center mt16"><span class="stamp animate' + cls + '">' + carimbo + '</span></p>';
    html += '<div class="r-actions">';
    if (reg.faturaNumero) {
      html += '<a href="/api/faturas/' + encodeURIComponent(reg.faturaNumero) + '/recibo.txt" class="btn btn-dark btn-sm">Baixar recibo (.txt)</a>';
    }
    if ((paga || parcial) && reg.faturaNumero) html += '<a href="/reembolso" class="btn btn-ghost btn-sm">Reembolsar →</a>';
    html += '</div>';
    var rc = $('#drawer-receipt');
    rc.innerHTML = html;
    rc.classList.remove('torn'); void rc.offsetWidth; rc.classList.add('torn');
    lastFocus = document.activeElement;
    d.classList.add('open');
    var fechar = d.querySelector('[data-close-drawer]');
    if (fechar) fechar.focus();
  };

  window.pagroDrawer = function (opts) {
    var d = ensureDrawer();
    d.setAttribute('aria-label', opts.ariaLabel || opts.title || 'Detalhes');
    var rc = $('#drawer-receipt');
    var head = '<h4>' + esc(opts.title || '') + '</h4>';
    var sub = opts.subtitle ? '<p class="small muted mt8">' + esc(opts.subtitle) + '</p>' : '';
    rc.innerHTML = head + sub + '<div class="r-dash"></div>' + (opts.html || '');
    rc.classList.remove('torn');
    lastFocus = document.activeElement;
    d.classList.add('open');
    var fechar = d.querySelector('[data-close-drawer]');
    if (fechar) fechar.focus();
  };

  /* demonstração interativa na fita da landing */
  (function () {
    var demoLine = $('#demo-line');
    if (!demoLine) return;
    var METHODS = {
      pix: {
        titulo: 'Pix · QR e copia e cola',
        detalhe: 'Mercado Pago · recebimento na hora · exemplo',
        valor: 'R$ 190,00',
        rota: 'POST /webhooks/mercadopago · x-signature HMAC',
      },
      boleto: {
        titulo: 'Boleto · linha digitável',
        detalhe: 'Mercado Pago · compensação bancária · exemplo',
        valor: 'R$ 320,00',
        rota: 'POST /webhooks/mercadopago · x-signature HMAC',
      },
      cartao: {
        titulo: 'Cartão 3× sem juros',
        detalhe: 'Stripe Checkout · 1–12× · exemplo',
        valor: '3× R$ 80,00',
        rota: 'POST /webhooks/stripe · Stripe-Signature HMAC',
      },
    };
    var tituloEl = $('#demo-titulo');
    var detalheEl = $('#demo-detalhe');
    var valorEl = $('#demo-valor');
    var stampEl = $('#demo-stamp');
    var rotaEl = $('#demo-wh-route');
    var triggerEl = $('#demo-wh-trigger');
    var btns = $$('[data-demo-method]');
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function setPendente() {
      demoLine.setAttribute('data-state', 'pendente');
      if (stampEl) {
        stampEl.className = 'bobina-stamp amber';
        stampEl.textContent = 'Pendente';
      }
      if (triggerEl) {
        triggerEl.setAttribute('data-state', 'pendente');
        triggerEl.textContent = 'Confirmar webhook';
      }
    }

    function setPago() {
      demoLine.setAttribute('data-state', 'pago');
      if (stampEl) {
        stampEl.className = 'bobina-stamp';
        stampEl.textContent = 'Pago';
        if (!reduced) {
          void stampEl.offsetWidth;
          stampEl.classList.add('stamp-hit');
        }
      }
      if (triggerEl) {
        triggerEl.setAttribute('data-state', 'pago');
        triggerEl.textContent = 'Reverter pendente';
      }
    }

    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-demo-method');
        var cfg = METHODS[key];
        if (!cfg) return;
        btns.forEach(function (other) {
          var on = other === b;
          other.classList.toggle('active', on);
          other.setAttribute('aria-pressed', String(on));
        });
        if (tituloEl) tituloEl.textContent = cfg.titulo;
        if (detalheEl) detalheEl.textContent = cfg.detalhe;
        if (valorEl) valorEl.textContent = cfg.valor;
        if (rotaEl) rotaEl.textContent = cfg.rota;
        setPendente();
      });
    });

    if (triggerEl) {
      triggerEl.addEventListener('click', function () {
        if (demoLine.getAttribute('data-state') === 'pendente') {
          setPago();
        } else {
          setPendente();
        }
      });
    }
  })();
})();
