/* PAGRO — checkout: cobrança real via /api/checkout, Pix com confirmação do provedor */
(function () {
  'use strict';
  var bootEl = document.getElementById('pagro-data');
  if (!bootEl) return;
  var DATA = JSON.parse(bootEl.textContent || '{}');
  var PRECO = DATA.precoCentavos || 0;
  var POR_PARCELA = !!DATA.parcelaId;
  var DESC_PIX_PCT = POR_PARCELA ? 0 : ((DATA.taxas && DATA.taxas.descontoPixPct) || 0);
  var metodo = 'cartao';
  var consulta = null;
  var $ = function (s) { return document.querySelector(s); };
  var esc = window.pagroEsc;
  var sel = document.getElementById('parcelas');
  var CAMPOS = ['nome', 'email', 'cpf', 'cep', 'rua', 'numero', 'bairro', 'cidade', 'uf'];

  if (DATA.cliente) $('#cli-nome').value = DATA.cliente;

  function valorCampo(id) { var el = $('#cli-' + id); return el ? el.value.trim() : ''; }

  function parcelaInfo() {
    var v = sel.value;
    if (v === 'metade') {
      var m1 = Math.floor(PRECO / 2), m2 = PRECO - m1;
      return { label: '50% agora (' + window.pagroBRL(m1) + ') + 50% em 30 dias (' + window.pagroBRL(m2) + ')', hoje: m1 };
    }
    var n = parseInt(v, 10) || 1;
    if (n === 1) return { label: 'À vista no cartão · sem juros.', hoje: PRECO };
    var base = Math.floor(PRECO / n), ultima = PRECO - base * (n - 1);
    return {
      label: n + '× de ' + window.pagroBRL(base) + ' — sem juros · última parcela ' + window.pagroBRL(ultima) + ' · total ' + window.pagroBRL(PRECO),
      hoje: base,
    };
  }

  function setPagoUI(pago) {
    var pix = metodo === 'pix';
    document.getElementById('pix-ok').hidden = !(pago && pix);
    document.getElementById('pay-ok').hidden = !(pago && !pix);
    document.getElementById('btn-pagar').hidden = pago;
    if (pago && pix) document.getElementById('pix-live').hidden = true;
  }

  function voltarPrevia(desc) {
    setPagoUI(false);
    var r = $('#receipt');
    r.dataset.state = 'previa';
    r.classList.remove('torn');
    $('#rc-titulo').textContent = DATA.nomeLoja + ' — Prévia do recibo';
    var ls = [['Subtotal', window.pagroBRL(PRECO)]];
    if (metodo === 'pix' && desc) ls.push(['Desconto Pix (' + DESC_PIX_PCT + '%)', '− ' + window.pagroBRL(desc)]);
    $('#rc-lines').innerHTML = ls.map(function (l) {
      return '<div class="r-line"><span>' + esc(l[0]) + '</span><span>' + esc(l[1]) + '</span></div>';
    }).join('');
    $('#rc-total-lbl').textContent = 'Total';
    $('#receipt-meta').textContent = 'Papel em branco: o recibo imprime quando o pagamento for aprovado.';
    var st = $('#receipt-stamp');
    st.className = 'stamp ghost'; st.textContent = 'Aguardando';
    $('#rc-prn').hidden = false;
    $('#rc-actions').hidden = true;
    $('#receipt-hint').textContent = 'Esta é a prévia: o recibo definitivo sai impresso linha a linha, como numa bobina.';
  }

  function atualizarResumo() {
    var total = PRECO, desc = 0, hint = '';
    if (metodo === 'pix') {
      total = Math.round(PRECO * (100 - DESC_PIX_PCT) / 100);
      desc = PRECO - total;
      hint = DESC_PIX_PCT ? 'Pix com ' + DESC_PIX_PCT + '% de desconto · aprova na hora.' : 'Pix · aprova na hora.';
    } else if (metodo === 'boleto') {
      hint = 'Boleto · compensa em 1–3 dias úteis · venda paga após compensação.';
    } else {
      hint = POR_PARCELA ? 'Pagamento no cartão.' : parcelaInfo().label;
    }
    $('#resumo-total').textContent = window.pagroBRL(total);
    $('#resumo-parcela').textContent = hint;
    if (!POR_PARCELA) $('#dica-pix').hidden = metodo === 'pix';
    var pagarHoje = metodo === 'cartao' && !POR_PARCELA ? parcelaInfo().hoje : total;
    var primeira = metodo === 'cartao' && !POR_PARCELA && sel.value !== '1';
    $('#btn-pagar').innerHTML = 'Pagar ' + window.pagroBRL(pagarHoje) + (primeira ? ' · 1ª parcela' : '') + ' <span class="arrow">→</span>';
    voltarPrevia(desc);
  }

  var tabs = document.querySelectorAll('.pay-tab');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      metodo = t.dataset.tab;
      tabs.forEach(function (x) { x.setAttribute('aria-selected', String(x === t)); });
      document.querySelectorAll('.pay-panel').forEach(function (p) { p.classList.remove('active'); });
      document.getElementById('panel-' + metodo).classList.add('active');
      $('#pay-error').classList.remove('show');
      atualizarResumo();
    });
  });
  sel.addEventListener('change', atualizarResumo);
  atualizarResumo();

  $('#copiar-pix').addEventListener('click', function () {
    window.pagroCopy($('#pix-copia').value, 'Código Pix copiado.');
  });
  $('#copiar-boleto').addEventListener('click', function () {
    window.pagroCopy($('#linha-digitavel').value, 'Código do boleto copiado.');
  });

  function imprimirRecibo(res, pago) {
    var linhas = [[DATA.produtoNome, window.pagroBRL(PRECO)]];
    if (metodo === 'pix' && res.descontoCentavos) {
      linhas.push(['Desconto Pix (' + DESC_PIX_PCT + '%)', '− ' + window.pagroBRL(res.descontoCentavos)]);
    } else if (metodo === 'cartao' && !POR_PARCELA) {
      if (sel.value === 'metade') linhas.push(['Os outros 50% (em 30 dias)', window.pagroBRL(PRECO - res.valorHojeCentavos)]);
      else if (sel.value !== '1') linhas.push([sel.value + '× sem juros', 'total ' + window.pagroBRL(PRECO)]);
    }

    var r = $('#receipt');
    r.dataset.state = 'impresso';
    r.classList.remove('torn'); void r.offsetWidth; r.classList.add('torn');
    $('#rc-titulo').textContent = DATA.nomeLoja + ' — Recibo';
    $('#rc-pedido').textContent = res.faturaNumero + ' · recibo impresso';
    $('#rc-lines').innerHTML = linhas.map(function (l, i) {
      return '<div class="r-line print-line" style="animation-delay:' + (i * 80) + 'ms"><span>' + esc(l[0]) + '</span><span>' + esc(l[1]) + '</span></div>';
    }).join('');
    $('#rc-total-lbl').textContent = pago ? 'Total pago' : 'Total do boleto';
    $('#resumo-total').textContent = window.pagroBRL(res.valorHojeCentavos);
    $('#receipt-meta').innerHTML = (pago ? 'Pagamento confirmado' : 'Boleto gerado · vencimento ' + esc(res.vencimentoBr || '')) + '<br>id ' + esc(res.vendaId) + '<br>' + esc(res.provedor);
    var stamp = $('#receipt-stamp');
    stamp.className = 'stamp'; void stamp.offsetWidth;
    stamp.className = 'stamp animate' + (pago ? '' : ' amber');
    stamp.textContent = pago ? 'Aprovado' : 'Gerado';
    $('#rc-prn').hidden = true;
    $('#dica-pix').hidden = true;
    $('#rc-actions').hidden = false;
    $('#btn-baixar-recibo').setAttribute('href', '/api/faturas/' + encodeURIComponent(res.faturaNumero) + '/recibo.txt');
    $('#receipt-hint').textContent = 'Recibo impresso. A venda aparece no painel e na fatura ' + res.faturaNumero + '.';
  }

  function aguardarPix(res) {
    var tentativas = 0;
    clearInterval(consulta);
    consulta = setInterval(function () {
      tentativas += 1;
      if (tentativas > 450) { clearInterval(consulta); return; }
      fetch('/api/parcelas/' + encodeURIComponent(res.parcelaId) + '/status')
        .then(function (r) { return r.json(); })
        .then(function (s) {
          if (s.status === 'paga') {
            clearInterval(consulta);
            setPagoUI(true);
            imprimirRecibo(res, true);
            window.pagroToast('Pix confirmado pelo Mercado Pago.', true);
          } else if (s.status === 'vencida' || s.status === 'cancelada') {
            clearInterval(consulta);
            $('#pay-error-msg').textContent = 'O Pix expirou ou foi cancelado. Gere outro para pagar.';
            $('#pay-error').classList.add('show');
            $('#pix-live').hidden = true;
            $('#btn-pagar').hidden = false;
          }
        })
        .catch(function () { /* nova consulta no próximo ciclo */ });
    }, 4000);
  }

  function mostrarErroCampo(res) {
    var fld = res.campo ? document.getElementById('f-' + res.campo) : null;
    if (fld) {
      fld.classList.add('invalid');
      fld.querySelector('.err-msg').textContent = res.erro;
      var inp = fld.querySelector('input'); if (inp) inp.focus();
      return true;
    }
    return false;
  }

  $('#btn-pagar').addEventListener('click', function () {
    var err = $('#pay-error');
    err.classList.remove('show');
    CAMPOS.forEach(function (id) {
      var el = document.getElementById('f-' + id);
      if (el) el.classList.remove('invalid');
    });

    var btn = $('#btn-pagar');
    btn.disabled = true; btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true');

    var corpo = { metodo: metodo, parcelasOpcao: sel.value, clienteNome: valorCampo('nome'), email: valorCampo('email') };
    if (DATA.parcelaId) corpo.parcelaId = DATA.parcelaId; else corpo.produtoId = DATA.produtoId;
    if (metodo === 'boleto') {
      ['cpf', 'cep', 'rua', 'numero', 'bairro', 'cidade', 'uf'].forEach(function (id) { corpo[id] = valorCampo(id); });
    }

    fetch('/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        btn.disabled = false; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy');
        if (!res.ok) {
          if (mostrarErroCampo(res)) return;
          $('#pay-error-msg').textContent = res.erro || 'Não foi possível concluir o pagamento.';
          err.classList.add('show');
          return;
        }
        if (res.redirectUrl) {
          window.pagroToast('Abrindo o pagamento seguro…', true);
          window.location.href = res.redirectUrl;
          return;
        }
        if (metodo === 'pix') {
          $('#qr-box').innerHTML = res.pixQrSvg;
          $('#pix-copia').value = res.pixEmv;
          $('#pix-live').hidden = false;
          btn.hidden = true;
          aguardarPix(res);
          return;
        }
        $('#boleto-form').hidden = true;
        $('#boleto-live').hidden = false;
        $('#linha-digitavel').value = res.linhaDigitavel || '';
        $('#boleto-venc').textContent = res.vencimentoBr || '';
        if (/^https?:\/\//i.test(res.boletoUrl || '')) $('#boleto-link').setAttribute('href', res.boletoUrl); else $('#boleto-link').hidden = true;
        btn.hidden = true;
        imprimirRecibo(res, false);
        window.pagroToast('Boleto gerado. A venda fica pendente até compensar.', true);
      })
      .catch(function () {
        btn.disabled = false; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy');
        window.pagroToast('Erro de comunicação com o servidor.');
      });
  });
})();
