/* The Work page: import data dictionary spreadsheets (.xlsx or .csv), several
 * at a time, and look at each the way the published models are shown.
 *
 * The files are read in the browser and the models kept in memory. Nothing is
 * uploaded, nothing on the site changes, and a reload clears them.
 *
 * Layout: the "Project Data Dictionary Template", and "Logical Model
 * Template.xlsx" in this repository (import_logical_model_xlsx.py reads the
 * latter for publication). A data set is a sheet with a heading row holding
 * `Name`, under a row of group headings. Element names use dots for nesting.
 */
(function () {
  'use strict';
  var LANGS = ['en', 'fr', 'nl'];          // the base text falls back in this order
  var MAX_BYTES = 20 * 1024 * 1024;
  // Used where the spreadsheet gives no canonical URL; FHIR requires one.
  var PLACEHOLDER = 'http://example.org/fhir';
  var SNOMED = 'http://snomed.info/sct';
  var TRANSLATION = 'http://hl7.org/fhir/StructureDefinition/translation';
  var COLUMNS = {
    'name': 'name', 'data type': 'datatype', 'min occurrence': 'min', 'max occurrence': 'max',
    'valueset': 'valueset', 'binding strength': 'strength',
    'short label': 'short_en', 'description': 'definition_en'
  };
  LANGS.forEach(function (l) {
    COLUMNS['short label ' + l] = 'short_' + l;
    COLUMNS['description ' + l] = 'definition_' + l;
  });
  // What people write in the Data Type column, where FHIR has another name
  var TYPES = { coded: 'CodeableConcept', code: 'code', text: 'string', datetime: 'dateTime', codeableconcept: 'CodeableConcept',
                backboneelement: 'BackboneElement', date: 'date', string: 'string', boolean: 'boolean', integer: 'integer',
                decimal: 'decimal', identifier: 'Identifier', quantity: 'Quantity', period: 'Period', reference: 'Reference' };

  function clean(v) { return String(v == null ? '' : v).replace(/\u00a0/g, ' ').trim(); }
  function norm(v) { return clean(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' '); }
  function fail(key) { var e = new Error(key); e.key = key; return e; }

  // ---------------------------------------------------------------- .xlsx -> [{name, rows}]
  function unzip(buffer) {
    var view = new DataView(buffer), bytes = new Uint8Array(buffer), end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw fail('unreadable');
    var entries = {}, at = view.getUint32(end + 16, true);
    for (var n = view.getUint16(end + 10, true); n > 0; n--) {
      var nameLength = view.getUint16(at + 28, true);
      var name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
      entries[name] = { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), at: view.getUint32(at + 42, true) };
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    // the parsed XML of one part, or null when the workbook does not have it
    return function (name) {
      var e = entries[name];
      if (!e) return Promise.resolve(null);
      var start = e.at + 30 + view.getUint16(e.at + 26, true) + view.getUint16(e.at + 28, true);
      var stream = new Blob([bytes.subarray(start, start + e.size)]).stream();
      if (e.method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).text().then(function (xml) {
        var doc = new DOMParser().parseFromString(xml, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length) throw fail('unreadable');
        return doc;
      });
    };
  }
  function tags(node, name) { return node ? Array.from(node.getElementsByTagNameNS('*', name)) : []; }
  // the text of a string item, without phonetic hints
  function textOf(node) {
    return tags(node, 't').filter(function (t) { return t.parentNode.localName !== 'rPh'; })
      .map(function (t) { return t.textContent; }).join('');
  }
  function columnOf(ref) {
    return ref.replace(/\d+/g, '').split('').reduce(function (n, ch) { return n * 26 + ch.charCodeAt(0) - 64; }, 0) - 1;
  }
  function readXlsx(buffer) {
    var part = unzip(buffer);
    return Promise.all([part('xl/workbook.xml'), part('xl/_rels/workbook.xml.rels'), part('xl/sharedStrings.xml')]).then(function (p) {
      if (!p[0]) throw fail('unreadable');
      var targets = {};
      tags(p[1], 'Relationship').forEach(function (r) {
        var t = r.getAttribute('Target');
        targets[r.getAttribute('Id')] = t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t;
      });
      var strings = tags(p[2], 'si').map(textOf);
      return Promise.all(tags(p[0], 'sheet').map(function (s) {
        var rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        return part(targets[rid]).then(function (doc) {
          var rows = [];
          tags(doc, 'row').forEach(function (r, i) {
            var cells = [];
            tags(r, 'c').forEach(function (c, j) {
              var type = c.getAttribute('t'), ref = c.getAttribute('r'), v = tags(c, 'v')[0];
              var value = type === 'inlineStr' ? textOf(c) : v ? v.textContent : '';
              if (type === 's') value = strings[+value];
              if (type === 'e') value = '';
              cells[ref ? columnOf(ref) : j] = clean(value);
            });
            rows[+(r.getAttribute('r') || i + 1) - 1] = cells;
          });
          return { name: s.getAttribute('name'), rows: Array.from(rows, function (r) { return r || []; }) };
        });
      }));
    });
  }

  // ---------------------------------------------------------------- .csv -> [{name, rows}]
  function readCsv(text, fileName) {
    text = text.replace(/^\uFEFF/, '');
    var first = text.split(/\r?\n/)[0];
    var sep = first.split(';').length > first.split(',').length ? ';' : ',';
    var rows = [[]], cell = '', quoted = false;
    function endCell() { rows[rows.length - 1].push(clean(cell)); cell = ''; }
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === sep) endCell();
      else if (ch === '\n') { endCell(); rows.push([]); }
      else if (ch !== '\r') cell += ch;
    }
    endCell();
    // Google Sheets names the file "<spreadsheet> - <tab>.csv"
    return [{ name: fileName.replace(/\.csv$/i, '').split(' - ').pop(), rows: rows }];
  }

  // ---------------------------------------------------------------- rows -> data sets
  // The heading row is the one with `Name`; the row above it groups columns.
  function dataSet(sheet) {
    for (var h = 0; h < Math.min(sheet.rows.length, 5); h++) {
      var headings = Array.from(sheet.rows[h], norm);
      if (headings.indexOf('name') < 0) continue;
      var columns = {}, group = '';
      headings.forEach(function (heading, c) {
        group = norm((sheet.rows[h - 1] || [])[c]) || group;
        // `Description (FR)` and `Description FR` are the same column
        var key = COLUMNS[heading.replace(/ ?\((en|fr|nl)\)$/, ' $1')];
        // `Code` appears once per mapping; only the group tells them apart
        if (heading === 'code') key = /snomed/.test(group) ? 'snomed' : /glossary/.test(group) ? 'glossary' : null;
        if (key && !(key in columns)) columns[key] = c;
      });
      var records = sheet.rows.slice(h + 1).map(function (cells, i) {
        var record = { line: h + i + 2 };
        Object.keys(columns).forEach(function (k) { record[k] = clean(cells[columns[k]]); });
        return record;
      }).filter(function (r) { return r.name; });
      return { name: sheet.name, records: records };
    }
    return null;
  }
  // The optional Model sheet: a table with a row per data set, or key/value pairs
  function modelInfo(sheets, name) {
    var sheet = sheets.filter(function (s) { return norm(s.name) === 'model'; })[0];
    var info = {};
    if (!sheet || !sheet.rows.length) return info;
    if (norm(sheet.rows[0][0]) === 'data set sheet') {
      var row = sheet.rows.slice(1).filter(function (r) { return norm(r[0]) === norm(name); })[0] || [];
      sheet.rows[0].forEach(function (heading, c) { info[norm(heading)] = clean(row[c]); });
    } else {
      sheet.rows.forEach(function (r) { if (clean(r[0])) info[norm(r[0])] = clean(r[1]); });
    }
    return info;
  }

  // ---------------------------------------------------------------- data set -> StructureDefinition
  function setText(owner, field, texts) {
    var present = LANGS.filter(function (l) { return texts[l]; });
    if (!present.length) return null;
    owner[field] = texts[present[0]];
    if (present.length > 1) {
      owner['_' + field] = { extension: present.slice(1).map(function (l) {
        return { extension: [{ url: 'lang', valueCode: l }, { url: 'content', valueString: texts[l] }], url: TRANSLATION };
      }) };
    }
    return present[0];
  }
  function byLang(source, prefix) {
    var texts = {};
    LANGS.forEach(function (l) { texts[l] = source[prefix + l]; });
    return texts;
  }
  // y/n (mandatory? repeats?) as in the template, or FHIR numbers
  function minOf(v) {
    if (/^(y|yes|oui|ja|true)$/i.test(v)) return 1;
    if (/^(n|no|non|nee|false|)$/i.test(v)) return 0;
    return /^\d+$/.test(v) ? +v : null;
  }
  function maxOf(v) {
    if (/^(y|yes|oui|ja|true|\*|n)$/i.test(v)) return /^n$/i.test(v) ? '1' : '*';
    if (/^(no|non|nee|false|)$/i.test(v)) return '1';
    return /^\d+$/.test(v) ? v : null;
  }
  function typesFrom(v) {
    return v.split('|').map(clean).filter(Boolean).map(function (t) { return { code: TYPES[t.toLowerCase()] || t }; });
  }

  // -> {sd, count, duplicates: [names], cardinality: [names]}
  function toModel(set, info, glossarySystem) {
    var name = (info['model name'] || set.name).normalize('NFKD').replace(/[^A-Za-z0-9_]/g, '').replace(/^(?=[^A-Za-z])/, 'Model') || 'Model';
    var result = { duplicates: [], cardinality: [], count: 0 };
    var url = /^https?:\/\//.test(info['canonical url'] || '') ? info['canonical url'] : PLACEHOLDER + '/StructureDefinition/' + name;
    var sd = { resourceType: 'StructureDefinition', id: name.replace(/_/g, '-'), url: url, version: info.version || undefined, name: name };
    var titles = byLang(info, 'title '), descriptions = byLang(info, 'description ');
    if (!titles.en && !titles.fr && !titles.nl) titles.en = set.name;
    setText(sd, 'title', titles);
    sd.status = /^(draft|active|retired|unknown)$/.test(info.status || '') ? info.status : 'draft';
    var root = { id: name, path: name };
    setText(root, 'short', titles);
    setText(root, 'definition', setText(sd, 'description', descriptions) ? descriptions : titles);
    root.min = 0; root.max = '*';

    var elements = [root], seen = {};
    seen[name] = root;
    function add(path) {
      var e = { id: path, path: path };
      seen[path] = e;
      elements.push(e);
      return e;
    }
    // `patient.name` needs a `patient`; the sheet may leave it out or give it later
    function ensureParents(path) {
      var parent = path.split('.').slice(0, -1).join('.');
      if (seen[parent]) return;
      ensureParents(parent);
      var e = add(parent);
      e.short = e.definition = parent.split('.').pop();
      e.min = 0; e.max = '1';
      e.type = [{ code: 'BackboneElement' }];
      e.implied = true;
    }
    set.records.forEach(function (r) {
      var path = name + '.' + r.name.replace(/\s+/g, '').replace(/^\.+|\.+$/g, '').replace(/\.{2,}/g, '.');
      if (seen[path] && !seen[path].implied) { result.duplicates.push(r.name); return; }
      ensureParents(path);
      var e = seen[path] || add(path);
      delete e.implied;
      var definitions = byLang(r, 'definition_'), shorts = byLang(r, 'short_');
      LANGS.forEach(function (l) { shorts[l] = shorts[l] || definitions[l]; definitions[l] = definitions[l] || shorts[l]; });
      var codes = [];
      if (r.glossary && glossarySystem) codes.push({ system: glossarySystem, code: r.glossary });
      if (r.snomed) codes.push({ system: SNOMED, code: r.snomed });
      if (codes.length) e.code = codes;
      if (!setText(e, 'short', shorts)) e.short = e.short || r.name;
      if (!setText(e, 'definition', definitions)) e.definition = e.definition || r.name;
      var min = minOf(r.min || ''), max = maxOf(r.max || '');
      if (min === null || max === null || (max !== '*' && min > +max)) { result.cardinality.push(r.name); min = 0; max = '1'; }
      e.min = min; e.max = max;
      var types = typesFrom(r.datatype || '');
      if (types.length) e.type = types;
      if (r.valueset) {
        e.binding = {
          strength: /^(required|extensible|preferred|example)$/.test(norm(r.strength)) ? norm(r.strength) : 'preferred',
          valueSet: /^https?:\/\//.test(r.valueset) ? r.valueset : PLACEHOLDER + '/ValueSet/' + encodeURIComponent(r.valueset.replace(/\s+/g, ''))
        };
      }
      result.count++;
    });
    elements.forEach(function (e) { delete e.implied; });

    sd.fhirVersion = '4.0.1';
    sd.kind = 'logical';
    sd.abstract = false;
    sd.type = url;
    sd.baseDefinition = 'http://hl7.org/fhir/StructureDefinition/Base';
    sd.derivation = 'specialization';
    sd.differential = { element: elements };
    result.sd = sd;
    return result;
  }

  // ---------------------------------------------------------------- the page
  document.addEventListener('DOMContentLoaded', function () {
    var button = document.getElementById('btnImport');
    if (!button) return;
    var input = document.getElementById('importFile');
    var notice = document.getElementById('importNotice');
    var table = document.getElementById('importedModels');
    var view = document.getElementById('modelView');
    var glossarySystem = document.getElementById('modelViewerMain').dataset.glossarySystem;
    var ui = JSON.parse(notice.dataset.messages);
    var models = [];      // {file, sheet, sd, count}, in memory only
    var current = null;   // the one shown

    // -> the models of one file; rejects when it has none
    function read(file) {
      if (file.size > MAX_BYTES) return Promise.reject(fail('unreadable'));
      var reading = /\.csv$/i.test(file.name) ? file.text().then(function (t) { return readCsv(t, file.name); })
        : file.arrayBuffer().then(readXlsx);
      return reading.then(function (sheets) {
        var sets = sheets.map(dataSet).filter(function (s) { return s && s.records.length; });
        if (!sets.length) throw fail('no_data');
        return sets.map(function (set) {
          var model = toModel(set, modelInfo(sheets, set.name), glossarySystem);
          model.set = set;             // kept to rebuild it with translations
          model.info = modelInfo(sheets, set.name);
          model.translated = [];       // {record, key, lang, source}: made by the browser
          model.file = file.name;
          model.sheet = set.name;
          return model;
        });
      });
    }

    // Importing a file again replaces its models; other files keep theirs,
    // also when a data set has the same name.
    function keep(model) {
      for (var i = 0; i < models.length; i++) {
        if (models[i].file === model.file && models[i].sheet === model.sheet) { models[i] = model; return; }
      }
      models.push(model);
    }

    function show(model) {
      current = model;
      view.hidden = !model;
      list();
      translationTools();
      draw();
    }
    function draw() {
      if (current) document.dispatchEvent(new CustomEvent('caresets:show-model', { detail: { sd: current.sd } }));
    }

    // ---- translation: empty French and Dutch cells, from the English ones.
    // The browser's own translator (Chrome, Edge) does it on this computer, so
    // the texts are not sent anywhere and the site needs no key. What it makes
    // is listed for a person to check and correct.
    var translate = document.getElementById('btnTranslate');
    var progress = document.getElementById('translateStatus');
    var review = document.getElementById('translations');
    var busy = false;
    var SILENCE = 60000;   // give up when a download shows no progress this long

    function emptyCells(model) {
      var cells = [];
      model.set.records.forEach(function (record) {
        ['short', 'definition'].forEach(function (field) {
          var source = record[field + '_en'];
          if (source) ['fr', 'nl'].forEach(function (lang) {
            var key = field + '_' + lang;
            if (!record[key] && !model.translated.some(function (t) { return t.record === record && t.key === key; })) {
              cells.push({ record: record, key: key, lang: lang, source: source });
            }
          });
        });
      });
      return cells;
    }

    function rebuild(model) { Object.assign(model, toModel(model.set, model.info, glossarySystem)); }

    function translationTools() {
      var n = current ? emptyCells(current).length : 0;
      translate.hidden = !n;
      translate.textContent = ui.translate.replace('{n}', n);
      if (!busy) progress.textContent = '';
      var made = current ? current.translated : [];
      review.hidden = !made.length;
      review.querySelector('summary').textContent = ui.review.replace('{n}', made.length);
      var body = review.querySelector('tbody');
      body.textContent = '';
      made.forEach(function (t) {
        var model = current, row = body.insertRow();
        row.insertCell().textContent = t.record.name;
        row.insertCell().textContent = t.lang;
        row.insertCell().textContent = t.source;
        var box = document.createElement('textarea');
        box.value = t.record[t.key] || '';
        box.lang = t.lang;
        box.rows = Math.min(8, Math.ceil(box.value.length / 18) || 1);
        box.setAttribute('aria-label', t.record.name + ' (' + t.lang + ')');
        box.addEventListener('change', function () {
          t.record[t.key] = clean(box.value);   // emptied: the English shows again
          rebuild(model);
          if (model === current) draw();
        });
        row.insertCell().appendChild(box);
      });
    }

    // Must be called in the click itself: the browser only downloads a
    // language on a user's action.
    function translator(lang) {
      var stop = new AbortController(), timer;
      function wait() { clearTimeout(timer); timer = setTimeout(function () { stop.abort(); }, SILENCE); }
      wait();
      return window.Translator.create({
        sourceLanguage: 'en', targetLanguage: lang, signal: stop.signal,
        monitor: function (m) {
          m.addEventListener('downloadprogress', function (e) {
            wait();
            progress.textContent = ui.downloading + ' ' + lang + ' ' + Math.floor(e.loaded * 100) + '%';
          });
        }
      }).finally(function () { clearTimeout(timer); });
    }

    translate.addEventListener('click', function () {
      if (busy || !current) return;
      if (!window.Translator) { progress.textContent = ui.unsupported; return; }
      var model = current, cells = emptyCells(model), done = [];
      busy = translate.disabled = true;
      progress.textContent = ui.translating;
      var langs = ['fr', 'nl'].filter(function (l) { return cells.some(function (c) { return c.lang === l; }); });
      Promise.all(langs.map(function (lang) {
        var made = {};   // the same English text gets the same translation
        return translator(lang).then(function (engine) {
          progress.textContent = ui.translating;
          return cells.filter(function (c) { return c.lang === lang; }).reduce(function (before, c) {
            return before.then(function () { return made[c.source] || engine.translate(c.source); }).then(function (text) {
              made[c.source] = text;
              if (clean(text)) done.push({ cell: c, text: clean(text) });
            });
          }, Promise.resolve()).finally(function () { engine.destroy(); });
        }).then(function () { return null; }, function (e) {
          console.error('Translation error:', lang, e);
          return ui.failed + ' ' + lang + ' \u2013 ' + (e.name === 'NotAllowedError' ? ui.retry : e.name === 'NotSupportedError' ? ui.unsupported : e.message || e.name);
        });
      })).then(function (problems) {
        cells.forEach(function (c) {          // in the order of the sheet
          done.forEach(function (d) {
            if (d.cell !== c) return;
            c.record[c.key] = d.text;
            model.translated.push(c);
          });
        });
        rebuild(model);
        busy = translate.disabled = false;
        // the model may have been left, removed or imported again meanwhile
        if (model === current) {
          translationTools();
          if (done.length) { review.open = true; draw(); }
        } else translationTools();
        progress.textContent = problems.filter(Boolean).join(' ');
      });
    });

    // The view is below the list. Without this, choosing a model can change
    // nothing on the screen.
    function reveal(target) {
      var tabs = document.querySelector('.view-tabs').getBoundingClientRect();
      if (tabs.top < 0 || tabs.bottom > window.innerHeight * 0.6) target.scrollIntoView({ behavior: 'instant' });
    }

    function list() {
      var body = table.tBodies[0];
      body.textContent = '';
      table.hidden = !models.length;
      models.forEach(function (m) {
        var row = body.insertRow();
        function action(label, run) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'work-action';
          b.textContent = label;
          b.addEventListener('click', run);
          row.insertCell().appendChild(b);
          return b;
        }
        var title = m.sd.title || m.sd.name;
        var open = action(title, function () {
          show(m);
          reveal(document.getElementById('modelTitle'));
        });
        if (m === current) { row.className = 'is-current'; open.setAttribute('aria-current', 'true'); }
        row.insertCell().textContent = m.file + (m.sheet && !/\.csv$/i.test(m.file) ? ' \u203a ' + m.sheet : '');
        row.insertCell().textContent = m.count;
        action(ui.remove, function () {
          var at = models.indexOf(m);
          models.splice(at, 1);
          if (m === current) show(models[Math.min(at, models.length - 1)] || null);
          else list();
        }).setAttribute('aria-label', ui.remove + ': ' + title);
      });
    }

    button.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      var files = Array.from(input.files);
      input.value = '';                      // so the same file can be picked again
      if (!files.length) return;
      Promise.all(files.map(function (file) {
        return read(file).then(function (read) { return { models: read, lines: [] }; }, function (e) {
          console.error('Import error:', file.name, e);
          return { models: [], lines: [file.name + ': ' + (ui[e.key] || ui.unreadable)] };
        });
      })).then(function (results) {
        var lines = [], first = null;
        results.forEach(function (r) {
          lines = lines.concat(r.lines);
          r.models.forEach(function (m) {
            keep(m);
            first = first || m;
            ['duplicates', 'cardinality'].forEach(function (k) {
              if (m[k].length) lines.push(m.file + ' \u203a ' + m.sheet + ': ' + ui[k] + ' ' + m[k].join(', '));
            });
          });
        });
        notice.textContent = '';
        notice.hidden = !lines.length;
        lines.forEach(function (line) { notice.appendChild(document.createElement('div')).textContent = line; });
        if (first) { show(first); reveal(button); }
      });
    });

    // The models live in this page only: leaving it, also for another
    // language, loses them.
    window.addEventListener('beforeunload', function (e) { if (models.length) e.preventDefault(); });
  });
})();
