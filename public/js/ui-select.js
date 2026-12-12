/* Seletor próprio: substitui o <select> visível por listbox acessível.
   O elemento nativo fica oculto como portador do valor, então handlers de
   change, validação e envio de formulário seguem sem alteração. */
(function () {
  if (window.__uiSelects) return;
  window.__uiSelects = true;
  function labelFor(select) {
    if (select.getAttribute('aria-label')) return select.getAttribute('aria-label');
    if (select.id) {
      var label = document.querySelector('label[for="' + CSS.escape(select.id) + '"]');
      if (label && label.textContent) return label.textContent.trim();
    }
    var host = select.closest('label');
    var sr = host && host.querySelector('.sr-only, .sr');
    return (sr && sr.textContent.trim()) || (host && host.childNodes[0] && host.childNodes[0].textContent.trim()) || '';
  }
  function enhance(select) {
    if (select.dataset.uiSelect) return;
    select.dataset.uiSelect = '1';
    var wrap = document.createElement('span');
    wrap.className = 'ui-select';
    select.before(wrap);
    wrap.append(select);
    select.classList.add('ui-select-native');
    select.setAttribute('aria-hidden', 'true');
    select.tabIndex = -1;
    var name = labelFor(select);
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'ui-select-btn';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    var text = document.createElement('span');
    text.className = 'ui-select-text';
    var caret = document.createElement('span');
    caret.className = 'ui-select-caret';
    caret.setAttribute('aria-hidden', 'true');
    button.append(text, caret);
    var list = document.createElement('ul');
    list.className = 'ui-select-list';
    list.setAttribute('role', 'listbox');
    if (name) list.setAttribute('aria-label', name);
    list.hidden = true;
    wrap.append(button, list);
    function sync() {
      var current = select.selectedOptions[0];
      text.textContent = current ? current.textContent : '';
      if (name) button.setAttribute('aria-label', name + ': ' + text.textContent);
      button.disabled = select.disabled;
      list.replaceChildren.apply(list, Array.from(select.options).map(function (option) {
        var item = document.createElement('li');
        item.setAttribute('role', 'option');
        item.tabIndex = -1;
        item.dataset.value = option.value;
        item.setAttribute('aria-selected', String(option.selected));
        item.className = option.selected ? 'selected' : '';
        item.textContent = option.textContent;
        item.addEventListener('click', function () { choose(option.value); });
        return item;
      }));
    }
    function close(focus) {
      list.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (focus) button.focus();
    }
    function open() {
      sync();
      list.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      var sel = list.querySelector('[aria-selected="true"]');
      if (sel) sel.focus();
    }
    function choose(value) {
      if (select.value !== value) {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      sync();
      close(true);
    }
    button.addEventListener('click', function () { list.hidden ? open() : close(); });
    button.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open(); }
    });
    list.addEventListener('keydown', function (event) {
      var items = Array.from(list.querySelectorAll('[role="option"]'));
      var at = items.indexOf(document.activeElement);
      if (event.key === 'Escape') close(true);
      else if (event.key === 'ArrowDown') items[Math.min(at + 1, items.length - 1)].focus();
      else if (event.key === 'ArrowUp') items[Math.max(at - 1, 0)].focus();
      else if (event.key === 'Home') items[0].focus();
      else if (event.key === 'End') items[items.length - 1].focus();
      else if (event.key === 'Enter' || event.key === ' ') choose(document.activeElement.dataset.value);
      else return;
      event.preventDefault();
    });
    document.addEventListener('click', function (event) {
      if (!wrap.contains(event.target)) close();
    });
    select.addEventListener('change', sync);
    new MutationObserver(sync).observe(select, { childList: true, subtree: true, attributes: true });
    var label = select.id && document.querySelector('label[for="' + CSS.escape(select.id) + '"]');
    if (label) label.addEventListener('click', function (event) { event.preventDefault(); button.focus(); });
    sync();
  }
  function scan(root) {
    if (root.querySelectorAll) root.querySelectorAll('select').forEach(enhance);
  }
  function start() {
    scan(document);
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        record.addedNodes.forEach(function (node) {
          if (node instanceof HTMLElement) {
            if (node instanceof HTMLSelectElement) enhance(node);
            scan(node);
          }
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
