'use strict';
/* Phytops ERP – Belegarchiv (ab Version 1.10.0)
   Wie in Microsoft Dynamics BC: Die Listen „Bestellungen“, „Wareneingänge“ … zeigen nur OFFENE Belege.
   Gebuchte bzw. abgeschlossene Belege liegen je Belegart in einem eigenen Archivbereich (Navigation „Belegarchiv“).
   Es wird nichts kopiert oder verschoben – die Zuordnung ergibt sich aus dem Belegstatus (arch(kind, beleg)). */
const ARCH_KINDS = [
  ['po', 'Bestellungen', 'Archivierte Bestellungen'], ['gr', 'Wareneingänge', 'Gebuchte Wareneingänge'], ['pi', 'Eingangsrechnungen', 'Gebuchte Eingangsrechnungen'],
  ['so', 'Kundenaufträge', 'Archivierte Kundenaufträge'], ['dn', 'Lieferungen', 'Gebuchte Lieferungen'], ['si', 'Ausgangsrechnungen', 'Gebuchte Ausgangsrechnungen'],
  ['cn', 'Gutschriften / Storno', 'Gebuchte Gutschriften / Storno'], ['ret', 'Retouren', 'Gebuchte Retouren'], ['mo', 'Fertigungsaufträge', 'Abgeschlossene Fertigungsaufträge']
];
const archMode = () => (S.settings && S.settings.archiveMode) === 'done' ? 'done' : 'posted';
const isPaid = d => (d.gross || 0) - (d.paid || 0) < 0.005;
/* true = Beleg gehört ins Archiv */
function arch(kind, r) {
  const done = archMode() === 'done'; if (r.status === 'Storniert') return true;
  switch (kind) {
    case 'po': return poProgress(r) === 'Abgeschlossen';
    case 'so': return soProgress(r) === 'Abgeschlossen';
    case 'mo': return ['Gebucht', 'Abgeschlossen'].includes(r.status);
    case 'gr': { if (!done) return true; const p = S.po.find(x => x.id === r.poId); return !p || poProgress(p) === 'Abgeschlossen'; }
    case 'dn': { if (!done) return true; const o = S.so.find(x => x.id === r.soId); return !o || soProgress(o) === 'Abgeschlossen'; }
    case 'pi': return r.status === 'Gebucht' && (!done || isPaid(r));
    case 'si': return r.status ? (r.status === 'Gebucht' && (!done || isPaid(r))) : (!done || isPaid(r));
    default: return true; /* cn, ret: mit der Buchung erledigt */
  }
}
const archCount = kind => (S[kind] || []).filter(r => arch(kind, r)).length;
const archPage = (kind, archived) => {
  const base = ARCH_BASE[kind], t = ARCH_KINDS.find(k => k[0] === kind), n = archCount(kind);
  const o = LISTMOD; LISTMOD = archived
    ? { keep: r => arch(kind, r), title: t[2], noActions: true, extra: '<div class="muted" style="margin-bottom:8px">Archiv – nur Anzeige. Hier liegen erledigte/gebuchte Belege (Regel: ' + (archMode() === 'done' ? 'erst nach vollständiger Folgebearbeitung' : 'sofort nach Buchung bzw. bei Abschluss') + '). Offene Belege: Navigation „' + t[1] + '“.</div>' }
    : { keep: r => !arch(kind, r), extra: n ? '<div class="muted" style="margin-bottom:8px">' + n + ' erledigte Belege im Archiv: <a href="#" onclick="go(\'' + kind + '_arch\');return false">Belegarchiv „' + t[2] + '“ öffnen</a></div>' : '' };
  try { return base(); } finally { LISTMOD = o; }
};
const ARCH_BASE = {};
ARCH_KINDS.forEach(([k]) => { ARCH_BASE[k] = PAGES[k]; PAGES[k] = () => archPage(k, false); PAGES[k + '_arch'] = () => archPage(k, true); });
(function () {
  const items = ARCH_KINDS.map(([k, , t]) => [k + '_arch', t, '▣']); const i = NAV.findIndex(g => g[0] === 'Finanzen'); NAV.splice(i < 0 ? NAV.length : i, 0, ['Belegarchiv', items]);
  ARCH_KINDS.forEach(([k]) => { if (PAGEPERM[k]) PAGEPERM[k + '_arch'] = PAGEPERM[k]; else if (k === 'si' || k === 'dn' || k === 'so' || k === 'mo') PAGEPERM[k + '_arch'] = PAGEPERM[k]; });
})();
Object.assign(A, { setArchiveMode(m) { try { setArchiveMode(m); redraw(); toast('Archivregel gespeichert'); } catch (e) { toast(e.message, 'err'); } } });
