/* The download buttons of the model viewer:
 *   Word  a table of the elements (the file itself is made by model-docx.js)
 *   XMI   UML 2.1 XMI, for Enterprise Architect and other UML tools
 *   JSON  the FHIR StructureDefinition, exactly as the site serves it (or as
 *         model-import.js built it from a spreadsheet)
 *   FSH   the same logical model in FHIR Shorthand, in the page's language
 *
 * The XMI is built here, from the model on screen, so it cannot fall behind
 * the model. It is a port of xmi_ea() in generate_model_diagrams.py and gives
 * the same text for the same model: change one, change the other.
 *
 * model-viewer.js announces the model with  caresets:model-loaded; the parent
 * models come from model-uml.js (window.CARESETS_MODELS.resolveParent).
 */
(function () {
  'use strict';
  var NOISE = { id: 1, extension: 1, modifierExtension: 1 };
  var TRIVIAL = { Base: 1, Element: 1, BackboneElement: 1, Resource: 1, DomainResource: 1 };
  var TRANSLATION = 'http://hl7.org/fhir/StructureDefinition/translation';
  var FHIR_TYPE = 'http://hl7.org/fhir/StructureDefinition/structuredefinition-fhir-type';

  // ---------------------------------------------------------------- helpers
  function lastSeg(url) { return (url || '').split('|')[0].replace(/\/+$/, '').split('/').pop(); }
  function relOf(e) { return e.path.split('.').slice(1).join('.'); }
  function nested(e) { return (e.path || '').indexOf('.') >= 0; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
  }
  function xmiId() {
    return 'id_' + Array.prototype.join.call(arguments, '_').replace(/[^A-Za-z0-9]/gu, '_');
  }

  // obj[field], or its translation for `lang` when there is one
  function text(obj, field, lang) {
    var exts = (obj['_' + field] || {}).extension || [];
    for (var i = 0; i < exts.length; i++) {
      if (exts[i].url !== TRANSLATION) continue;
      var code = null, content = null;
      (exts[i].extension || []).forEach(function (sub) {
        if (sub.url === 'lang') code = sub.valueCode;
        else if (sub.url === 'content') content = sub.valueString;
      });
      if (code === lang && content) return content;
    }
    return obj[field] || '';
  }

  function typeName(t) {
    var code = t.code || '';
    if (code.indexOf('http://hl7.org/fhirpath/System.') === 0) {
      var ext = (t.extension || []).filter(function (e) { return e.url === FHIR_TYPE && e.valueUrl; })[0];
      return ext ? ext.valueUrl : code.split('.').pop().toLowerCase();
    }
    if (code.indexOf('/') >= 0) code = lastSeg(code);
    if (code === 'Reference' && (t.targetProfile || []).length) {
      return 'Reference(' + t.targetProfile.map(lastSeg).join(' | ') + ')';
    }
    return code;
  }
  function typesOf(el) {
    if (el.contentReference) return 'see ' + el.contentReference.split('#').pop();
    return (el.type || []).map(typeName).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(' | ');
  }

  // ---------------------------------------------------------------- the elements of one model
  function ownElements(sd, parent, lang) {
    function usable(list) {
      return (list || []).filter(function (e) { return nested(e) && !NOISE[e.path.split('.').pop()]; });
    }
    var differential = (sd.differential || {}).element;
    var els = usable((sd.snapshot || sd.differential || {}).element);
    if (parent) {
      // what the child adds, plus the inherited elements it constrains again
      var inherited = {}, restated = {};
      ((parent.snapshot || parent.differential || {}).element || []).filter(nested)
        .forEach(function (e) { inherited[relOf(e)] = true; });
      (differential || []).filter(nested).forEach(function (e) { restated[relOf(e)] = true; });
      els = els.filter(function (e) { return !inherited[relOf(e)] || restated[relOf(e)]; });
    } else if (!TRIVIAL[lastSeg(sd.baseDefinition)] && sd.differential) {
      els = usable(differential);
    }
    var out = els.map(function (e) {
      var parts = relOf(e).split('.');
      return {
        rel: parts.join('.'),
        parentRel: parts.slice(0, -1).join('.'),
        name: parts[parts.length - 1] + (e.sliceName ? ':' + e.sliceName : ''),
        min: e.min == null ? 0 : e.min,
        max: e.max == null ? '1' : e.max,
        types: typesOf(e),
        doc: text(e, 'definition', lang) || text(e, 'short', lang),
        binding: lastSeg((e.binding || {}).valueSet)
      };
    });
    var rels = {};
    out.forEach(function (e) { rels[e.rel] = true; });
    out = out.filter(function (e) { return !e.parentRel || rels[e.parentRel]; });
    var parents = {};
    out.forEach(function (e) { parents[e.parentRel] = true; });
    out.forEach(function (e) { e.hasChildren = !!parents[e.rel]; });
    return out;
  }

  // ---------------------------------------------------------------- XMI
  // chain: [model, its parent, the parent's parent, ...]
  function toXmi(chain, lang) {
    var model = chain[0];
    var pkg = xmiId(model.name, 'pkg');
    var datatypes = new Map();
    var classes = [], assocs = [];

    for (var c = chain.length - 1; c >= 0; c--) {
      var sd = chain[c];
      var elems = ownElements(sd, chain[c + 1] || null, lang);
      var groups = new Map([['', xmiId(sd.name)]]);
      elems.forEach(function (e) { if (e.hasChildren) groups.set(e.rel, xmiId(sd.name, e.rel)); });
      groups.forEach(function (gid, grel) {
        var attrs = elems.filter(function (e) { return e.parentRel === grel; }).map(function (e) {
          var aid = xmiId(sd.name, e.rel, 'attr');
          if (e.hasChildren) {
            assocs.push({ aid: aid, owner: gid });
            return { aid: aid, e: e, extra: ' type="' + groups.get(e.rel) + '" aggregation="composite"' };
          }
          if (e.types && !datatypes.has(e.types)) datatypes.set(e.types, xmiId('type', e.types));
          return { aid: aid, e: e, extra: e.types ? ' type="' + datatypes.get(e.types) + '"' : '' };
        });
        classes.push({
          id: gid,
          name: grel ? grel.split('.').pop() : sd.name,
          doc: grel ? '' : text(sd, 'description', lang),
          general: !grel && chain[c + 1] ? xmiId(chain[c + 1].name) : null,
          attrs: attrs
        });
      });
    }

    var L = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<xmi:XMI xmi:version="2.1" xmlns:xmi="http://schema.omg.org/spec/XMI/2.1" xmlns:uml="http://schema.omg.org/spec/UML/2.1">',
      '  <xmi:Documentation exporter="generate_model_diagrams" exporterVersion="1.0"/>',
      '  <uml:Model xmi:type="uml:Model" xmi:id="' + xmiId(model.name, 'model') + '" name="EA_Model" visibility="public">',
      '    <packagedElement xmi:type="uml:Package" xmi:id="' + pkg + '" name="' + esc(model.name) + '" visibility="public">'];
    function bounds(ind, id, lo, hi) {
      L.push(ind + '<lowerValue xmi:type="uml:LiteralInteger" xmi:id="' + id + '_lo" value="' + lo + '"/>');
      L.push(ind + '<upperValue xmi:type="uml:LiteralUnlimitedNatural" xmi:id="' + id + '_up" value="' + hi + '"/>');
    }
    function comment(ind, id, body) {
      L.push(ind + '<ownedComment xmi:type="uml:Comment" xmi:id="' + id + '_doc" body="' + esc(body) + '"/>');
    }
    classes.forEach(function (k) {
      L.push('      <packagedElement xmi:type="uml:Class" xmi:id="' + k.id + '" name="' + esc(k.name) + '" visibility="public">');
      if (k.doc) comment('        ', k.id, k.doc);
      if (k.general) L.push('        <generalization xmi:type="uml:Generalization" xmi:id="' + k.id + '_gen" general="' + k.general + '"/>');
      k.attrs.forEach(function (a) {
        L.push('        <ownedAttribute xmi:type="uml:Property" xmi:id="' + a.aid + '" name="' + esc(a.e.name) + '" visibility="public"' + a.extra + '>');
        bounds('          ', a.aid, a.e.min, a.e.max);
        var doc = a.e.doc;
        if (a.e.binding) doc = (doc ? doc + ' ' : '') + '[ValueSet: ' + a.e.binding + ']';
        if (doc) comment('          ', a.aid, doc);
        L.push('        </ownedAttribute>');
      });
      L.push('      </packagedElement>');
    });
    assocs.forEach(function (s) {
      var end = s.aid + '_end';
      L.push('      <packagedElement xmi:type="uml:Association" xmi:id="' + s.aid + '_assoc" memberEnd="' + s.aid + ' ' + end + '">');
      L.push('        <ownedEnd xmi:type="uml:Property" xmi:id="' + end + '" type="' + s.owner + '" association="' + s.aid + '_assoc">');
      bounds('          ', end, 1, 1);
      L.push('        </ownedEnd>', '      </packagedElement>');
    });
    L.push('    </packagedElement>');
    if (datatypes.size) {
      L.push('    <packagedElement xmi:type="uml:Package" xmi:id="' + xmiId(model.name, 'types') + '" name="Data Types" visibility="public">');
      datatypes.forEach(function (id, name) {
        L.push('      <packagedElement xmi:type="uml:DataType" xmi:id="' + id + '" name="' + esc(name) + '" visibility="public"/>');
      });
      L.push('    </packagedElement>');
    }
    L.push('  </uml:Model>');
    // a ready-made class diagram: classes on a grid, EA adds the connectors itself
    L.push('  <xmi:Extension extender="Enterprise Architect" extenderID="6.5">',
      '    <diagrams><diagram xmi:id="' + xmiId(model.name, 'diagram') + '">',
      '      <model package="' + pkg + '" owner="' + pkg + '"/>',
      '      <properties name="' + esc(model.name + ' Class Diagram') + '" type="Logical"/>',
      '      <elements>');
    classes.forEach(function (k, i) {
      var left = 40 + (i % 3) * 300, top = 40 + Math.floor(i / 3) * 280;
      L.push('        <element subject="' + k.id + '" geometry="Left=' + left + ';Top=' + top +
        ';Right=' + (left + 260) + ';Bottom=' + (top + 200) + ';"/>');
    });
    L.push('      </elements>', '    </diagram></diagrams>', '  </xmi:Extension>', '</xmi:XMI>');
    return L.join('\n');
  }

  // ---------------------------------------------------------------- FSH
  // The elements as nested, indented rules. `parent` is the model that sd
  // specialises, when it is one of ours: its elements are constrained, not
  // added again. Texts are in one language, as in the XMI and the Word table.
  function toFsh(sd, parent, lang) {
    function str(s) {
      return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
        .replace(/\r\n?/g, '\n').replace(/\n/g, '\\n').replace(/\t/g, ' ') + '"';
    }
    function types(e, group) {
      if (e.contentReference) return 'contentReference ' + e.contentReference;
      var out = (e.type || []).map(function (t) {
        var targets = t.targetProfile || [];
        return targets.length ? t.code + '(' + targets.join(' or ') + ')' : t.code;
      });
      return out.join(' or ') || (group ? 'BackboneElement' : 'Element');
    }

    var L = ['Logical: ' + sd.name, 'Parent: ' + (TRIVIAL[lastSeg(sd.baseDefinition)] ? lastSeg(sd.baseDefinition) : sd.baseDefinition),
      'Id: ' + sd.id];
    var title = text(sd, 'title', lang), description = text(sd, 'description', lang);
    if (title) L.push('Title: ' + str(title));
    if (description) L.push('Description: ' + str(description));
    var traits = (sd.extension || []).filter(function (x) { return /\/structuredefinition-type-characteristics$/.test(x.url); });
    if (traits.length) L.push('Characteristics: ' + traits.map(function (x) { return '#' + x.valueCode; }).join(', '));
    L.push('* ^url = ' + str(sd.url));
    if (sd.version) L.push('* ^version = ' + str(sd.version));
    if (sd.status) L.push('* ^status = #' + sd.status);
    if (sd.experimental != null) L.push('* ^experimental = ' + sd.experimental);
    if (sd.date) L.push('* ^date = ' + str(sd.date));
    if (sd.publisher) L.push('* ^publisher = ' + str(text(sd, 'publisher', lang)));

    var inherited = {};
    if (parent) ((parent.snapshot || parent.differential || {}).element || []).forEach(function (e) { inherited[relOf(e)] = true; });

    // Each element goes under its nearest ancestor in the list, wherever in
    // the list it is; one that has none there keeps its longer path.
    var root = { rel: '', children: [] }, byRel = { '': root };
    var nodes = ((sd.differential || sd.snapshot || {}).element || []).filter(function (e) {
      return nested(e) && !NOISE[relOf(e)];
    }).map(function (e) { return (byRel[relOf(e)] = { rel: relOf(e), e: e, children: [] }); });
    nodes.forEach(function (n) {
      var up = n.rel;
      do { up = up.split('.').slice(0, -1).join('.'); } while (!byRel[up]);
      n.path = up ? n.rel.slice(up.length + 1) : n.rel;
      byRel[up].children.push(n);
    });

    function write(n, indent) {
      var e = n.e, rule = indent + '* ' + n.path, bounds = e.min + '..' + e.max;
      var short = text(e, 'short', lang), definition = text(e, 'definition', lang);
      var added = e.min != null && e.max != null && !inherited[n.rel];
      if (added) {
        L.push(rule + ' ' + bounds + (e.mustSupport ? ' MS' : '') + (e.isSummary ? ' SU' : '') + (e.isModifier ? ' ?!' : '') + ' ' +
          types(e, n.children.length) + ' ' + str(short || definition || n.path) +
          (definition && definition !== short ? ' ' + str(definition) : ''));
      } else {
        if (e.min != null && e.max != null) L.push(rule + ' ' + bounds);
        if ((e.type || []).length) L.push(rule + ' only ' + types(e));
        if (short) L.push(rule + ' ^short = ' + str(short));
        if (definition) L.push(rule + ' ^definition = ' + str(definition));
      }
      if (e.comment) L.push(rule + ' ^comment = ' + str(text(e, 'comment', lang)));
      (e.type || []).forEach(function (t, i) {
        (t.profile || []).forEach(function (p, k) { L.push(rule + ' ^type[' + i + '].profile[' + k + '] = ' + str(p)); });
      });
      (e.code || []).forEach(function (c, i) {
        var code = /\s/.test(c.code) ? str(c.code) : c.code;
        L.push(rule + ' ^code[' + i + '] = ' + (c.system || '') + '#' + code + (c.display ? ' ' + str(c.display) : ''));
      });
      if (e.binding && e.binding.valueSet) L.push(rule + ' from ' + e.binding.valueSet + ' (' + e.binding.strength + ')');
      // a constraint that says nothing still has to name the path its children hang from
      if (n.children.length && L[L.length - 1].indexOf(rule) !== 0) L.push(rule);
      n.children.forEach(function (c) { write(c, indent + '  '); });
    }
    root.children.forEach(function (n) { write(n, ''); });
    return L.join('\n') + '\n';
  }

  // ---------------------------------------------------------------- Word
  // Every element of the model, inherited ones included, in model order.
  // Paths leave out the model's own name (it is the title) and FHIR's [x].
  function tableRows(sd, lang) {
    return ((sd.snapshot || sd.differential || {}).element || []).filter(function (e) {
      return nested(e) && !NOISE[e.path.split('.').pop()];
    }).map(function (e) {
      return [
        relOf(e).replace(/\[x\]/g, '') + (e.sliceName ? ':' + e.sliceName : ''),
        typesOf(e),
        (e.min == null ? 0 : e.min) + '..' + (e.max == null ? '1' : e.max),
        text(e, 'definition', lang) || text(e, 'short', lang)
      ];
    });
  }

  // Under Node (comparing with the Python output) there is no page to wire up.
  if (typeof module !== 'undefined' && module.exports) { module.exports = { toXmi: toXmi, toFsh: toFsh }; return; }

  // model-prompt.js puts the FSH in the prompt
  window.CARESETS_EXPORT = { toFsh: toFsh, text: text };

  // ---------------------------------------------------------------- the buttons
  var current = null;   // {sd, file} of the model shown

  function buildChain(sd) {
    var chain = [], seen = {};
    function add(model) {
      if (!model || seen[model.name]) return chain;
      seen[model.name] = true;
      chain.push(model);
      return window.CARESETS_MODELS.resolveParent(model).then(add);
    }
    return Promise.resolve(add(sd));
  }

  function save(content, fileName, mimeType) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 100);
  }

  function onClick(id, produce) {
    var button = document.getElementById(id);
    button.addEventListener('click', function () {
      if (!current) return;
      button.disabled = true;
      produce(current).catch(function (e) {
        console.error('Export error:', e);
        alert('Export failed: ' + e.message);
      }).then(function () { button.disabled = false; });
    });
  }

  document.addEventListener('caresets:model-loaded', function (ev) { current = ev.detail; });
  document.addEventListener('DOMContentLoaded', function () {
    if (!document.getElementById('btnDownloadXmi')) return;
    var config = window.SITE_CONFIG || {};
    var lang = config.lang || 'en';
    onClick('btnDownloadXmi', function (m) {
      return buildChain(m.sd).then(function (chain) {
        save(toXmi(chain, lang), m.sd.name + '-' + lang + '.xmi', 'application/xml;charset=utf-8');
      });
    });
    onClick('btnDownloadFsh', function (m) {
      return window.CARESETS_MODELS.resolveParent(m.sd).then(function (parent) {
        save(toFsh(m.sd, parent, lang), m.sd.name + '-' + lang + '.fsh', 'text/plain;charset=utf-8');
      });
    });
    onClick('btnDownloadWord', function (m) {
      var blob = window.CARESETS_DOCX({
        title: text(m.sd, 'title', lang) || m.sd.name,
        intro: [text(m.sd, 'description', lang), [m.sd.url, m.sd.version].filter(Boolean).join(' | ')],
        headings: JSON.parse(document.getElementById('btnDownloadWord').dataset.headings),
        rows: tableRows(m.sd, lang),
        lang: lang
      });
      save(blob, m.sd.name + '-' + lang + '.docx', blob.type);
      return Promise.resolve();
    });
    onClick('btnDownloadFhir', function (m) {
      var file = 'StructureDefinition-' + m.file + '.json';
      if (m.local) {   // imported from a spreadsheet: there is no file to fetch
        save(JSON.stringify(m.sd, null, 2), file, 'application/fhir+json');
        return Promise.resolve();
      }
      return fetch((config.baseUrl || '') + '/_resources/models/' + file).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.blob();
      }).then(function (blob) { save(blob, file, 'application/fhir+json'); });
    });
  });
})();
