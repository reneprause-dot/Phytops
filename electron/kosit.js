'use strict';
/* Aufruf des KoSIT-Validators (Java) und Auswertung des VARL-Berichts. Ohne Electron-Abhängigkeit, daher einzeln testbar. */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
function findFile(dir, name, depth) { try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isFile() && e.name === name) return path.join(dir, e.name); if (depth > 0) for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) { const r = findFile(path.join(dir, e.name), name, depth - 1); if (r) return r; } } catch (x) { } return null; }
function koInfo(dir) {
  const jar = path.join(dir, 'validator.jar'), sc = findFile(path.join(dir, 'config'), 'scenarios.xml', 2);
  const jre = [path.join(dir, 'jre', 'bin', 'java.exe'), path.join(dir, 'jre', 'bin', 'java')].find(x => fs.existsSync(x));
  return { jar: fs.existsSync(jar) ? jar : null, scenarios: sc, java: jre || 'java', bundledJre: !!jre };
}
const unxml = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function parseReport(xml) {
  const valid = (/<rep:report[^>]*\svalid="(\w+)"/.exec(xml) || [])[1] === 'true', accepted = /<rep:accept>/.test(xml), noScenario = /<rep:noScenarioMatched/.test(xml);
  const scenario = unxml(((/<s:scenario><s:name>([^<]*)<\/s:name>/.exec(xml)) || [])[1] || '');
  const messages = []; xml.replace(/<rep:message ([^>]*)>([^<]*)<\/rep:message>/g, (m, a, t) => { const lv = (/level="(\w+)"/.exec(a) || [])[1] || 'info', code = (/^\s*\[([^\]]+)\]/.exec(unxml(t)) || [])[1] || ''; messages.push({ level: lv, text: unxml(t).trim(), code }); return ''; });
  return { valid, accepted, noScenario, scenario, messages };
}
function validate(dir, name, bytes, timeout) {
  const i = koInfo(dir); if (!i.jar || !i.scenarios) return Promise.resolve({ available: false, ok: false, output: 'KoSIT-Validator ist in dieser Installation nicht enthalten.' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kosit-')), file = path.join(tmp, String(name).replace(/[^\w.\-]/g, '_') || 'rechnung.xml'), out = path.join(tmp, 'out');
  fs.mkdirSync(out); fs.writeFileSync(file, bytes);
  return new Promise(res => {
    cp.execFile(i.java, ['-jar', i.jar, '-s', i.scenarios, '-r', path.dirname(i.scenarios), '-o', out, '-h', file], { timeout: timeout || 120000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (err, so, se) => {
      const files = fs.existsSync(out) ? fs.readdirSync(out) : [], x = files.find(f => f.endsWith('-report.xml')), h = files.find(f => f.endsWith('.html'));
      let rep = null; if (x) { try { rep = parseReport(fs.readFileSync(path.join(out, x), 'utf8')); } catch (e) { } }
      const ran = !!rep; const launchFail = err && !ran;
      res({ available: true, ran, ok: ran ? rep.valid && rep.accepted : false, code: err ? (err.code == null ? -1 : err.code) : 0, scenario: rep ? rep.scenario : '', noScenario: rep ? rep.noScenario : false, messages: rep ? rep.messages : [], report: h ? path.join(out, h) : '', output: launchFail ? ('Validator konnte nicht gestartet werden: ' + (se || err.message)).slice(0, 2000) : '' });
    });
  });
}
module.exports = { validate, koInfo, parseReport };
