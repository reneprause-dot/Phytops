'use strict';
/* Phytops ERP – Oberfläche für Stammdatentabellen, Artikelkarte und Partnerkarten im Stil von Dynamics 365 Business Central (FastTabs) */

/* ----- FastTabs ----- */
UI.ft = UI.ft || {};
const ftOpen = (k, def) => UI.ft[k] === undefined ? !!def : UI.ft[k];
function ftToggle(k, def) { UI.ft[k] = !ftOpen(k, def); redraw(); }
const FT = (k, title, summary, body, def) => { const o = ftOpen(k, def); return `<section class="ftab ${o ? 'open' : ''}"><button type="button" class="fth" onclick="ftToggle('${k}',${def ? 'true' : 'false'})"><span class="car">${o ? '▾' : '▸'}</span><b>${esc(title)}</b><span class="fts">${o ? '' : summary || ''}</span></button>${o ? `<div class="ftb">${body}</div>` : ''}</section>`; };
const optOf = (c, cur, blank) => mdOpts(c, cur, blank);
const NUMSUM = (...a) => a.filter(x => x !== '' && x != null).join(' · ');

/* ===================== Seite „Stammdatentabellen" ===================== */
UI.mdTab = UI.mdTab || 'uoms';
function mdRowsText(c, r) { return MD[c].cols.map(k => r[k.k]).join(' ').toLowerCase(); }
PAGES.mdtables = () => {
  const c = MD[UI.mdTab] ? UI.mdTab : 'uoms', T = MD[c], q = (UI.q || '').toLowerCase();
  const rows = (S[c] || []).slice().sort((a, b) => String(a.code).localeCompare(String(b.code), 'de', { numeric: true })).filter(r => !q || mdRowsText(c, r).includes(q));
  const cols = T.cols.map(col => [col.h, r => col.t === 'bool' ? (r[col.k] !== false ? pill('Aktiv') : '<span class="pill bad">inaktiv</span>') : col.t === 'num' ? (r[col.k] === '' || r[col.k] == null ? '' : nf(r[col.k], 4).replace(/,?0+$/, '')) : col.ref ? esc(r[col.k]) : esc(r[col.k] ?? ''), col.t === 'num' ? 'r' : '']);
  cols.push(['Verwendet', r => { const n = mdRefs(c, r.code); return n ? n + '×' : '<span class="muted">–</span>'; }, 'r']);
  return `<div class="ph"><h2>Stammdatentabellen</h2><div class="pa"><input class="srch" placeholder="Suchen …" value="${esc(UI.q)}" onchange="UI.q=this.value;render()">${btn('+ ' + T.one, `A.form('md','', '${c}')`, '', 'md.edit')}</div></div>
  <div class="tabs wrap">${MD_ORDER.map(k => `<button class="${k === c ? 'on' : ''}" onclick="UI.mdTab='${k}';UI.q='';render()">${esc(MD[k].label)}</button>`).join('')}</div>
  <div class="muted small" style="margin:6px 0 8px">${esc(T.info)} Einträge, die verwendet werden, können nicht gelöscht, nur deaktiviert werden.</div>
  <div class="muted small cnt">${rows.length} von ${(S[c] || []).length} Einträgen</div>${tb(cols, rows, r => `A.form('md','${r.id}','${c}')`)}`;
};
FORMS.md = {
  title: () => (F.id ? MD[F._t].one + ' bearbeiten' : 'Neue(r) Eintrag: ' + MD[F._t].one), ok: 'Gespeichert', label: 'Speichern',
  init: (id, c) => { const t = MD[c] ? c : UI.mdTab; if (id) { const r = (S[t] || []).find(x => x.id === id); return Object.assign(JSON.parse(JSON.stringify(r)), { _t: t }); } const o = { _t: t, active: true }; MD[t].cols.forEach(col => { if (col.t === 'num') o[col.k] = ''; }); return o; },
  body: () => {
    const c = F._t, T = MD[c], used = F.id ? mdRefs(c, F.code) : 0;
    const field = col => { if (col.t === 'bool') return CHK(col.k, col.h); const lock = col.k === 'code' && used ? 'disabled' : ''; const hint = col.d ? `<small class="muted">${esc(col.d)}</small>` : '';
      if (col.t === 'enum') return FL(col.h + (col.req ? ' *' : ''), SEL(col.k, col.en.map(x => [x, x ? (c === 'vatGroups' ? MD_VATCAT_TXT[x] : x) : '– keine Angabe –']))) ;
      if (col.ref) return FL(col.h, SEL(col.k, optOf(col.ref, F[col.k], true))) + hint;
      if (c === 'postGroups' && (col.k === 'invAcc' || col.k === 'cogsAcc')) return FL(col.h + ' *', SEL(col.k, [['', '– Konto wählen –'], ...ACCOUNTS.filter(a => col.k === 'invAcc' ? a[2] === 'A' : a[2] === 'X').map(a => [a[0], a[0] + ' ' + a[1]])]));
      return FL(col.h + (col.req ? ' *' : ''), I(col.k, col.t === 'num' ? 'number' : 'text', lock)) + hint; };
    const cols = T.cols.filter(x => x.t !== 'bool'), bools = T.cols.filter(x => x.t === 'bool');
    let h = ''; for (let i = 0; i < cols.length; i += 2) h += row(field(cols[i]), cols[i + 1] ? field(cols[i + 1]) : ''); h += bools.map(field).join('');
    if (used) h += `<div class="muted small">Dieser Eintrag wird ${used}× verwendet: Der Code ist gesperrt und der Eintrag kann nicht gelöscht, nur deaktiviert werden.</div>`;
    else if (F.id && can('md.edit')) h += `<div style="margin-top:8px"><button class="btn sm danger" onclick="mdDel()">Eintrag löschen</button></div>`;
    return h;
  },
  submit: () => { const c = F._t; return saveMD(c, F); }
};
function mdDel() { const c = F._t, id = F.id; if (!confirm('Eintrag wirklich löschen?')) return; try { deleteMD(c, id); UI.modal = null; UI.err = ''; toast('Gelöscht'); render(); } catch (e) { UI.err = e.message; drawModal(); } }

