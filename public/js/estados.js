/* FITA — vitrine interativa dos estados do sistema */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };

  var listaVazia = true;
  var btnVazio = $('#btn-toggle-vazio');
  if (btnVazio) {
    btnVazio.addEventListener('click', function () {
      listaVazia = !listaVazia;
      $('#vazio-empty').hidden = !listaVazia;
      $('#vazio-full').hidden = listaVazia;
      btnVazio.textContent = listaVazia ? 'Simular lista cheia' : 'Simular lista vazia';
    });
  }

  var loadTimer = null;
  function dispararCarregamento() {
    clearTimeout(loadTimer);
    $('#load-pending').hidden = false;
    $('#load-ready').hidden = true;
    loadTimer = setTimeout(function () {
      $('#load-pending').hidden = true;
      $('#load-ready').hidden = false;
    }, 1500);
  }
  if ($('#btn-recarregar')) {
    $('#btn-recarregar').addEventListener('click', dispararCarregamento);
    dispararCarregamento();
  }

  var falhaRede = false;
  var btnRede = $('#btn-simular-rede');
  var btnVoltarErro = $('#btn-voltar-erro');
  if (btnRede) {
    btnRede.addEventListener('click', function () {
      falhaRede = !falhaRede;
      btnRede.classList.toggle('on', falhaRede);
      btnRede.setAttribute('aria-pressed', String(falhaRede));
      btnRede.textContent = 'Simular falha de rede: ' + (falhaRede ? 'ligado' : 'desligado');
      if (falhaRede) {
        $('#erro-box').hidden = false;
        $('#erro-ok').hidden = true;
        btnVoltarErro.hidden = true;
      }
    });
  }
  if ($('#btn-tentar-novo')) {
    $('#btn-tentar-novo').addEventListener('click', function () {
      var b = this;
      b.disabled = true; b.classList.add('is-loading'); b.setAttribute('aria-busy', 'true');
      setTimeout(function () {
        b.disabled = false; b.classList.remove('is-loading'); b.removeAttribute('aria-busy');
        if (falhaRede) {
          $('#erro-msg').textContent = 'Ainda sem resposta da rede (simulação ativa). Desligue "Simular falha de rede" e tente novamente.';
          window.fitaToast('Falha de rede simulada — não foi possível carregar.');
        } else {
          $('#erro-box').hidden = true;
          $('#erro-ok').hidden = false;
          btnVoltarErro.hidden = false;
          window.fitaToast('Vendas carregadas com sucesso.', true);
        }
      }, 600);
    });
  }
  if (btnVoltarErro) {
    btnVoltarErro.addEventListener('click', function () {
      $('#erro-box').hidden = false;
      $('#erro-ok').hidden = true;
      $('#erro-msg').textContent = 'A conexão com o servidor falhou antes de responder. Nenhuma venda foi perdida — tente de novo.';
      btnVoltarErro.hidden = true;
    });
  }

  var isOffline = true;
  if ($('#btn-toggle-offline')) {
    $('#btn-toggle-offline').addEventListener('click', function () {
      isOffline = !isOffline;
      $('#offline-banner').classList.toggle('online', !isOffline);
      $('#offline-ic').className = 'ic ' + (isOffline ? 'ic-warn' : 'ic-check');
      $('#offline-titulo').textContent = isOffline
        ? 'Você está offline — os dados abaixo são da última sincronização (09/dez · 14:32)'
        : 'Conexão restabelecida — dados sincronizados agora (09/dez · 14:33)';
      $('#offline-sub').textContent = isOffline
        ? 'Você pode consultar receitas e faturas já baixadas. Novas cobranças e reembolsos voltam assim que a internet voltar.'
        : 'Tudo atualizado com Stripe e Mercado Pago.';
      this.textContent = isOffline ? 'Simular reconexão' : 'Simular offline';
    });
  }

  if ($('#btn-reimprimir')) {
    $('#btn-reimprimir').addEventListener('click', function () {
      var r = $('#sucesso-receipt'), stamp = $('#sucesso-stamp');
      r.classList.remove('torn'); stamp.classList.remove('animate');
      document.querySelectorAll('#sucesso-linhas .r-line').forEach(function (el) { el.classList.remove('print-line'); });
      void r.offsetWidth;
      r.classList.add('torn');
      document.querySelectorAll('#sucesso-linhas .r-line').forEach(function (el, i) {
        el.classList.add('print-line'); el.style.animationDelay = (i * 80) + 'ms';
      });
      stamp.classList.add('animate');
    });
  }

  if ($('#btn-limpar-filtros')) {
    $('#btn-limpar-filtros').addEventListener('click', function () {
      $('#filtro-vazio').hidden = true;
      $('#filtro-cheio').hidden = false;
      $('#filtro-chips').innerHTML = '<span class="chip">Todas</span>';
      window.fitaToast('Filtros limpos — 3 faturas à vista.', true);
    });
  }

  if ($('#btn-pc-retry')) {
    $('#btn-pc-retry').addEventListener('click', function () {
      $('#pc-taxas').innerHTML = '<p class="kpi-label">Taxas</p><p class="kpi-value" id="pc-taxas-v">R$ 1.842,10</p>';
      window.fitaToast('Taxas carregadas.', true);
    });
  }

  var campo = $('#campo-num');
  if (campo) {
    campo.addEventListener('input', function () {
      var ok = campo.value.replace(/\D/g, '').length === 16;
      $('#campo-demo').classList.toggle('invalid', !ok);
      $('#campo-ok').hidden = !ok;
    });
  }

  if ($('#btn-pedir-acesso')) {
    $('#btn-pedir-acesso').addEventListener('click', function () {
      this.disabled = true; this.textContent = 'Pedido enviado ao titular';
      window.fitaToast('Pedido de acesso enviado (demonstração).', true);
    });
  }
})();
