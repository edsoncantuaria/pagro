/* FITA — checkout triplo integrado à API /api/checkout */
(function () {
  'use strict';
  var bootEl = document.getElementById('fita-data');
  if (!bootEl) return;
  var DATA = JSON.parse(bootEl.textContent || '{}');
  var PRECO = DATA.precoCentavos || 14990;
  var DESC_PIX_PCT = (DATA.taxas && DATA.taxas.descontoPixPct) || 5;
  var metodo = 'cartao';
  var $ = function (s) { return document.querySelector(s); };
  var sel = document.getElementById('parcelas');

  function parcelaInfo() {
    var v = sel.value;
    if (v === 'metade') {
      var m1 = Math.floor(PRECO / 2), m2 = PRECO - m1;
      return { label: '50% agora (' + window.fitaBRL(m1) + ') + 50% em 30 dias (' + window.fitaBRL(m2) + ')', hoje: m1 };
    }
    var n = parseInt(v, 10) || 1;
    if (n === 1) return { label: 'À vista no cartão · sem juros.', hoje: PRECO };
    var base = Math.floor(PRECO / n), ultima = PRECO - base * (n - 1);
    return {
      label: n + '× de ' + window.fitaBRL(base) + ' — sem juros · última parcela ' + window.fitaBRL(ultima) + ' · total ' + window.fitaBRL(PRECO),
      hoje: base,
    };
  }

  function setPagoUI(pago) {
    var pix = metodo === 'pix';
    document.getElementById('pix-live').hidden = pago && pix;
    document.getElementById('pix-ok').hidden = !(pago && pix);
    document.getElementById('pay-ok').hidden = !(pago && !pix);
    document.getElementById('btn-pagar').hidden = pago;
  }

  function voltarPrevia(desc) {
    setPagoUI(false);
    var r = $('#receipt');
    r.dataset.state = 'previa';
    r.classList.remove('torn');
    $('#rc-titulo').textContent = (DATA.nomeLoja || 'Papelaria Aurora') + ' — Prévia da fita';
    $('#rc-pedido').textContent = 'Pedido #1042 · ainda não impresso';
    var ls = [['Subtotal', window.fitaBRL(PRECO)]];
    if (metodo === 'pix') ls.push(['Desconto Pix (' + DESC_PIX_PCT + '%)', '− ' + window.fitaBRL(desc)]);
    ls.push(['Frete', 'Grátis']);
    $('#rc-lines').innerHTML = ls.map(function (l) {
      return '<div class="r-line"><span>' + l[0] + '</span><span>' + l[1] + '</span></div>';
    }).join('');
    $('#rc-total-lbl').textContent = 'Total';
    $('#receipt-meta').textContent = 'Papel em branco: a fita imprime quando o pagamento for aprovado.';
    var st = $('#receipt-stamp');
    st.className = 'stamp ghost'; st.textContent = 'Aguardando';
    $('#rc-prn').hidden = false;
    $('#rc-actions').hidden = true;
    $('#receipt-hint').textContent = 'Esta é a prévia: o recibo definitivo sai impresso linha a linha, como na fita.';
  }

  function atualizarResumo() {
    var total = PRECO, desc = 0, hint = '';
    if (metodo === 'pix') {
      total = Math.round(PRECO * (100 - DESC_PIX_PCT) / 100);
      desc = PRECO - total;
      hint = 'Pix com ' + DESC_PIX_PCT + '% de desconto · aprova na hora.';
    } else if (metodo === 'boleto') {
      hint = 'Boleto · compensa em 1–3 dias úteis · venda aprovada após compensação.';
    } else {
      hint = parcelaInfo().label;
    }
    $('#resumo-total').textContent = window.fitaBRL(total);
    $('#resumo-parcela').textContent = hint;
    $('#dica-pix').hidden = metodo === 'pix';
    var pagarHoje = metodo === 'cartao' ? parcelaInfo().hoje : total;
    $('#btn-pagar').innerHTML = 'Pagar ' + window.fitaBRL(pagarHoje) + (metodo === 'cartao' && sel.value !== '1' ? ' · 1ª parcela' : '') + ' <span class="arrow">→</span>';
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
    window.fitaCopy($('#pix-copia').value, 'Código Pix copiado.');
  });
  $('#copiar-boleto').addEventListener('click', function () {
    window.fitaCopy($('#linha-digitavel').value, 'Linha digitável copiada.');
  });

  function imprimirRecibo(res) {
    var linhas = [[DATA.produtoNome || 'Kit Escritório Aurora', window.fitaBRL(PRECO)]];
    if (metodo === 'pix' && res.descontoCentavos) {
      linhas.push(['Desconto Pix (' + DESC_PIX_PCT + '%)', '− ' + window.fitaBRL(res.descontoCentavos)]);
    } else if (metodo === 'cartao') {
      if (sel.value === 'metade') linhas.push(['Os outros 50% (em 30 dias)', window.fitaBRL(PRECO - res.valorHojeCentavos)]);
      else if (sel.value !== '1') linhas.push([sel.value + '× sem juros', 'total ' + window.fitaBRL(PRECO)]);
    }
    linhas.push(['Taxa ' + (metodo === 'cartao' ? 'Stripe' : 'Mercado Pago'), '− ' + window.fitaBRL(res.taxaCentavos || 0)]);

    var r = $('#receipt');
    r.dataset.state = 'impresso';
    r.classList.remove('torn'); void r.offsetWidth; r.classList.add('torn');
    $('#rc-titulo').textContent = (DATA.nomeLoja || 'Papelaria Aurora') + ' — Recibo';
    $('#rc-pedido').textContent = res.faturaNumero + ' · impresso na fita';
    $('#rc-lines').innerHTML = linhas.map(function (l, i) {
      return '<div class="r-line print-line" style="animation-delay:' + (i * 80) + 'ms"><span>' + l[0] + '</span><span>' + l[1] + '</span></div>';
    }).join('');
    $('#rc-total-lbl').textContent = metodo === 'boleto' ? 'Total do boleto' : 'Total pago';
    $('#resumo-total').textContent = window.fitaBRL(metodo === 'boleto' ? res.valorCobradoCentavos : res.valorHojeCentavos);
    var meta = metodo === 'pix'
      ? 'Pix aprovado via webhook<br>09/dez/2026 · id ' + res.vendaId
      : metodo === 'boleto'
        ? 'Boleto gerado · vencimento ' + (res.vencimentoBr || DATA.vencimentoBr) + '<br>id ' + res.vendaId
        : 'Cartão aprovado<br>09/dez/2026 · id ' + res.vendaId;
    $('#receipt-meta').innerHTML = meta + '<br>' + res.provedor + ' · ' + (res.modoLabel || 'modo teste');
    var stamp = $('#receipt-stamp');
    stamp.className = 'stamp'; void stamp.offsetWidth;
    stamp.className = 'stamp animate' + (metodo === 'boleto' ? ' amber' : '');
    stamp.textContent = metodo === 'boleto' ? 'Gerado' : 'Aprovado';
    $('#rc-prn').hidden = true;
    $('#dica-pix').hidden = true;
    $('#rc-actions').hidden = false;
    $('#btn-baixar-recibo').setAttribute('href', '/api/faturas/' + encodeURIComponent(res.faturaNumero) + '/recibo.txt');
    setPagoUI(metodo !== 'boleto');
    $('#receipt-hint').textContent = 'Recibo impresso na fita. A venda já aparece no painel e na fatura ' + res.faturaNumero + '.';
    window.fitaToast(metodo === 'boleto' ? 'Boleto gerado. A venda entra como pendente até compensar.' : 'Pagamento aprovado em modo teste.', true);
  }

  $('#btn-pagar').addEventListener('click', function () {
    if (!window.fitaGuard('esta compra')) return;
    var err = $('#pay-error');
    err.classList.remove('show');
    ['f-numero', 'f-exp', 'f-cvc', 'f-nome'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('invalid');
    });

    if (metodo === 'cartao') {
      var num = $('#card-num').value.replace(/\D/g, '');
      if (num.length !== 16) {
        $('#f-numero').classList.add('invalid');
        $('#card-num').focus();
        return;
      }
    }

    var btn = $('#btn-pagar');
    btn.disabled = true; btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true');

    fetch('/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        metodo: metodo,
        itemNome: DATA.produtoNome,
        valorCentavos: PRECO,
        clienteNome: $('#card-nome') ? $('#card-nome').value : 'Mariana Lopes',
        numeroCartao: $('#card-num') ? $('#card-num').value : '',
        validade: $('#card-exp') ? $('#card-exp').value : '',
        cvc: $('#card-cvc') ? $('#card-cvc').value : '',
        parcelasOpcao: sel.value,
        clientMode: window.fitaGetMode(),
      }),
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        btn.disabled = false; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy');
        if (res.guardBlocked) { window.openModal('modal-guard'); return; }
        if (!res.ok) {
          if (res.recusado) {
            $('#pay-error-msg').textContent = res.erro || 'Pagamento recusado.';
            err.classList.add('show');
            return;
          }
          if (res.campo === 'card-num') {
            $('#err-numero').textContent = res.erro;
            $('#f-numero').classList.add('invalid');
            $('#card-num').focus();
            return;
          }
          window.fitaToast(res.erro || 'Não foi possível concluir o pagamento.');
          return;
        }
        imprimirRecibo(res);
      })
      .catch(function () {
        btn.disabled = false; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy');
        window.fitaToast('Erro de comunicação com o servidor.');
      });
  });
})();