/* ===================== Artikelkarte (FastTabs) ===================== */
const itemTypeLocked = () => !!(F.id && S.batches.some(b => b.itemId === F.id));
function itemUnitRows() {
  const u = F.units || (F.units = []);
  return (u.length ? `<table class="le"><thead><tr><th>Einheit</th><th>Menge je ${esc(F.uom || 'Basiseinheit')}</th><th>Einkauf</th><th>Verkauf</th><th></th></tr></thead><tbody>${u.map((x, i) => `<tr><td>${SEL('units.' + i + '.uom', optOf('uoms', x.uom, false).filter(o => o[0] !== F.uom))}</td><td>${I('units.' + i + '.qty', 'number')}</td><td>${CHK('units.' + i + '.purch', '')}</td><td>${CHK('units.' + i + '.sales', '')}</td><td><button type="button" class="x" onclick="F.units.splice(${i},1);redraw()">✕</button></td></tr>`).join('')}</tbody></table>` : '<div class="muted small">Keine alternativen Einheiten. Belege werden in der Basiseinheit geführt.</div>') + `<button type="button" class="btn sm ghost" onclick="F.units.push({uom:'',qty:'',sales:true,purch:true});redraw()">+ Einheit</button><div class="muted small" style="margin-top:6px">Alternative Einheiten dienen der Umrechnung (z. B. 1 kg = 1000 g). Gebucht wird immer in der Basiseinheit.</div>`;
}
FORMS.item = {
  wide: true,
  title: () => F.id ? 'Artikelkarte ' + F.no : 'Neue Artikelkarte', ok: 'Artikel gespeichert', label: 'Speichern',
  init: id => { if (id) { const it = JSON.parse(JSON.stringify(g('items', id))); it.units = it.units || []; return it; } const vg = (S.vatGroups || []).find(v => v.code === 'UST19' && v.active !== false); return { type: 'Rohware', uom: (S.uoms.find(u => u.code === 'g') || S.uoms[0] || { code: 'g' }).code, vatGroup: vg ? vg.code : '', vat: 19, thc: 0, cbd: 0, stdCost: '', price: '', prodCost: '', bom: [], units: [], btmStatus: MD_ENUM.btm[3], irradiated: false }; },
  body: () => {
    const fg = F.type === 'Fertigerzeugnis', lock = itemTypeLocked() ? 'disabled' : '', cannab = F.type !== 'Verpackung';
    const comps = S.items.filter(i => i.type !== 'Fertigerzeugnis' && i.id !== F.id);
    const vg = vatGrpOf(F.vatGroup), rate = vg ? vg.rate : (+F.vat || 0), gross = (+F.price || 0) * (1 + rate / 100);
    const vend = S.partners.filter(p => p.kind === 'K').map(p => [p.id, p.no + ' · ' + p.name]);
    const g1 = row(FL('Artikelnr. <i>(leer = automatisch)</i>', I('no', 'text', F.id ? 'disabled' : '')), FL('Typ *', SEL('type', TYPES, 'redraw()', lock))) + row(FL('Bezeichnung *', I('name')), FL('Bezeichnung 2', I('name2'))) +
      row(FL('Suchbegriff', I('searchName')), FL('Basiseinheit *', SEL('uom', optOf('uoms', F.uom, false), 'redraw()', lock)), FL('Artikelkategorie', SEL('cat', optOf('itemCats', F.cat, true)))) +
      row(FL('GTIN / EAN', I('gtin', 'text', 'inputmode="numeric" maxlength="14"')), FL('Hersteller', SEL('manufacturerId', [['', '– keine Angabe –'], ...vend])), FL('Standardlieferant', SEL('vendorId', [['', '– keine Angabe –'], ...vend])), FL('Artikelnr. beim Lieferanten', I('vendorItemNo'))) +
      CHK('reg', 'Dokumentations-/überwachungspflichtig (Rückverfolgung)') + CHK('blocked', 'Artikel gesperrt (keine neuen Vorgänge)');
    const g2 = row(FL('Meldebestand', I('reorder', 'number')), FL('Sicherheitsbestand', I('safety', 'number')), FL('Maximalbestand', I('maxStock', 'number')), FL('Wiederbeschaffungszeit (Tage)', I('leadDays', 'number'))) + row(FL('Lagertemperatur min. °C', I('storeTempMin', 'number')), FL('Lagertemperatur max. °C', I('storeTempMax', 'number')), FL('Lagerhinweis', I('storeNote')));
    const lgLock = itemTypeLocked() ? 'disabled' : '';
    const g3 = row(fg ? FL('Fertigungskosten € / Einheit', I('prodCost', 'number')) : FL('Standard-EK-Preis € / ' + esc(F.uom || ''), I('stdCost', 'number')), FL('Lagerbuchungsgruppe', SEL('postGroup', optOf('postGroups', F.postGroup, true), 'redraw()', lgLock)), FL('MwSt.-Produktbuchungsgruppe', SEL('vatGroup', optOf('vatGroups', F.vatGroup, true), 'redraw()'))) +
      `<div class="muted small">Konten: Bestand <b>${(() => { try { return F.postGroup && pgOf(F.postGroup) ? pgOf(F.postGroup).invAcc + ' (Lagerbuchungsgruppe)' : mxItem(F.type).inv + ' (Buchungsmatrix)'; } catch (e) { return '–'; } })()}</b> · Wareneinsatz <b>${(() => { try { return F.postGroup && pgOf(F.postGroup) ? pgOf(F.postGroup).cogsAcc : mxItem(F.type).cogs; } catch (e) { return '–'; } })()}</b>${lgLock ? ' · Die Lagerbuchungsgruppe ist gesperrt, solange Chargen existieren.' : ''}</div>`;
    const g4 = row(FL('VK-Preis € (netto)', I('price', 'number')), FL('VK-Preis € (brutto, ' + rate + ' % USt)', `<input disabled value="${nf(gross)}">`));
    const uc = uneceOf(F.uom);
    const g6 = row(FL('Zolltarifnummer', SEL('hsCode', optOf('hsCodes', F.hsCode, true))), FL('Ursprungsland', SEL('origin', optOf('countries', F.origin, true, x => x.code + ' · ' + x.name))), FL('Nettogewicht kg', I('weightNet', 'number')), FL('Bruttogewicht kg', I('weightGross', 'number'))) +
      `<fieldset><legend>Für E-Belege (EN 16931 / XRechnung / ZUGFeRD)</legend><div class="kv2"><div><span class="muted small">Mengeneinheit (UN/ECE Rec. 20)</span><br><b>${esc(uc || 'nicht hinterlegt → C62')}</b></div><div><span class="muted small">Steuerkategorie</span><br><b>${vg ? esc(MD_VATCAT_TXT[rate > 0 ? 'S' : vg.cat] || '') : 'S (nach Steuersatz)'}</b></div><div><span class="muted small">GTIN (BT-157, Schema 0160)</span><br><b>${esc(F.gtin || '–')}</b></div><div><span class="muted small">Ursprungsland / Tarifnr.</span><br><b>${esc((F.origin || '–') + ' / ' + (F.hsCode || '–'))}</b></div></div></fieldset>`;
    const gB = fg ? (F.bom || []).map((b, i) => `<div class="al">${SEL('bom.' + i + '.itemId', [['', '– Komponente –'], ...comps.map(c => [c.id, c.no + ' ' + c.name + ' (' + c.uom + ')'])])}${I('bom.' + i + '.qty', 'number', 'placeholder="Menge"')}<button type="button" class="x" onclick="F.bom.splice(${i},1);redraw()">✕</button></div>`).join('') + `<button type="button" class="btn sm ghost" onclick="F.bom=F.bom||[];F.bom.push({itemId:'',qty:''});redraw()">+ Komponente</button>` : '';
    const gC = cannab ? row(FL('BtM-/Rechtsstatus', SEL('btmStatus', MD_ENUM.btm)), FL('Sorte', SEL('strain', optOf('strains', F.strain, true))), FL('Darreichungsform', SEL('form', optOf('dosageForms', F.form, true)))) +
      `<fieldset><legend>Wirkstoffgehalt</legend>` + row(FL('THC % (Deklaration)', I('thc', 'number')), FL('CBD % (Deklaration)', I('cbd', 'number'))) + row(FL('Spezifikation THC % von', I('thcMin', 'number')), FL('bis', I('thcMax', 'number')), FL('Spezifikation CBD % von', I('cbdMin', 'number')), FL('bis', I('cbdMax', 'number'))) + `<div class="muted small">Ist eine Spezifikation hinterlegt, kann die QS eine Charge mit Messwerten außerhalb des Bereichs nicht freigeben.</div></fieldset>` +
      row(FL('Anbauart', SEL('growMethod', MD_ENUM.grow.map(x => [x, x || '– keine Angabe –']))), FL('Qualität', SEL('quality', MD_ENUM.quality.map(x => [x, x || '– keine Angabe –']))), FL('PZN <i>(optional)</i>', I('pzn', 'text', 'inputmode="numeric" maxlength="8"'))) + CHK('irradiated', 'Bestrahlt (Sterilisation)') +
      row(FL('Einfuhr-/Importgenehmigung Nr. <i>(optional)</i>', I('permitNo')), FL('gültig bis', I('permitUntil', 'date'))) + FL('Terpenprofil', I('terpenes')) + FL('Bemerkung', TA('note')) : '<div class="muted small">Für Verpackungsmaterial sind keine Cannabis-Angaben erforderlich.</div>';
    return FT('g1', 'Allgemein', NUMSUM(F.name, F.type, F.uom), g1, true) + FT('g2', 'Lager', NUMSUM(F.reorder !== '' && F.reorder != null ? 'Meldebestand ' + F.reorder : '', F.leadDays !== '' && F.leadDays != null ? F.leadDays + ' Tage' : ''), g2, false) +
      FT('g3', 'Kosten & Buchung', NUMSUM(F.vatGroup, F.postGroup), g3, true) + FT('g4', 'Preise', NUMSUM(F.price !== '' ? 'VK ' + F.price + ' €' : ''), g4, true) + FT('g5', 'Einheiten', NUMSUM(F.uom, (F.units || []).length ? (F.units || []).length + ' alternative' : ''), itemUnitRows(), false) +
      FT('g6', 'Außenhandel & E-Beleg', NUMSUM(uc, F.hsCode, F.origin), g6, false) + (fg ? FT('g7', 'Fertigung (Stückliste je 1 ' + (F.uom || 'Einheit') + ')', (F.bom || []).length + ' Komponenten', gB, true) : '') +
      FT('g8', 'Cannabis / Arzneimittel', NUMSUM(F.btmStatus && F.btmStatus !== MD_ENUM.btm[3] ? F.btmStatus : '', F.strain, F.form), gC, true);
  },
  submit: () => saveItem(F)
};

