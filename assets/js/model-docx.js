/* The Word download of the model viewer: one table with every element of the
 * model - element (dot notation), data type, cardinality, description.
 *
 * A .docx is a zip of XML files. Both are written here, uncompressed, so no
 * library is needed: JSZip is only served when the Excel export is on.
 * model-export.js supplies the rows and the button.
 */
(function () {
  'use strict';
  var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  var PKG = 'http://schemas.openxmlformats.org/package/2006/';
  var DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  var MIME = TYPE + 'document';
  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var WIDTHS = [3900, 3000, 1300, 6370];   // twips: A4 landscape inside 2 cm margins

  // ---------------------------------------------------------------- WordprocessingML
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')   // not allowed in XML
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function para(text, style) {
    var runs = String(text == null ? '' : text).split(/\r?\n/).map(function (line) {
      return '<w:t xml:space="preserve">' + esc(line) + '</w:t>';
    }).join('<w:br/>');
    return '<w:p>' + (style ? '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' : '') + '<w:r>' + runs + '</w:r></w:p>';
  }
  function row(cells, header) {
    return '<w:tr><w:trPr><w:cantSplit/>' + (header ? '<w:tblHeader/>' : '') + '</w:trPr>' +
      cells.map(function (text, i) {
        return '<w:tc><w:tcPr><w:tcW w:w="' + WIDTHS[i] + '" w:type="dxa"/>' +
          (header ? '<w:shd w:val="clear" w:color="auto" w:fill="E3EDF7"/>' : '') + '</w:tcPr>' +
          para(text, header ? 'TableHeader' : 'TableText') + '</w:tc>';
      }).join('') + '</w:tr>';
  }
  function documentXml(d) {
    var borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (side) {
      return '<w:' + side + ' w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>';
    }).join('');
    return XML + '<w:document xmlns:w="' + W + '"><w:body>' +
      para(d.title, 'Heading1') +
      d.intro.filter(Boolean).map(function (t) { return para(t); }).join('') +
      '<w:tbl><w:tblPr><w:tblW w:w="' + WIDTHS.reduce(function (a, b) { return a + b; }) + '" w:type="dxa"/>' +
      '<w:tblBorders>' + borders + '</w:tblBorders><w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblGrid>' + WIDTHS.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' +
      row(d.headings, true) + d.rows.map(function (r) { return row(r); }).join('') + '</w:tbl><w:p/>' +
      '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' +
      '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>';
  }
  function stylesXml(lang) {
    function style(id, name, ppr, rpr) {
      return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/>' +
        '<w:pPr>' + ppr + '</w:pPr><w:rPr>' + rpr + '</w:rPr></w:style>';
    }
    return XML + '<w:styles xmlns:w="' + W + '"><w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/>' +
      '<w:lang w:val="' + ({ fr: 'fr-BE', nl: 'nl-BE' }[lang] || 'en-GB') + '"/></w:rPr></w:rPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr></w:style>' +
      style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="32"/>') +
      style('TableText', 'Table Text', '<w:spacing w:before="40" w:after="40"/>', '<w:sz w:val="18"/>') +
      style('TableHeader', 'Table Header', '<w:keepNext/><w:spacing w:before="40" w:after="40"/>', '<w:b/><w:sz w:val="18"/>') +
      '</w:styles>';
  }

  // Without a compatibility mode Word opens the file as a Word 2007 one.
  function settingsXml() {
    return XML + '<w:settings xmlns:w="' + W + '"><w:compat><w:compatSetting w:name="compatibilityMode" ' +
      'w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
  }

  // ---------------------------------------------------------------- zip, stored
  var crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        crcTable.push(c);
      }
    }
    var crc = -1;
    for (var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    return (crc ^ -1) >>> 0;
  }
  // [[size in bytes, value], ...], little-endian
  function record(fields) {
    var out = [];
    fields.forEach(function (f) { for (var i = 0; i < f[0]; i++) out.push((f[1] >>> (8 * i)) & 255); });
    return new Uint8Array(out);
  }
  function zip(files) {
    var encoder = new TextEncoder(), body = [], directory = [], offset = 0, directorySize = 0;
    files.forEach(function (f) {
      var name = encoder.encode(f[0]), data = encoder.encode(f[1]);
      // version 2.0, UTF-8 names, stored, 1980-01-01 00:00, crc, sizes, name length, no extra field
      var common = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
      var local = record([[4, 0x04034b50]].concat(common));
      var central = record([[4, 0x02014b50], [2, 20]].concat(common, [[2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]));
      body.push(local, name, data);
      directory.push(central, name);
      offset += local.length + name.length + data.length;
      directorySize += central.length + name.length;
    });
    var end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, directorySize], [4, offset], [2, 0]]);
    return new Blob(body.concat(directory, [end]), { type: MIME });
  }

  // d: {title, intro: [text], headings: [4 texts], rows: [[4 texts]], lang}
  window.CARESETS_DOCX = function (d) {
    return zip([
      ['[Content_Types].xml', XML + '<Types xmlns="' + PKG + 'content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="' + TYPE + 'document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="' + TYPE + 'styles+xml"/>' +
        '<Override PartName="/word/settings.xml" ContentType="' + TYPE + 'settings+xml"/></Types>'],
      ['_rels/.rels', XML + '<Relationships xmlns="' + PKG + 'relationships">' +
        '<Relationship Id="rId1" Type="' + DOC + '/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml', documentXml(d)],
      ['word/styles.xml', stylesXml(d.lang)],
      ['word/settings.xml', settingsXml()],
      ['word/_rels/document.xml.rels', XML + '<Relationships xmlns="' + PKG + 'relationships">' +
        '<Relationship Id="rId1" Type="' + DOC + '/styles" Target="styles.xml"/>' +
        '<Relationship Id="rId2" Type="' + DOC + '/settings" Target="settings.xml"/></Relationships>']
    ]);
  };
})();
