/* FITA — interações de dashboard, faturas, planos, reembolso, conciliação, webhooks e configurações */
(function () {
  'use strict';
  var boot = document.getElementById('fita-data');
  if (!boot) return;
  var D = JSON.parse(boot.textContent || '{}');
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function postJson(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
    }).then(function (r) { return r.json(); });
  }

  if (D.page === 'dashboard') {
    $$('#vendas-body tr[data-venda-id]').forEach(function (tr) {
      function abrir() {
        var v = (D.vendas || []).find(function (x) { return x.id === tr.dataset.vendaId; });
        if (!v) return;
        window.fitaRecibo({
          ref: v.id, tipoRef: 'Venda', nomeLoja: D.nomeLoja, cliente: v.clienteNome,
          item: v.itemNome, metodo: v.metodoLabel, valorCentavos: v.valorCentavos,
          status: v.status, quando: v.horaLabel.replace(' · ', ' às '),
        });
      }
      tr.addEventListener('click', abrir);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
    });
  }

  if (D.page === 'faturas') {
    var rows = $$('#faturas-body tr[data-fatura]');
    rows.forEach(function (tr) {
      function abrir() {
        var f = (D.faturas || []).find(function (x) { return x.numero === tr.dataset.fatura; });
        if (!f) return;
        window.fitaRecibo({
          ref: f.numero, faturaNumero: f.numero, tipoRef: 'Fatura', nomeLoja: D.nomeLoja,
          cliente: f.clienteNome, item: f.itemNome, metodo: f.metodoLabel,
          valorCentavos: f.valorCentavos, status: f.status, quando: f.dataLabel + '/2026',
        });
      }
      tr.addEventListener('click', abrir);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
    });
    $$('[data-filtro]').forEach(function (b) {
      b.addEventListener('click', function () {
        var flt = b.dataset.filtro;
        $$('[data-filtro]').forEach(function (x) { x.classList.toggle('on', x === b); });
        var vis = 0, soma = 0;
        rows.forEach(function (tr) {
          var show = flt === 'todas' || tr.dataset.status === flt;
          tr.hidden = !show;
          if (show) {
            vis += 1;
            var f = (D.faturas || []).find(function (x) { return x.numero === tr.dataset.fatura; });
            if (f) soma += f.valorCentavos;
          }
        });
        $('#faturas-total').textContent = vis + ' fatura(s) · total ' + window.fitaBRL(soma) + '.';
      });
    });
  }

  if (D.page === 'planos') {
    var btnClube = $('[data-plano="clube"]');
    if (btnClube) {
      btnClube.addEventListener('click', function () {
        if (!window.fitaGuard('esta assinatura')) return;
        postJson('/api/planos/assinar', { clientMode: window.fitaGetMode() }).then(function (r) {
          if (r.guardBlocked) { window.openModal('modal-guard'); return; }
          window.fitaToast(r.mensagem || 'Assinatura criada.', r.ok);
        });
      });
    }
    var btnTrocar = $('#btn-trocar');
    if (btnTrocar) btnTrocar.addEventListener('click', function () { if (window.fitaGuard('a troca de plano')) window.openModal('modal-trocar'); });
    var cfTrocar = $('#confirm-trocar');
    if (cfTrocar) {
      cfTrocar.addEventListener('click', function () {
        window.closeModal();
        postJson('/api/planos/trocar', { clientMode: window.fitaGetMode() }).then(function (r) {
          if (r.ok) { $('#plano-atual-nome').textContent = 'Empresarial — demonstração'; }
          window.fitaToast(r.mensagem || 'Plano atualizado.', r.ok);
        });
      });
    }
    var btnCanc = $('#btn-cancelar');
    if (btnCanc) btnCanc.addEventListener('click', function () { window.openModal('modal-cancelar'); });
    var cfCanc = $('#confirm-cancelar');
    if (cfCanc) {
      cfCanc.addEventListener('click', function () {
        window.closeModal();
        postJson('/api/planos/cancelar', {}).then(function (r) { window.fitaToast(r.mensagem || 'Cancelado.', r.ok); });
      });
    }
    $$('[data-sub-id]').forEach(function (b) {
      b.addEventListener('click', function () {
        postJson('/api/assinaturas/' + encodeURIComponent(b.dataset.subId) + '/acao', { acao: b.dataset.acao })
          .then(function (r) { window.fitaToast(r.mensagem || 'Atualizado.', r.ok); });
      });
    });
  }

  if (D.page === 'reembolso') {
    var faturas = D.faturasPagas || [], hist = D.historico || [], tipo = 'total', pendente = null;
    var selFat = $('#sel-fatura'), inpVal = $('#inp-valor'), selMot = $('#sel-motivo'), txtOutro = $('#txt-outro');
    function fatAtual() { return faturas.find(function (f) { return f.numero === selFat.value; }) || faturas[0]; }
    function syncVal() {
      var f = fatAtual(); if (!f) return;
      var disp = f.valorCentavos - (f.valorReembolsadoCentavos || 0);
      $('#f-valor').classList.remove('invalid');
      $('#fatura-detalhe').textContent = f.itemNome + ' · paga em ' + f.dataLabel + ' via ' + f.metodoLabel + ' · limite ' + window.fitaBRL(disp);
      if (tipo === 'total') { inpVal.value = (disp / 100).toFixed(2); inpVal.readOnly = true; $('#valor-hint').textContent = 'Reembolso total (' + window.fitaBRL(disp) + ').'; }
      else { inpVal.readOnly = false; inpVal.max = (disp / 100).toFixed(2); if (!inpVal.value || Number(inpVal.value) * 100 >= disp) inpVal.value = (Math.round(disp / 2) / 100).toFixed(2); $('#valor-hint').textContent = 'Máximo permitido: ' + window.fitaBRL(disp) + '.'; }
    }
    $$('[data-tipo]').forEach(function (b) {
      b.addEventListener('click', function () {
        tipo = b.dataset.tipo;
        $$('[data-tipo]').forEach(function (x) { x.classList.toggle('on', x === b); });
        syncVal();
      });
    });
    selFat.addEventListener('change', syncVal);
    selMot.addEventListener('change', function () {
      $('#f-motivo').classList.remove('invalid');
      $('#f-outro').hidden = selMot.value !== 'Outro';
    });
    $('#form-reembolso').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = fatAtual(); if (!f) return;
      var disp = f.valorCentavos - (f.valorReembolsadoCentavos || 0);
      var centavos = Math.round(parseFloat(String(inpVal.value).replace(',', '.')) * 100);
      var ok = true;
      if (!Number.isFinite(centavos) || centavos <= 0 || centavos > disp) { $('#f-valor').classList.add('invalid'); ok = false; } else $('#f-valor').classList.remove('invalid');
      if (!selMot.value) { $('#f-motivo').classList.add('invalid'); ok = false; } else $('#f-motivo').classList.remove('invalid');
      if (selMot.value === 'Outro' && !txtOutro.value.trim()) { $('#f-outro').classList.add('invalid'); ok = false; } else $('#f-outro').classList.remove('invalid');
      if (!ok) return;
      pendente = { fatura: f, valorCentavos: centavos, tipo: tipo, motivo: selMot.value, motivoOutro: txtOutro.value.trim() };
      var motTxt = selMot.value === 'Outro' ? 'Outro: ' + txtOutro.value.trim() : selMot.value;
      $('#mcr-resumo').innerHTML = 'Você vai estornar <strong style="color:var(--text)">' + window.fitaBRL(centavos) + '</strong> da fatura <span class="mono">' + f.numero + '</span> (' + f.clienteNome + '). Motivo: <strong style="color:var(--text)">' + motTxt + '</strong>.';
      window.openModal('modal-confirmar');
    });
    $('#btn-confirmar-reemb').addEventListener('click', function () {
      window.closeModal();
      if (!window.fitaGuard('este reembolso') || !pendente) return;
      var req = pendente; pendente = null;
      postJson('/api/reembolsos', {
        faturaNumero: req.fatura.numero, tipo: req.tipo, valorCentavos: req.valorCentavos,
        motivo: req.motivo, motivoOutro: req.motivoOutro, clientMode: window.fitaGetMode(),
      }).then(function (r) {
        if (r.guardBlocked) { window.openModal('modal-guard'); return; }
        if (!r.ok) { window.fitaToast(r.erro || 'Erro ao emitir reembolso.'); return; }
        $('#r-titulo').textContent = (D.nomeLoja || 'Papelaria Aurora') + ' — Estorno';
        $('#r-total-lbl').textContent = 'Valor estornado';
        $('#r-total-val').textContent = '− ' + window.fitaBRL(r.valorCentavos);
        var st = $('#r-stamp'); st.textContent = 'Reembolsado'; st.className = 'stamp red animate';
        var tr = document.createElement('tr');
        tr.innerHTML = '<td data-label="Cliente"><strong>' + r.clienteNome + '</strong></td><td class="mono small" data-label="Fatura">' + r.faturaNumero + '</td><td data-label="Método">' + r.metodoLabel + '</td><td data-label="Motivo">' + r.motivoFinal + '</td><td class="muted" data-label="Data">09/dez</td><td class="num" data-label="Valor estornado"><strong style="color:var(--red)">− ' + window.fitaBRL(r.valorCentavos) + '</strong></td>';
        $('#hist-body').prepend(tr);
        hist.unshift({ valorCentavos: r.valorCentavos });
        var tot = hist.reduce(function (a, x) { return a + x.valorCentavos; }, 0);
        $('#hist-total').textContent = window.fitaBRL(tot);
        $('#hist-resumo').textContent = hist.length + ' reembolsos · ' + window.fitaBRL(tot);
        window.fitaToast('Reembolso de ' + window.fitaBRL(r.valorCentavos) + ' emitido em modo teste.', true);
      });
    });
    syncVal();
  }

  if (D.page === 'conciliacao') {
    var alvoId = null;
    $$('[data-filtro]').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.dataset.filtro;
        $$('[data-filtro]').forEach(function (x) { x.classList.toggle('on', x === b); });
        $$('#conc-body tr').forEach(function (tr) {
          var st = tr.dataset.status;
          tr.hidden = !(f === 'todas' || (f === 'bate' ? (st === 'bate' || st === 'resolvido') : st === 'diverge'));
        });
      });
    });
    $$('[data-resolver-id]').forEach(function (b) {
      b.addEventListener('click', function () {
        alvoId = b.dataset.resolverId;
        var item = (D.linhas || []).find(function (x) { return x.id === alvoId; });
        if (item) $('#mr-texto').innerHTML = 'A linha <strong style="color:var(--text)">' + item.fonte + '</strong> tem diferença de <strong style="color:var(--amber)">' + window.fitaBRL(item.divergenciaCentavos) + '</strong>. Confirmar resolução?';
        window.openModal('modal-resolver');
      });
    });
    $('#btn-confirmar-resolver').addEventListener('click', function () {
      if (!alvoId) return;
      var id = alvoId; alvoId = null; window.closeModal();
      postJson('/api/conciliacao/' + encodeURIComponent(id) + '/resolver', { motivo: $('#mr-motivo').value })
        .then(function (r) {
          if (!r.ok) { window.fitaToast(r.erro || 'Erro ao resolver.'); return; }
          window.fitaToast(r.mensagem, true);
          window.location.reload();
        });
    });
  }

  if (D.page === 'webhooks') {
    var evs = D.eventos || [], fO = 'todas', fS = 'todos';
    function filtrar() {
      var vis = 0;
      $$('#wh-body tr').forEach(function (tr) {
        var ok = (fO === 'todas' || tr.dataset.origem === fO) && (fS === 'todos' || tr.dataset.status === fS);
        tr.hidden = !ok; if (ok) vis += 1;
      });
      $('#wh-count').textContent = vis + (vis === 1 ? ' evento' : ' eventos');
    }
    $$('[data-filtro-origem]').forEach(function (b) { b.addEventListener('click', function () { fO = b.dataset.filtroOrigem; $$('[data-filtro-origem]').forEach(function (x) { x.classList.toggle('on', x === b); }); filtrar(); }); });
    $$('[data-filtro-status]').forEach(function (b) { b.addEventListener('click', function () { fS = b.dataset.filtroStatus; $$('[data-filtro-status]').forEach(function (x) { x.classList.toggle('on', x === b); }); filtrar(); }); });
    $$('#wh-body tr.wh-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        $$('#wh-body tr.wh-row').forEach(function (x) { x.classList.toggle('sel', x === tr); });
        var ev = evs.find(function (x) { return x.eventoExternoId === tr.dataset.evId; });
        if (!ev) return;
        $('#det-titulo').textContent = ev.tipo;
        $('#det-meta').textContent = ev.eventoExternoId + ' · ' + ev.origem + ' · HTTP ' + ev.statusHttp + ' · ' + ev.horaLabel;
        try { $('#det-json').textContent = JSON.stringify(JSON.parse(ev.payloadJson), null, 2); } catch (e) { $('#det-json').textContent = ev.payloadJson; }
      });
    });
    $$('[data-reenviar]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        postJson('/api/webhooks/' + encodeURIComponent(b.dataset.reenviar) + '/reenviar', {}).then(function (r) {
          window.fitaToast(r.mensagem || 'Reenviado.', r.ok);
          if (r.ok) window.location.reload();
        });
      });
    });
    if ($('#btn-copiar-url')) $('#btn-copiar-url').addEventListener('click', function () { window.fitaCopy($('#wh-url').value, 'URL copiada.'); });
    if ($('#btn-copiar-sec')) $('#btn-copiar-sec').addEventListener('click', function () { window.fitaCopy('whsec_exemplo_fita_demo', 'Segredo de exemplo copiado.'); });
  }

  if (D.page === 'configuracoes') {
    var chaves = D.chaves || [], rev = {};
    $$('[data-rev]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.rev; rev[id] = !rev[id];
        var k = chaves.find(function (x) { return x.id === id; });
        var row = b.closest('.key-row');
        if (k && row) { row.querySelector('[data-key-val]').textContent = rev[id] ? k.full : k.masked; b.textContent = rev[id] ? 'Ocultar' : 'Revelar'; }
      });
    });
    $$('[data-cp]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = chaves.find(function (x) { return x.id === b.dataset.cp; });
        if (k) window.fitaCopy(k.full, 'Chave de exemplo copiada.');
      });
    });
    $$('[data-rot]').forEach(function (b) {
      b.addEventListener('click', function () {
        postJson('/api/configuracoes/chaves/rotacionar', { id: b.dataset.rot }).then(function (r) {
          if (r.ok && r.chaves) {
            chaves = r.chaves;
            var k = chaves.find(function (x) { return x.id === b.dataset.rot; });
            var row = b.closest('.key-row');
            if (k && row) { rev[k.id] = true; row.querySelector('[data-key-val]').textContent = k.full; row.querySelector('[data-rev]').textContent = 'Ocultar'; }
          }
          window.fitaToast(r.mensagem || 'Chave rotacionada.', r.ok);
        });
      });
    });
    $$('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { window.fitaCopy(b.dataset.copy, b.dataset.msg); }); });
    $('#form-config').addEventListener('submit', function (e) {
      e.preventDefault();
      postJson('/api/configuracoes/taxas', {
        cartaoPct: parseFloat($('#tx-cartao-pct').value),
        cartaoFixaCentavos: Math.round(parseFloat($('#tx-cartao-fixa').value) * 100),
        pixPct: parseFloat($('#tx-pix').value),
        boletoPct: parseFloat($('#tx-boleto').value),
        descontoPixPct: parseFloat($('#tx-desc-pix').value),
      }).then(function (r) { window.fitaToast(r.mensagem || 'Salvo.', r.ok); });
    });
  }
})();
