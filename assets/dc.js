/* dc.js: renders one page of the V2 site with Preact (vendor/preact.min.js).
 *
 * Each page is a Design Component exported from the Claude Design canvas by build_v2.py:
 *   - <template id="dc-tpl"> holds the markup, with {{dotted.path}} holes,
 *     <sc-for list="{{xs}}" as="x"> loops ($index in scope) and <sc-if value="{{c}}"> blocks;
 *   - a script defines `class Component extends DCLogic { renderVals() { ... } }`;
 *   - #dc-root already holds the page as pre-rendered by headless Chrome, so the page reads
 *     fine without JavaScript; DC.mount() re-renders it in place and attaches the handlers.
 * Events follow React: onClick, and onChange on <input> fires on every input.
 */
(function () {
  'use strict';
  var h = preact.h;
  var ONE = /^\{\{\s*([^}]*?)\s*\}\}$/;   // exactly one hole, nothing around it (spaces in text are kept)
  var ANY = /\{\{\s*([^}]*?)\s*\}\}/g;

  function lookup(scope, path) {
    var v = scope, parts = path.split('.');
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  // A value that is a single hole keeps its type (function, list, boolean); mixed text becomes a string.
  function resolve(str, scope) {
    var m = ONE.exec(str);
    if (m) return lookup(scope, m[1]);
    return str.replace(ANY, function (_, p) {
      var v = lookup(scope, p);
      return v == null || v === false ? '' : String(v);
    });
  }

  function children(node, scope, out) {
    for (var c = node.firstChild; c; c = c.nextSibling) convert(c, scope, out);
    return out;
  }

  function convert(n, scope, out) {
    if (n.nodeType === 3) {
      var t = n.nodeValue.indexOf('{{') >= 0 ? resolve(n.nodeValue, scope) : n.nodeValue;
      if (t != null && t !== false && t !== '') out.push(String(t));
      return;
    }
    if (n.nodeType !== 1) return;
    var tag = n.localName;
    if (tag === 'sc-for') {
      var list = resolve(n.getAttribute('list') || '', scope) || [];
      var as = n.getAttribute('as') || 'item';
      for (var i = 0; i < list.length; i++) {
        var s = Object.assign({}, scope);
        s[as] = list[i];
        s.$index = i;
        children(n, s, out);
      }
      return;
    }
    if (tag === 'sc-if') {
      if (resolve(n.getAttribute('value') || '', scope)) children(n, scope, out);
      return;
    }
    var props = {};
    for (var k = 0; k < n.attributes.length; k++) {
      var a = n.attributes[k], name = a.name, val = a.value;
      if (name.lastIndexOf('hint-', 0) === 0) continue;
      if (val.indexOf('{{') >= 0) val = resolve(val, scope);
      if (name.lastIndexOf('on', 0) === 0) {
        if (typeof val !== 'function') continue;
        if (name === 'onchange' && tag === 'input') name = 'oninput';
      } else if (val == null || val === false) {
        continue;
      }
      props[name] = val;
    }
    out.push(h(tag, props, children(n, scope, [])));
  }

  var tpl = document.getElementById('dc-tpl');

  window.DCLogic = class DCLogic extends preact.Component {
    render() {
      var vals = this.renderVals ? this.renderVals() : {};
      return h(preact.Fragment, null, children(tpl.content, vals, []));
    }
  };

  window.DC = {
    mount: function (Component) {
      preact.render(h(Component, {}), document.getElementById('dc-root'));
      document.documentElement.setAttribute('data-dc', 'ready');
    }
  };
})();
