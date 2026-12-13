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

  function renderFilterChips(container, chips) {
    if (!container) return;
    container.replaceChildren();
    chips.forEach(function (c) {
      var el = document.createElement('span');
      el.className = 'filter-chip';
      el.textContent = c.label + ' ';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Remover filtro ' + c.label);
      btn.textContent = '×';
      btn.addEventListener('click', c.onRemove);
      el.appendChild(btn);
      container.appendChild(el);
    });
  }

  if (D.page === 'dashboard') {
    function abrirResumoExtrato() {
      var ex = D.extrato;
      if (!ex) return;
      var html =
        '<div class="kv"><span>Disponível para saque</span><b id="saldo-disp">' + esc(window.pagroBRL(ex.disponivelCentavos)) + '</b></div>' +
        '<div class="kv"><span>A receber (boletos + parcelas)</span><b id="saldo-rec">' + esc(window.pagroBRL(ex.aReceberCentavos)) + '</b></div>' +
        '<div class="kv"><span>Taxas do mês</span><b id="saldo-taxas">− ' + esc(window.pagroBRL(ex.taxasCentavos)) + '</b></div>' +
        '<div class="kv"><span>Reembolsos (' + esc(ex.reembolsosQtd) + ')</span><b id="saldo-reemb">− ' + esc(window.pagroBRL(ex.reembolsosCentavos)) + '</b></div>' +
        '<div class="r-dash"></div>' +
        '<div class="r-total"><span>Líquido do mês</span><span id="saldo-liq">' + esc(window.pagroBRL(ex.liquidoCentavos)) + '</span></div>' +
        '<p class="small muted mt16">Líquido do mês: recebido menos taxas e reembolsos. A receber inclui boletos, Pix em aberto e parcelas futuras.</p>' +
        '<div class="r-actions"><a href="/conciliacao" class="btn btn-primary btn-sm">Conferir conciliação →</a></div>';
      window.pagroDrawer({
        title: 'Resumo do extrato',
        subtitle: D.nomeLoja + ' · mês corrente',
        ariaLabel: 'Resumo do extrato',
        html: html,
      });
    }
    var btnExtrato = $('#btn-resumo-extrato');
    if (btnExtrato) btnExtrato.addEventListener('click', abrirResumoExtrato);
    var menuExtrato = $('#menu-resumo-extrato');
    if (menuExtrato) menuExtrato.addEventListener('click', abrirResumoExtrato);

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
    var btnFech = $('#btn-ver-fechamento');
    if (btnFech) btnFech.addEventListener('click', function () { window.openModal('modal-fechamento'); });

    var inpBusca = $('#faturas-busca');
    var selStatus = $('#faturas-status');
    var chipsBox = $('#faturas-filtros');
    var statusLabels = { paga: 'Pagas', parcial: 'Parciais', pendente: 'Pendentes', vencida: 'Vencidas', reembolsada: 'Reembolsadas' };

    function aplicarFiltrosFaturas() {
      var q = inpBusca ? inpBusca.value.trim().toLowerCase() : '';
      var flt = selStatus ? selStatus.value : 'todas';
      var vis = 0, soma = 0;
      rows.forEach(function (tr) {
        var matchStatus = flt === 'todas' || tr.dataset.status === flt;
        var matchBusca = !q || (tr.dataset.busca || '').indexOf(q) !== -1;
        var show = matchStatus && matchBusca;
        tr.hidden = !show;
        if (show) {
          vis += 1;
          var f = (D.faturas || []).find(function (x) { return x.numero === tr.dataset.fatura; });
          if (f) soma += f.valorCentavos;
        }
      });
      if ($('#faturas-total')) {
        $('#faturas-total').textContent = vis + ' fatura(s) · total ' + window.pagroBRL(soma) + '.';
      }
      var chips = [];
      if (flt !== 'todas') {
        chips.push({
          label: 'Status: ' + (statusLabels[flt] || flt),
          onRemove: function () {
            selStatus.value = 'todas';
            selStatus.dispatchEvent(new Event('change', { bubbles: true }));
          },
        });
      }
      if (q) {
        chips.push({
          label: 'Busca: "' + q + '"',
          onRemove: function () { inpBusca.value = ''; aplicarFiltrosFaturas(); },
        });
      }
      renderFilterChips(chipsBox, chips);
    }

    if (inpBusca) inpBusca.addEventListener('input', aplicarFiltrosFaturas);
    if (selStatus) {
      selStatus.addEventListener('change', aplicarFiltrosFaturas);
      var urlStatus = new URLSearchParams(window.location.search).get('status');
      if (urlStatus && statusLabels[urlStatus]) {
        selStatus.value = urlStatus;
        selStatus.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  if (D.page === 'planos') {
    $$('[data-open-produto]').forEach(function (b) {
      b.addEventListener('click', function () {
        window.openModal('modal-produto');
        var nome = $('#pr-nome');
        if (nome) nome.focus();
      });
    });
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
    if (selFat && $('#form-reembolso')) {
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
          var secHist = $('#sec-historico');
          if (secHist) secHist.hidden = false;
          $('#hist-body').prepend(tr);
          hist.unshift({ valorCentavos: r.valorCentavos });
          var tot = hist.reduce(function (a, x) { return a + x.valorCentavos; }, 0);
          $('#hist-total').textContent = window.pagroBRL(tot);
          $('#hist-resumo').textContent = hist.length + ' reembolsos · ' + window.pagroBRL(tot);
          window.pagroToast('Reembolso de ' + window.pagroBRL(r.valorCentavos) + ' emitido.', true, { label: 'Ver faturas', href: '/faturas' });
        });
      });
      syncVal();
    }
  }

  if (D.page === 'conciliacao') {
    var alvoId = null;
    function sincronizar(btn) {
      if (btn) btn.disabled = true;
      postJson('/api/conciliacao/sincronizar', {}).then(function (r) {
        window.pagroToast(r.mensagem || r.erro || 'Não foi possível sincronizar.', r.ok);
        if (r.ok) window.location.reload(); else if (btn) btn.disabled = false;
      }).catch(function () { if (btn) btn.disabled = false; window.pagroToast('Erro de comunicação com o servidor.'); });
    }
    var btnSync = $('#btn-sincronizar');
    if (btnSync) btnSync.addEventListener('click', function () { sincronizar(btnSync); });
    $$('[data-sync-trigger]').forEach(function (b) {
      b.addEventListener('click', function () { sincronizar(b); });
    });

    var concBusca = $('#conc-busca');
    var concStatus = $('#conc-status');
    var concChips = $('#conc-filtros');
    function filtrarConc() {
      var q = concBusca ? concBusca.value.trim().toLowerCase() : '';
      var f = concStatus ? concStatus.value : 'todas';
      $$('#conc-body tr').forEach(function (tr) {
        var st = tr.dataset.status;
        var okSt = f === 'todas' || (f === 'bate' ? (st === 'bate' || st === 'resolvido') : st === 'diverge');
        var okQ = !q || (tr.dataset.busca || '').indexOf(q) !== -1;
        tr.hidden = !(okSt && okQ);
      });
      var chips = [];
      if (f !== 'todas') {
        chips.push({
          label: 'Status: ' + (f === 'bate' ? 'Batem' : 'Divergem'),
          onRemove: function () { concStatus.value = 'todas'; concStatus.dispatchEvent(new Event('change', { bubbles: true })); },
        });
      }
      if (q) {
        chips.push({
          label: 'Busca: "' + q + '"',
          onRemove: function () { concBusca.value = ''; filtrarConc(); },
        });
      }
      if (kpiDiv) {
        var ativo = f === 'diverge';
        kpiDiv.classList.toggle('on', ativo);
        kpiDiv.setAttribute('aria-pressed', String(ativo));
      }
      renderFilterChips(concChips, chips);
    }
    var kpiDiv = $('#kpi-filtrar-diverge');
    if (concBusca) concBusca.addEventListener('input', filtrarConc);
    if (concStatus) concStatus.addEventListener('change', filtrarConc);
    if (kpiDiv && concStatus) {
      kpiDiv.addEventListener('click', function () {
        concStatus.value = concStatus.value === 'diverge' ? 'todas' : 'diverge';
        concStatus.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }

    $$('[data-resolver-id]').forEach(function (b) {
      b.addEventListener('click', function () {
        alvoId = b.dataset.resolverId;
        var item = (D.linhas || []).find(function (x) { return x.id === alvoId; });
        if (item) $('#mr-texto').innerHTML = 'A linha <strong style="color:var(--text)">' + esc(item.fonte) + '</strong> tem diferença de <strong style="color:var(--pend)">' + window.pagroBRL(item.divergenciaCentavos) + '</strong>. Confirmar resolução?';
        window.openModal('modal-resolver');
      });
    });
    var btnResolver = $('#btn-confirmar-resolver');
    if (btnResolver) {
      btnResolver.addEventListener('click', function () {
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
  }

  if (D.page === 'webhooks') {
    var evs = D.eventos || [];
    $$('[data-open-endpoints]').forEach(function (b) {
      b.addEventListener('click', function () { window.openModal('modal-endpoints'); });
    });
    var whBusca = $('#wh-busca');
    var whOrigem = $('#wh-origem');
    var whStatus = $('#wh-status');
    var whChips = $('#wh-filtros');

    function filtrarWh() {
      var q = whBusca ? whBusca.value.trim().toLowerCase() : '';
      var fO = whOrigem ? whOrigem.value : 'todas';
      var fS = whStatus ? whStatus.value : 'todos';
      var vis = 0;
      $$('#wh-body tr').forEach(function (tr) {
        var ok =
          (fO === 'todas' || tr.dataset.origem === fO) &&
          (fS === 'todos' || tr.dataset.status === fS) &&
          (!q || (tr.dataset.busca || '').indexOf(q) !== -1);
        tr.hidden = !ok; if (ok) vis += 1;
      });
      if ($('#wh-count')) {
        $('#wh-count').textContent = vis + (vis === 1 ? ' evento' : ' eventos') + ' · clique em uma linha para inspecionar o JSON.';
      }
      var chips = [];
      if (fO !== 'todas') {
        chips.push({
          label: 'Origem: ' + fO,
          onRemove: function () { whOrigem.value = 'todas'; whOrigem.dispatchEvent(new Event('change', { bubbles: true })); },
        });
      }
      if (fS !== 'todos') {
        chips.push({
          label: 'Status: ' + (fS === 'entregues' ? 'Entregues' : 'Falhos'),
          onRemove: function () { whStatus.value = 'todos'; whStatus.dispatchEvent(new Event('change', { bubbles: true })); },
        });
      }
      if (q) {
        chips.push({
          label: 'Busca: "' + q + '"',
          onRemove: function () { whBusca.value = ''; filtrarWh(); },
        });
      }
      renderFilterChips(whChips, chips);
    }
    if (whBusca) whBusca.addEventListener('input', filtrarWh);
    if (whOrigem) whOrigem.addEventListener('change', filtrarWh);
    if (whStatus) whStatus.addEventListener('change', filtrarWh);

    $$('#wh-body tr.wh-row').forEach(function (tr) {
      function abrirPayload() {
        var ev = evs.find(function (x) { return x.eventoExternoId === tr.dataset.evId; });
        if (!ev) return;
        var json = ev.payloadJson;
        try { json = JSON.stringify(JSON.parse(ev.payloadJson), null, 2); } catch (e) { /* raw */ }
        window.pagroDrawer({
          title: ev.tipo,
          subtitle: ev.eventoExternoId + ' · ' + ev.origem + ' · HTTP ' + ev.statusHttp + ' · ' + ev.horaLabel,
          ariaLabel: 'Payload do evento ' + ev.tipo,
          html: '<pre class="json-box" id="det-json">' + esc(json) + '</pre>',
        });
      }
      tr.addEventListener('click', abrirPayload);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirPayload(); } });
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
    if ($('#btn-copiar-url')) $('#btn-copiar-url').addEventListener('click', function () { window.pagroCopy($('#wh-url').value, 'URL Stripe copiada.'); });
    if ($('#btn-copiar-url-mp')) $('#btn-copiar-url-mp').addEventListener('click', function () { window.pagroCopy($('#wh-url-mp').value, 'URL Mercado Pago copiada.'); });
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
      }).then(function (r) { window.pagroToast(r.mensagem || 'Salvo.', r.ok, r.ok ? { label: 'Abrir checkout', href: '/checkout' } : null); });
    });
  }
})();
