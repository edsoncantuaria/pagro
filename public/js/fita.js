/* FITA — interações compartilhadas: reveal, popovers, toasts, modal, guard e gaveta de recibo */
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
    $$('.info.open').forEach(function (el) { if (!btn || !el.contains(btn)) el.classList.remove('open'); });
    if (btn) { btn.parentElement.classList.toggle('open'); e.stopPropagation(); }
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
      $$('.info.open').forEach(function (el) { el.classList.remove('open'); });
      window.closeModal();
    }
  });

  var toastTimer = null;
  window.fitaToast = function (msg, ok) {
    var t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.toggle('ok', !!ok);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3600);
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

  var MODE_KEY = 'fita-modo';
  window.fitaGetMode = function () { try { return localStorage.getItem(MODE_KEY) || 'teste'; } catch (e) { return 'teste'; } };
  function setMode(m) { try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* ignore */ } }
  function applyMode() {
    var mode = window.fitaGetMode();
    $$('.mode-switch button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    });
    $$('.guard-banner').forEach(function (g) { g.classList.toggle('show', mode === 'producao'); });
    $$('[data-mode-label]').forEach(function (el) {
      el.textContent = mode === 'teste' ? 'Modo teste' : 'Modo produção';
    });
    document.body.dataset.modo = mode;
  }
  $$('.mode-switch button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.mode === 'producao') { window.openModal('modal-prod'); return; }
      setMode('teste'); applyMode();
      window.fitaToast('Modo teste ativo — nenhuma cobrança real é processada.', true);
    });
  });
  var confirmProd = $('#confirm-prod');
  if (confirmProd) {
    confirmProd.addEventListener('click', function () {
      setMode('producao'); applyMode(); window.closeModal();
      window.fitaToast('Modo produção ligado. O guard continua bloqueando cobranças reais.');
    });
  }
  applyMode();

  window.fitaGuard = function (acao) {
    if (window.fitaGetMode() === 'producao') {
      window.openModal('modal-guard');
      var lbl = $('#guard-acao');
      if (lbl) { var a = acao || 'esta cobrança'; lbl.textContent = a.charAt(0).toUpperCase() + a.slice(1); }
      return false;
    }
    return true;
  };

  $$("[data-mask='card']").forEach(function (input) {
    input.addEventListener('input', function () {
      var v = input.value.replace(/\D/g, '').slice(0, 16);
      input.value = v.replace(/(\d{4})(?=\d)/g, '$1 ');
    });
  });
  $$("[data-mask='exp']").forEach(function (input) {
    input.addEventListener('input', function () {
      var v = input.value.replace(/\D/g, '').slice(0, 4);
      input.value = v.length > 2 ? v.slice(0, 2) + '/' + v.slice(2) : v;
    });
  });

  window.fitaBRL = function (centavos) {
    var neg = centavos < 0;
    var txt = (Math.abs(centavos) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return neg ? '− ' + txt : txt;
  };

  window.fitaCopy = function (texto, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).catch(function () {});
    }
    window.fitaToast(msg || 'Copiado.', true);
  };

  var btnSair = $('#btn-sair');
  if (btnSair) {
    btnSair.addEventListener('click', function () {
      fetch('/api/auth/logout', { method: 'POST' }).then(function () {
        window.location.href = '/login';
      });
    });
  }

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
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

  window.fitaRecibo = function (reg) {
    var d = ensureDrawer();
    var st = String(reg.status).toLowerCase();
    var paga = st === 'paga' || st === 'aprovado';
    var pend = st === 'pendente';
    var estor = st === 'reembolsada' || st === 'reembolsado';
    var venc = st === 'vencida';
    var prov = /^(pix|boleto)/i.test(reg.metodo) ? 'Mercado Pago' : 'Stripe';
    var taxa = /^pix/i.test(reg.metodo)
      ? Math.floor(reg.valorCentavos * 0.0399 + 1e-9)
      : (/^boleto/i.test(reg.metodo) ? Math.floor(reg.valorCentavos * 0.03 + 1e-9) : Math.floor(reg.valorCentavos * 0.0299 + 39 + 1e-9));
    var linhas = [['Cliente', reg.cliente], ['Item', reg.item], ['Método', reg.metodo.replace(/ · \d+×/, '') + ' · ' + prov], ['Data', reg.quando]];
    var rot = 'Você recebe', val = reg.valorCentavos - taxa;
    var extra = [['Valor cobrado', window.fitaBRL(reg.valorCentavos)], ['Taxa ' + prov, '− ' + window.fitaBRL(taxa)]];
    if (pend) rot = 'A receber ao compensar';
    if (venc) { rot = 'Em aberto'; val = reg.valorCentavos; extra = [['Valor da fatura', window.fitaBRL(reg.valorCentavos)]]; }
    if (estor) { rot = 'Saldo da venda'; val = 0; extra = [['Valor cobrado', window.fitaBRL(reg.valorCentavos)], ['Estornado', '− ' + window.fitaBRL(reg.valorCentavos)]]; }
    var carimbo = paga ? 'Paga' : pend ? 'Pendente' : venc ? 'Vencida' : 'Reembolsada';
    var cls = paga ? '' : pend ? ' amber' : ' red';
    var n = 0;
    function ln(k, v) { return '<div class="r-line print-line" style="animation-delay:' + (n++ * 60) + 'ms"><span>' + esc(k) + '</span><span>' + esc(v) + '</span></div>'; }
    var html = '<h4>' + esc(reg.nomeLoja || 'Papelaria Aurora') + ' — ' + esc(reg.tipoRef || 'Recibo') + '</h4><div class="r-dash"></div>';
    linhas.forEach(function (l) { html += ln(l[0], l[1]); });
    html += '<div class="r-dash"></div>';
    extra.forEach(function (l) { html += ln(l[0], l[1]); });
    html += '<div class="r-total print-line" style="animation-delay:' + (n * 60) + 'ms"><span>' + rot + '</span><span>' + window.fitaBRL(val) + '</span></div>';
    html += '<div class="r-dash"></div><p class="r-center">' + esc(reg.ref) + ' · modo teste</p>';
    html += '<p class="center mt16"><span class="stamp animate' + cls + '">' + carimbo + '</span></p>';
    html += '<div class="r-actions">';
    if (reg.faturaNumero) {
      html += '<a href="/api/faturas/' + encodeURIComponent(reg.faturaNumero) + '/recibo.txt" class="btn btn-dark btn-sm">Baixar recibo (.txt)</a>';
    } else {
      html += '<button type="button" class="btn btn-dark btn-sm" id="drawer-txt">Baixar recibo (.txt)</button>';
    }
    if (paga) html += '<a href="/reembolso" class="btn btn-ghost btn-sm">Reembolsar →</a>';
    html += '</div>';
    var rc = $('#drawer-receipt');
    rc.innerHTML = html;
    rc.classList.remove('torn'); void rc.offsetWidth; rc.classList.add('torn');
    lastFocus = document.activeElement;
    d.classList.add('open');
    var fechar = d.querySelector('[data-close-drawer]');
    if (fechar) fechar.focus();
    var btnTxt = $('#drawer-txt');
    if (btnTxt) {
      btnTxt.addEventListener('click', function () {
        var txt = (reg.nomeLoja || 'PAPELARIA AURORA').toUpperCase() + ' — RECIBO (MODO TESTE)\n' + reg.ref + ' · ' + reg.quando + '\nCliente: ' + reg.cliente + '\nItem: ' + reg.item + '\nTotal: ' + window.fitaBRL(reg.valorCentavos) + '\n';
        var blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'recibo-' + reg.ref + '.txt';
        document.body.appendChild(a); a.click(); a.remove();
        window.fitaToast('Recibo ' + reg.ref + ' baixado.', true);
      });
    }
  };
})();