VIEW.item = id => {
  const it = g('items', id), st = stockOf(id), bs = S.batches.filter(b => b.itemId === id && b.qty > 0), vg = vatGrpOf(it.vatGroup), cat = mdGet('itemCats', it.cat), vend = S.partners.find(p => p.id === it.vendorId), man = S.partners.find(p => p.id === it.manufacturerId);
  const kvs = [['Typ', esc(it.type)], ['Bezeichnung 2', esc(it.name2 || '')], ['Basiseinheit', esc(it.uom + (uneceOf(it.uom) ? ' (UN/ECE ' + uneceOf(it.uom) + ')' : ''))], ['Kategorie', cat ? esc(cat.code + ' · ' + cat.name) : ''], ['GTIN', esc(it.gtin || '')], ['Hersteller', man ? esc(man.name) : ''], ['Lieferant', vend ? esc(vend.name + (it.vendorItemNo ? ' · ' + it.vendorItemNo : '')) : ''],
    ['MwSt.-Gruppe', vg ? esc(vg.code + ' · ' + vg.rate + ' %') : it.vat + ' %'], ['Lagerbuchungsgruppe', esc(it.postGroup || 'Buchungsmatrix')], ['EK-Standard', it.type === 'Fertigerzeugnis' ? '' : nf(it.stdCost, 4)], ['VK', nf(it.price)], ['Fertigungskosten', it.type === 'Fertigerzeugnis' ? nf(it.prodCost) : ''],
    ['Meldebestand / Sicherheit / Max.', NUMSUM(it.reorder, it.safety, it.maxStock) ? [it.reorder, it.safety, it.maxStock].map(x => x === '' || x == null ? '–' : nq(x)).join(' / ') : ''], ['Wiederbeschaffung', it.leadDays !== '' && it.leadDays != null ? it.leadDays + ' Tage' : ''], ['Lagertemperatur', it.storeTempMin !== '' && it.storeTempMin != null || it.storeTempMax !== '' && it.storeTempMax != null ? (it.storeTempMin ?? '') + ' bis ' + (it.storeTempMax ?? '') + ' °C' : ''], ['Zolltarifnr. / Ursprung', NUMSUM(it.hsCode, it.origin)],
    ...(it.type !== 'Verpackung' ? [['BtM-/Rechtsstatus', esc(it.btmStatus || '')], ['Sorte / Form', esc(NUMSUM(it.sorte, mdName('dosageForms', it.form)))], ['THC / CBD (Deklaration)', it.thc + ' / ' + it.cbd + ' %'], ['Spezifikation', (it.thcMin !== '' && it.thcMin != null || it.thcMax !== '' && it.thcMax != null || it.cbdMin !== '' && it.cbdMin != null || it.cbdMax !== '' && it.cbdMax != null) ? 'THC ' + (it.thcMin ?? '') + '–' + (it.thcMax ?? '') + ' % · CBD ' + (it.cbdMin ?? '') + '–' + (it.cbdMax ?? '') + ' %' : ''], ['Anbau / Qualität', esc(NUMSUM(it.growMethod, it.quality, it.irradiated ? 'bestrahlt' : ''))], ['PZN', esc(it.pzn || '')], ['Genehmigung', esc(NUMSUM(it.permitNo, it.permitUntil ? 'bis ' + dt(it.permitUntil) : ''))]] : []),
    ['Bestand frei / Quarantäne', nq(st.free) + ' / ' + nq(st.quar)]].filter(x => x[1] !== '' && x[1] != null);
  const units = (it.units || []).length ? '<h4>Alternative Einheiten</h4>' + tb([['Einheit', r => esc(r.uom + (uneceOf(r.uom) ? ' (' + uneceOf(r.uom) + ')' : ''))], ['Menge je ' + it.uom, r => nq(r.qty), 'r'], ['Einkauf', r => r.purch ? 'ja' : ''], ['Verkauf', r => r.sales ? 'ja' : '']], it.units) : '';
  return { title: it.no + ' · ' + it.name, status: it.blocked ? 'Gesperrt' : 'Freigegeben', audit: [it.no], head: kv(kvs),
    body: (it.bom.length ? '<h4>Stückliste</h4>' + tb([['Komponente', r => esc(itemOf(r.itemId).no + ' ' + itemOf(r.itemId).name)], ['Menge je Einheit', r => nq(r.qty) + ' ' + esc(itemOf(r.itemId).uom), 'r']], it.bom) : '') + units + (bs.length ? '<h4>Chargen mit Bestand</h4>' + tb([['Charge', r => lnk('batch', r.id, r.no)], ['Verfall', r => dt(r.expiry)], ['Menge', r => nq(r.qty), 'r'], ['Status', r => pill(r.status)]], bs) : ''), actions: act('Bearbeiten', `A.form('item','${id}')`, '', 'item.edit') };
};

