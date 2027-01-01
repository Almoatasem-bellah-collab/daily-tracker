'use strict';
// Makes Word and Excel files on this device, with no outside code. Input: {title, sub, foot, blocks}.
// A block is {h, pairs: [[label, text]]}, {h, cols, w, rows} or {h, photos: [{blob, text}]}.
globalThis.Export = (() => {
  const X = s => String(s ?? '').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PK = 'http://schemas.openxmlformats.org/package/2006/';
  const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = b => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

  // A plain zip without compression: [[name, text or bytes], ...]
  function zip(files, type) {
    const parts = [], dir = [], d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    let at = 0, size = 0;
    const rec = (sig, mid, name, tail) => { const n = new TextEncoder().encode(name), b = new Uint8Array(4 + mid.length * 2 + tail.length * 2 + n.length), v = new DataView(b.buffer); v.setUint32(0, sig, true); mid.forEach((x, i) => v.setUint16(4 + i * 2, x, true)); tail.forEach((x, i) => v.setUint16(4 + (mid.length + i) * 2, x, true)); b.set(n, b.length - n.length); return b; };
    for (const [name, body] of files) {
      const b = typeof body === 'string' ? new TextEncoder().encode(body) : body, c = crc(b), n = new TextEncoder().encode(name).length, two = x => [x & 65535, x >>> 16];
      const same = [20, 0x0800, 0, time, date, ...two(c), ...two(b.length), ...two(b.length), n, 0], h = rec(0x04034b50, same, name, []);
      parts.push(h, b); const e = rec(0x02014b50, [20, ...same], name, [0, 0, 0, 0, 0, ...two(at)]); dir.push(e); at += h.length + b.length; size += e.length;
    }
    const two = x => [x & 65535, x >>> 16];
    return new Blob([...parts, ...dir, rec(0x06054b50, [0, 0, files.length, files.length, ...two(size), ...two(at), 0], '', [])], { type });
  }

  // Arabic text runs from right to left.
  const rtl = s => /^[^A-Za-z\u0590-\u08FF]*[\u0590-\u08FF]/.test(s), ar = s => /[\u0590-\u08FF]/.test(s);
  const run = (s, pr = '') => `<w:r><w:rPr>${pr}${ar(s) ? '<w:rtl/>' : ''}</w:rPr>${X(s).split('\n').map(l => `<w:t xml:space="preserve">${l}</w:t>`).join('<w:br/>')}</w:r>`;
  const par = (s, style = '', pr = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${rtl(String(s)) ? '<w:bidi/>' : ''}</w:pPr>${run(String(s ?? ''), pr)}</w:p>`;
  const WIDE = 10206;
  function table(rows, w, head) {
    const sum = w.reduce((a, b) => a + b), ws = w.map(x => Math.round(x / sum * WIDE)), line = n => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="B8C4C3"/>`;
    const tr = (r, h) => `<w:tr><w:trPr><w:cantSplit/>${h ? '<w:tblHeader/>' : ''}</w:trPr>${ws.map((x, i) => `<w:tc><w:tcPr><w:tcW w:w="${x}" w:type="dxa"/>${h ? '<w:shd w:val="clear" w:color="auto" w:fill="E7F1F1"/>' : ''}</w:tcPr>${par(r[i] ?? '', 'Cell', h || !i ? '<w:b/><w:bCs/>' : '')}</w:tc>`).join('')}</w:tr>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${WIDE}" w:type="dxa"/><w:tblBorders>${['top', 'bottom', 'insideH'].map(line).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${ws.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${head ? tr(head, 1) : ''}${rows.map(r => tr(r)).join('')}</w:tbl>`;
  }
  async function word(r) {
    const pics = [], body = [par(r.title, 'Title'), par(r.sub, 'Subtitle')];
    for (const b of r.blocks) {
      body.push(par(b.h, 'Heading1'));
      if (b.pairs) body.push(table(b.pairs, [28, 72]));
      if (b.rows) body.push(table(b.rows, b.w, b.cols));
      for (const p of b.photos || []) {
        const m = await createImageBitmap(p.blob), k = Math.min(15 / m.width, 17 / m.height) * 360000, cx = Math.round(m.width * k), cy = Math.round(m.height * k), n = pics.length + 1; m.close();
        pics.push(new Uint8Array(await p.blob.arrayBuffer()));
        body.push(`<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="X-ray ${n}" descr="X-ray photo"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="X-ray ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="p${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`, par(p.text, 'Small'));
      }
    }
    body.push(par(r.foot, 'Small'));
    const sty = (id, name, p, c, based = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="${based}"/><w:pPr>${p}</w:pPr><w:rPr>${c}</w:rPr></w:style>`, sz = n => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`, W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    return zip([
      ['[Content_Types].xml', `${HEAD}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`],
      ['_rels/.rels', `${HEAD}<Relationships xmlns="${PK}relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`],
      ['word/document.xml', `${HEAD}<w:document ${W} xmlns:r="${REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`],
      ['word/_rels/document.xml.rels', `${HEAD}<Relationships xmlns="${PK}relationships"><Relationship Id="s1" Type="${REL}/styles" Target="styles.xml"/>${pics.map((_, i) => `<Relationship Id="p${i + 1}" Type="${REL}/image" Target="media/p${i + 1}.jpg"/>`).join('')}</Relationships>`],
      ['word/styles.xml', `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>${sz(21)}<w:lang w:val="en-GB" w:bidi="ar-EG"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${sty('Title', 'Title', '<w:spacing w:after="0"/>', `<w:b/><w:bCs/>${sz(36)}`)}${sty('Subtitle', 'Subtitle', '<w:spacing w:after="120"/>', `<w:color w:val="50605F"/>${sz(22)}`)}${sty('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="220" w:after="60"/><w:outlineLvl w:val="0"/>', `<w:b/><w:bCs/><w:color w:val="00606B"/>${sz(26)}`)}${sty('Cell', 'Table text', '<w:spacing w:before="30" w:after="30"/>', '')}${sty('Small', 'Small text', '<w:spacing w:before="80" w:after="80"/>', `<w:color w:val="50605F"/>${sz(18)}`)}</w:styles>`],
      ...pics.map((b, i) => [`word/media/p${i + 1}.jpg`, b])
    ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  // One sheet, in the same order as the page. Plain numbers are saved as numbers; everything else as text.
  function excel(r) {
    const rows = [], merge = [], W = [30, 24, 14, 34, 24], col = i => 'ABCDE'[i];
    const cell = (v, i, s) => v === '' || v == null ? `<c r="${col(i)}${rows.length + 1}" s="${s}"/>` : /^-?\d{1,15}(\.\d+)?$/.test(v) && String(Number(v)) === v ? `<c r="${col(i)}${rows.length + 1}" s="${s}"><v>${Number(v)}</v></c>` : `<c r="${col(i)}${rows.length + 1}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(String(v).slice(0, 32000))}</t></is></c>`;
    const tall = (s, w) => String(s ?? '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length * 1.1 / w)), 0);
    const add = (vs, st, ht) => rows.push(`<row r="${rows.length + 1}" ht="${ht}" customHeight="1">${vs.map((v, i) => cell(v, i, st[i] ?? st[st.length - 1])).join('')}</row>`);
    const wide = (s, st, ht) => { add([s, '', '', '', ''], [st], ht); merge.push(`A${rows.length}:E${rows.length}`); };
    wide(r.title, 1, 26); wide(r.sub, 2, 18);
    for (const b of r.blocks) {
      if (b.photos) continue;
      add([''], [0], 9); wide(b.h, 3, 21);
      for (const [l, v] of b.pairs || []) { add([l, String(v), '', '', ''], [4, 5], Math.min(400, 16 * Math.max(tall(l, W[0]), tall(v, 96)))); merge.push(`B${rows.length}:E${rows.length}`); }
      if (b.rows) { add(b.cols, [6], 18); for (const x of b.rows) add(x, [4, 5], Math.min(400, 16 * Math.max(...x.map((v, i) => tall(v, W[i]))))); }
    }
    add([''], [0], 9); wide(r.foot + (r.blocks.some(b => b.photos) ? ' X-ray photos are not in the Excel file.' : ''), 2, 34);
    const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', f = (x, c, sz) => `<font>${x}<sz val="${sz}"/><color rgb="FF${c}"/><name val="Calibri"/></font>`, al = '<alignment vertical="top" wrapText="1"/>', xf = (fo, fi, bo) => `<xf numFmtId="0" fontId="${fo}" fillId="${fi}" borderId="${bo}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al.replace('/>', bo ? ' horizontal="left"/>' : '/>')}</xf>`;
    return zip([
      ['[Content_Types].xml', `${HEAD}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ['_rels/.rels', `${HEAD}<Relationships xmlns="${PK}relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${HEAD}<workbook xmlns="${M}" xmlns:r="${REL}"><sheets><sheet name="Patient status" sheetId="1" r:id="r1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PK}relationships"><Relationship Id="r1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${M}"><fonts count="5">${f('', '10201F', 11)}${f('<b/>', '10201F', 18)}${f('', '50605F', 11)}${f('<b/>', '00606B', 14)}${f('<b/>', '10201F', 11)}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7F1F1"/></patternFill></fill></fills><borders count="2"><border/><border><left/><right/><top/><bottom style="thin"><color rgb="FFB8C4C3"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">${xf(0, 0, 0)}${xf(1, 0, 0)}${xf(2, 0, 0)}${xf(3, 0, 0)}${xf(4, 0, 1)}${xf(0, 0, 1)}${xf(4, 2, 1)}</cellXfs></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `${HEAD}<worksheet xmlns="${M}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>${W.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData><mergeCells count="${merge.length}">${merge.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells><pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>`]
    ], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  return { word, excel };
})();
