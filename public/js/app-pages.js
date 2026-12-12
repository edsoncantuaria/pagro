/* PAGRO — interações de dashboard, faturas, planos, reembolso, conciliação, webhooks e configurações */
(function () {
  'use strict';
  var boot = document.getElementById('pagro-data');
  if (!boot) return;
  var D = JSON.parse(boot.textContent || '{}');
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var esc = window.pagroEsc;
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function postJson(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
    }).then(function (r) { return r.json(); });
  }

  function hojeCurto() {
    var d = new Date();
    var mes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][d.getMonth()];
    return String(d.getDate()).padStart(2, '0') + '/' + mes;
  }

  if (D.page === 'dashboard') {
    $$('#vendas-body tr[data-venda-id]').forEach(function (tr) {
      function abrir() {
        var v = (D.vendas || []).find(function (x) { return x.id === tr.dataset.vendaId; });
        if (!v) return;
        window.pagroRecibo({
          ref: v.id, tipoRef: 'Venda', nomeLoja: D.nomeLoja, cliente: v.clienteNome,
          item: v.itemNome, metodo: v.metodoLabel, valorCentavos: v.valorCentavos,
          pagoCentavos: v.pagoCentavos, taxaCentavos: v.taxaCentavos,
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
        window.pagroRecibo({
          ref: f.numero, faturaNumero: f.numero, tipoRef: 'Fatura', nomeLoja: D.nomeLoja,
          cliente: f.clienteNome, item: f.itemNome, metodo: f.metodoLabel,
          valorCentavos: f.valorCentavos, pagoCentavos: f.valorPagoCentavos,
          taxaCentavos: f.taxaCentavos, reembolsadoCentavos: f.valorReembolsadoCentavos,
          parcelas: f.parcelas, status: f.status, quando: f.dataLabel,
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
        $('#faturas-total').textContent = vis + ' fatura(s) · total ' + window.pagroBRL(soma) + '.';
      });
    });
  }

  if (D.page === 'planos') {
    var alvoProduto = null;
    $$('[data-plano]').forEach(function (b) {
      b.addEventListener('click', function () {
        alvoProduto = b.dataset.plano;
        window.openModal('modal-assinar');
      });
    });
    var cfAssinar = $('#confirm-assinar');
    if (cfAssinar) {
      cfAssinar.addEventListener('click', function () {
        cfAssinar.disabled = true;
        postJson('/api/planos/assinar', {
          produtoId: alvoProduto,
          clienteNome: $('#as-nome').value,
          email: $('#as-email').value,
        }).then(function (r) {
          cfAssinar.disabled = false;
          if (r.ok && r.redirectUrl) { window.location.href = r.redirectUrl; return; }
          window.pagroToast(r.erro || 'Não foi possível iniciar a assinatura.');
        }).catch(function () { cfAssinar.disabled = false; window.pagroToast('Erro de comunicação com o servidor.'); });
      });
    }
    $$('[data-sub-id]').forEach(function (b) {
      b.addEventListener('click', function () {
        b.disabled = true;
        postJson('/api/assinaturas/' + encodeURIComponent(b.dataset.subId) + '/acao', { acao: b.dataset.acao })
          .then(function (r) {
            window.pagroToast(r.mensagem || r.erro || 'Atualizado.', r.ok);
            if (r.ok) window.location.reload(); else b.disabled = false;
          });
      });
    });
    var formProduto = $('#form-produto');
    if (formProduto) {
      var fotoProduto = null;
      var fotoInput = $('#pr-foto');
      if (fotoInput) fotoInput.addEventListener('change', function () {
        var file = fotoInput.files && fotoInput.files[0];
        if (!file) return;
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, 640 / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          fotoProduto = canvas.toDataURL('image/jpeg', 0.82);
          var preview = $('#pr-foto-preview');
          preview.src = fotoProduto; preview.hidden = false;
          $('#pr-foto-nome').textContent = file.name;
          URL.revokeObjectURL(img.src);
        };
        img.src = URL.createObjectURL(file);
      });
      formProduto.addEventListener('submit', function (e) {
        e.preventDefault();
        postJson('/api/produtos', {
          nome: $('#pr-nome').value,
          descricao: $('#pr-desc').value,
          precoCentavos: Math.round(parseFloat(String($('#pr-preco').value).replace(',', '.')) * 100),
          ciclo: $('#pr-ciclo').value,
          imagem: fotoProduto,
        }).then(function (r) {
          window.pagroToast(r.mensagem || r.erro || 'Não foi possível salvar.', r.ok);
          if (r.ok) window.location.reload();
        });
      });
    }
  }

  if (D.page === 'reembolso') {
    var faturas = D.faturasPagas || [], hist = D.historico || [], tipo = 'total', pendente = null;
    var selFat = $('#sel-fatura'), inpVal = $('#inp-valor'), selMot = $('#sel-motivo'), txtOutro = $('#txt-outro');
    function fatAtual() { return faturas.find(function (f) { return f.numero === selFat.value; }) || faturas[0]; }
    function syncVal() {
      var f = fatAtual(); if (!f) return;
      var disp = f.valorCentavos - (f.valorReembolsadoCentavos || 0);
      $('#f-valor').classList.remove('invalid');
      $('#fatura-detalhe').textContent = f.itemNome + ' · paga em ' + f.dataLabel + ' via ' + f.metodoLabel + ' · limite ' + window.pagroBRL(disp);
      if (tipo === 'total') { inpVal.value = (disp / 100).toFixed(2); inpVal.readOnly = true; $('#valor-hint').textContent = 'Reembolso total (' + window.pagroBRL(disp) + ').'; }
      else { inpVal.readOnly = false; inpVal.max = (disp / 100).toFixed(2); if (!inpVal.value || Number(inpVal.value) * 100 >= disp) inpVal.value = (Math.round(disp / 2) / 100).toFixed(2); $('#valor-hint').textContent = 'Máximo permitido: ' + window.pagroBRL(disp) + '.'; }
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
      $('#mcr-resumo').innerHTML = 'Você vai estornar <strong style="color:var(--text)">' + window.pagroBRL(centavos) + '</strong> da fatura <span class="mono">' + esc(f.numero) + '</span> (' + esc(f.clienteNome) + '). Motivo: <strong style="color:var(--text)">' + esc(motTxt) + '</strong>.';
      window.openModal('modal-confirmar');
    });
    $('#btn-confirmar-reemb').addEventListener('click', function () {
      window.closeModal();
      if (!pendente) return;
      var req = pendente; pendente = null;
      postJson('/api/reembolsos', {
        faturaNumero: req.fatura.numero, tipo: req.tipo, valorCentavos: req.valorCentavos,
        motivo: req.motivo, motivoOutro: req.motivoOutro,
      }).then(function (r) {
        if (!r.ok) { window.pagroToast(r.erro || 'Erro ao emitir reembolso.'); return; }
        $('#r-titulo').textContent = D.nomeLoja + ' — Estorno';
        $('#r-total-lbl').textContent = 'Valor estornado';
        $('#r-total-val').textContent = '− ' + window.pagroBRL(r.valorCentavos);
        var st = $('#r-stamp'); st.textContent = 'Reembolsado'; st.className = 'stamp estorno animate';
        var tr = document.createElement('tr');
        tr.innerHTML = '<td data-label="Cliente"><strong>' + esc(r.clienteNome) + '</strong></td><td class="mono small" data-label="Fatura">' + esc(r.faturaNumero) + '</td><td data-label="Método">' + esc(r.metodoLabel) + '</td><td data-label="Motivo">' + esc(r.motivoFinal) + '</td><td class="muted" data-label="Data">' + hojeCurto() + '</td><td class="num" data-label="Valor estornado"><strong style="color:var(--falhou)">− ' + window.pagroBRL(r.valorCentavos) + '</strong></td>';
        var vazio = $('#hist-vazio'); if (vazio) vazio.remove();
        $('#hist-body').prepend(tr);
        hist.unshift({ valorCentavos: r.valorCentavos });
        var tot = hist.reduce(function (a, x) { return a + x.valorCentavos; }, 0);
        $('#hist-total').textContent = window.pagroBRL(tot);
        $('#hist-resumo').textContent = hist.length + ' reembolsos · ' + window.pagroBRL(tot);
        window.pagroToast('Reembolso de ' + window.pagroBRL(r.valorCentavos) + ' emitido.', true);
      });
    });
    syncVal();
  }

  if (D.page === 'conciliacao') {
    var alvoId = null;
    var btnSync = $('#btn-sincronizar');
    if (btnSync) {
      btnSync.addEventListener('click', function () {
        btnSync.disabled = true;
        postJson('/api/conciliacao/sincronizar', {}).then(function (r) {
          window.pagroToast(r.mensagem || r.erro || 'Não foi possível sincronizar.', r.ok);
          if (r.ok) window.location.reload(); else btnSync.disabled = false;
        }).catch(function () { btnSync.disabled = false; window.pagroToast('Erro de comunicação com o servidor.'); });
      });
    }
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
        if (item) $('#mr-texto').innerHTML = 'A linha <strong style="color:var(--text)">' + esc(item.fonte) + '</strong> tem diferença de <strong style="color:var(--pend)">' + window.pagroBRL(item.divergenciaCentavos) + '</strong>. Confirmar resolução?';
        window.openModal('modal-resolver');
      });
    });
    $('#btn-confirmar-resolver').addEventListener('click', function () {
      if (!alvoId) return;
      var id = alvoId; alvoId = null; window.closeModal();
      postJson('/api/conciliacao/' + encodeURIComponent(id) + '/resolver', { motivo: $('#mr-motivo').value })
        .then(function (r) {
          if (!r.ok) { window.pagroToast(r.erro || 'Erro ao resolver.'); return; }
          window.pagroToast(r.mensagem, true);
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
          window.pagroToast(r.mensagem || 'Reenviado.', r.ok);
          if (r.ok) window.location.reload();
        });
      });
    });
    if ($('#btn-copiar-url')) $('#btn-copiar-url').addEventListener('click', function () { window.pagroCopy($('#wh-url').value, 'URL copiada.'); });
  }

  if (D.page === 'configuracoes') {
    $$('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { window.pagroCopy(b.dataset.copy, b.dataset.msg); }); });
    $('#form-config').addEventListener('submit', function (e) {
      e.preventDefault();
      postJson('/api/configuracoes/taxas', {
        cartaoPct: parseFloat($('#tx-cartao-pct').value),
        cartaoFixaCentavos: Math.round(parseFloat($('#tx-cartao-fixa').value) * 100),
        pixPct: parseFloat($('#tx-pix').value),
        boletoPct: parseFloat($('#tx-boleto').value),
        descontoPixPct: parseFloat($('#tx-desc-pix').value),
      }).then(function (r) { window.pagroToast(r.mensagem || 'Salvo.', r.ok); });
    });
  }
})();