/* Artikelliste mit Kategorie und GTIN */
PAGES.items = () => listPage('Artikel', btn('+ Artikel', "A.form('item')", '', 'item.edit'), [['Nr.', r => '<span class="nw">' + (typeof thumbOf === 'function' ? thumbOf(r) : '') + '<b>' + esc(r.no) + '</b></span>'], ['Bezeichnung', r => esc(r.name)], ['Typ', r => esc(r.type)], ['Kategorie', r => esc(r.cat || '')], ['ME', r => esc(r.uom)], ['THC / CBD', r => r.type === 'Verpackung' ? '' : r.thc + ' / ' + r.cbd + ' %'], ['EK-Preis', r => r.type === 'Fertigerzeugnis' ? muted('(Fertigung)') : nf(r.stdCost), 'r'], ['VK-Preis', r => nf(r.price), 'r'], ['Frei', r => nq(stockOf(r.id).free), 'r'], ['Quarantäne', r => nq(stockOf(r.id).quar), 'r'], ['Status', r => r.blocked ? pill('Gesperrt') : pill('Freigegeben')]], S.items.slice(), r => vc('item', r.id), r => [r.no, r.name, r.name2, r.searchName, r.type, r.sorte, r.cat, r.gtin, r.pzn, r.vendorItemNo].join(' '));

