/* PAGRO — formulários de login, cadastro, recuperação e redefinição */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };

  function bindAuthForm(formId, endpoint, buildPayload, onSuccess) {
    var form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = $('#auth-err');
      var okEl = $('#auth-ok');
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
      if (okEl) { okEl.hidden = true; okEl.textContent = ''; }
      form.querySelectorAll('.field.invalid').forEach(function (f) { f.classList.remove('invalid'); });

      var payload = buildPayload();
      fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (!res.ok) {
            if (res.campo) {
              var fld = document.getElementById('f-' + res.campo);
              if (fld) fld.classList.add('invalid');
            }
            if (errEl) { errEl.textContent = res.erro || 'Verifique os dados informados.'; errEl.hidden = false; }
            return;
          }
          onSuccess(res);
        })
        .catch(function () {
          if (errEl) { errEl.textContent = 'Erro de rede. Tente novamente.'; errEl.hidden = false; }
        });
    });
  }

  bindAuthForm(
    'form-login',
    '/api/auth/login',
    function () { return { email: $('#email').value, senha: $('#senha').value }; },
    function (res) { window.location.href = res.redirect || '/dashboard'; },
  );

  bindAuthForm(
    'form-cadastro',
    '/api/auth/cadastro',
    function () {
      return {
        nomeLoja: $('#nome-loja').value,
        email: $('#email').value,
        senha: $('#senha').value,
      };
    },
    function (res) { window.location.href = res.redirect || '/dashboard'; },
  );

  bindAuthForm(
    'form-recuperar',
    '/api/auth/recuperar',
    function () { return { email: $('#email').value }; },
    function (res) {
      var okEl = $('#auth-ok');
      if (okEl) { okEl.textContent = res.mensagem; okEl.hidden = false; }
    },
  );

  bindAuthForm(
    'form-redefinir',
    '/api/auth/redefinir',
    function () { return { token: $('#reset-token').value, senha: $('#senha').value }; },
    function (res) { window.location.href = res.redirect || '/login'; },
  );
})();