/* ===================== Partnerkarten (Kunde / Lieferant) ===================== */
const partnerLocked = () => false;
function partnerListRows(key, cols, addLabel, blank) {
  const l = F[key] || (F[key] = []);
  return l.map((x, i) => `<div class="al">${cols.map(c => c.sel ? SEL(key + '.' + i + '.' + c.k, c.sel) : c.chk ? `<label class="chk">${CHK(key + '.' + i + '.' + c.k, c.ph)}</label>` : I(key + '.' + i + '.' + c.k, c.t || 'text', `placeholder="${c.ph}"`)).join('')}<button type="button" class="x" onclick="F.${key}.splice(${i},1);redraw()">✕</button></div>`).join('') + `<button type="button" class="btn sm ghost" onclick="F.${key}.push(${blank});redraw()">+ ${addLabel}</button>`;
}
function bankDefault(i) { (F.banks || []).forEach((b, j) => b.def = j === i); redraw(); }
FORMS.partner = {
  wide: true,
  title: () => (F.kind === 'K' ? 'Lieferantenkarte ' : 'Debitorenkarte ') + (F.id ? F.no || '' : '(neu)'), ok: 'Gespeichert', label: 'Speichern',
  init: (id, kind) => { if (id) { const p = JSON.parse(JSON.stringify(g('partners', id))); p.contacts = p.contacts || []; p.banks = p.banks || []; return p; } const pt = (S.payTerms || []).find(t => t.days === 14 && t.active !== false); return { kind, country: 'DE', terms: 14, payTerm: pt ? pt.code : '', creditLimit: 0, erlaubnisArt: '', contacts: [], banks: [] }; },
  body: () => {
    const D = F.kind === 'D', c = countryOf(F.country), eu = c ? c.eu : false;
    const sc = einvScheme => einvScheme;
    const bankHtml = (F.banks || []).map((b, i) => `<div class="al">${I('banks.' + i + '.name', 'text', 'placeholder="Bank"')}${I('banks.' + i + '.iban', 'text', 'placeholder="IBAN"')}${I('banks.' + i + '.bic', 'text', 'placeholder="BIC"')}<label class="chk"><input type="radio" name="bdef" ${b.def ? 'checked' : ''} onchange="bankDefault(${i})"> Standard</label><button type="button" class="x" onclick="F.banks.splice(${i},1);redraw()">✕</button></div>`).join('') + `<button type="button" class="btn sm ghost" onclick="F.banks.push({name:'',iban:'',bic:'',def:${(F.banks || []).length ? 'false' : 'true'}});redraw()">+ Bankverbindung</button>`;
    const g1 = FL('Name *', I('name')) + row(FL('Name 2', I('name2')), FL('Suchbegriff', I('searchName'))) + row(FL('Straße', I('street')), FL('Adresszusatz', I('street2'))) + row(FL('PLZ', I('zip'), 'sm'), FL('Ort', I('city')), FL('Region / Bundesland', I('region')), FL('Land *', SEL('country', optOf('countries', F.country, false, x => x.code + ' · ' + x.name), 'redraw()'))) +
      row(FL('Telefon', I('phone')), FL('Mobil', I('mobile')), FL('E-Mail', I('email', 'email')), FL('Webseite', I('web', 'url')));
    const g2 = row(FL('USt-IdNr.', I('vatId')), FL('Steuernummer', I('taxNo')), FL('Handelsregister-Nr.', I('regNo'))) + `<div class="muted small">${eu ? 'EU-Land: Steuerfreie innergemeinschaftliche Lieferungen setzen eine gültige USt-IdNr. voraus.' : c ? 'Drittland: Lieferungen werden als Ausfuhr (Kategorie G) ausgewiesen.' : ''}</div>`;
    const g3 = row(FL('Zahlungsbedingung', SEL('payTerm', optOf('payTerms', F.payTerm, true))), FL('Zahlungsform', SEL('payMeans', optOf('payMeans', F.payMeans, true))), D ? FL('Kreditlimit €', I('creditLimit', 'number')) : '') + row(FL('Lieferbedingung (Incoterm)', SEL('shipTerms', optOf('shipTerms', F.shipTerms, true))), FL('Versandart', SEL('shipMethod', optOf('shipMethods', F.shipMethod, true))), F.kind === 'K' ? FL('Lieferzeit (Tage)', I('leadDays', 'number')) : '') + `<div class="muted small">Die Zahlungsform bestimmt den Zahlungsart-Code (UNTDID 4461) auf der E-Rechnung, die Zahlungsbedingung den Text und das Fälligkeitsdatum.</div>`;
    const g4 = bankHtml + `<div class="muted small" style="margin-top:6px">Die Standard-Bankverbindung wird in Zahlungsläufen und auf der E-Rechnung verwendet. IBAN-Prüfsumme wird geprüft.</div>`;
    const g5 = partnerListRows('contacts', [{ k: 'name', ph: 'Name' }, { k: 'func', ph: 'Funktion' }, { k: 'email', ph: 'E-Mail' }, { k: 'phone', ph: 'Telefon' }], 'Ansprechpartner', "{name:'',func:'',email:'',phone:''}");
    const g6 = `<fieldset><legend>Handels-/Empfangsberechtigung</legend>` + row(FL('Art der Erlaubnis', SEL('erlaubnisArt', [['', '– keine Angabe –'], 'BtM-Erlaubnis', 'Großhandelserlaubnis (GDP)', 'Herstellungs-/Einfuhrerlaubnis (GMP)', 'Apothekenbetriebserlaubnis', 'Sonstige'])), FL('Erlaubnisnummer <i>(optional)</i>', I('erlaubnis')), FL('gültig bis <i>(optional)</i>', I('erlaubnisBis', 'date'))) + `<div class="muted small">Die Erlaubnisnummer ist <b>keine Pflichtangabe</b>. Ist ein Ablaufdatum hinterlegt und überschritten, wird der Partner für neue Vorgänge gesperrt. Änderungen an Name, Erlaubnis oder Land erfordern eine erneute Qualifizierung durch die QS.</div></fieldset>` +
      (F.kind === 'K' ? row(FL('Letztes Audit', I('lastAudit', 'date')), FL('Audit-Intervall (Monate)', I('auditMonths', 'number')), FL('Nächstes Audit', `<input disabled value="${esc(dt(partnerNextAudit(F)) || '')}">`)) : '');
    const g7 = (D ? row(FL('Leitweg-ID / Käuferreferenz (BT-10)', I('buyerRef')), FL('Bestellreferenz Pflicht', CHK('orderRefRequired', 'ja'))) : '') + row(FL('Format', SEL('einvFormat', [['', '– Standard –'], ...EINV_FORMATS.map(f => [f.id, f.name])])), FL('Versandweg', SEL('einvTransport', [['', '– Standard –'], ['download', 'Download'], ['mail-pdf', 'E-Mail (PDF)'], ['mail-xml', 'E-Mail (XML)'], ['mail-xml-pdf', 'E-Mail (XML + PDF)']])), FL('Empfänger-E-Mail für E-Rechnung', I('einvEmail', 'email'))) +
      row(FL('Adress-Schema der elektronischen Adresse', SEL('endpointScheme', optOf('einvSchemes', F.endpointScheme, true))), FL('Elektronische Adresse (BT-49)', I('endpointId')));
    return FT('p1', 'Allgemein', NUMSUM(F.name, F.city, F.country), g1, true) + FT('p2', 'Steuern', NUMSUM(F.vatId, F.taxNo), g2, true) + FT('p3', 'Zahlung & Lieferung', NUMSUM(F.payTerm, F.payMeans, F.shipTerms), g3, true) + FT('p4', 'Bankverbindungen', (F.banks || []).length + ' Bank(en)', g4, false) + FT('p5', 'Ansprechpartner', (F.contacts || []).length + ' Person(en)', g5, false) + FT('p6', 'Erlaubnisse & Qualität', NUMSUM(F.erlaubnisArt, F.erlaubnis), g6, true) + (F.kind === 'D' || true ? FT('p7', 'E-Rechnung', NUMSUM(F.einvFormat, F.endpointScheme), g7, false) : '');
  },
  submit: () => { F.iban = ''; F.bic = ''; return savePartner(F); }
};
const _vp = VIEW.partner;
VIEW.partner = id => {
  const v = _vp(id), p = g('partners', id), add = [['Land', esc(NUMSUM(p.country, mdName('countries', p.country)))], ['Zahlungsbedingung', esc(p.payTerm ? NUMSUM(p.payTerm, mdName('payTerms', p.payTerm)) : '')], ['Zahlungsform', esc(NUMSUM(p.payMeans, mdName('payMeans', p.payMeans)))], ['Lieferbedingung / Versandart', esc(NUMSUM(p.shipTerms, p.shipMethod))], ['Telefon / Mobil', esc(NUMSUM(p.phone, p.mobile))], ['Webseite', esc(p.web || '')], ['Adress-Schema', esc(p.endpointScheme || '')], ['Nächstes Audit', partnerNextAudit(p) ? dt(partnerNextAudit(p)) : '']].filter(x => x[1]);
  const extra = ((p.banks || []).length ? '<h4>Bankverbindungen</h4>' + tb([['Bank', r => esc(r.name)], ['IBAN', r => esc(r.iban)], ['BIC', r => esc(r.bic)], ['Standard', r => r.def ? 'ja' : '']], p.banks) : '') + ((p.contacts || []).length ? '<h4>Ansprechpartner</h4>' + tb([['Name', r => esc(r.name)], ['Funktion', r => esc(r.func)], ['E-Mail', r => esc(r.email)], ['Telefon', r => esc(r.phone)]], p.contacts) : '');
  return Object.assign(v, { head: v.head + kv(add), body: (v.body || '') + extra });
};

/* ===================== Menü, Rechte, Rapid Start ===================== */
(function () { const grp = NAV.find(n => n[0] === 'Stammdaten'); if (grp && !grp[1].some(x => x[0] === 'mdtables')) grp[1].push(['mdtables', 'Tabellen (Einheiten, Länder …)', '▧']); PAGEPERM.mdtables = 'view.stamm'; })();
