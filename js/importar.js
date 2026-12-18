// Leitura e validação do ficheiro semanal (funções puras + carregamento das bibliotecas por CDN)
const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
const PAPA_URL = 'https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js';
const ZONAS = ['matola', 'maputo'];

export const MODELO_CSV = '\ufeffID;Name;Entrada;Actividade;Vendas;Media;Visita;Supervisor;Tipo Agente\r\n';

export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// "Matola 1", "matola  01", "MATOLA-01" -> "matola 1"
export function normNome(s) {
  return norm(s).replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .map(t => /^\d+$/.test(t) ? String(parseInt(t, 10)) : t).join(' ');
}

// null = vazio, NaN = inválido
export function parseNum(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  let s = String(v).replace(/[\s\u00a0]/g, '');
  if (s === '') return null;
  if (!/^-?[\d.,]+$/.test(s)) return NaN;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (p >= 0 && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const iso = (y, m, d) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 1990 || y > 2100) return false;
  return dt.toISOString().slice(0, 10);
};
// null = vazio, false = inválida, string ISO = válida
export function parseData(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return false;                         // número de série do Excel
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? iso(+m[1], +m[2], +m[3]) : false;
}

const ALIAS = { id: 'id', name: 'nome', nome: 'nome', entrada: 'entrada', actividade: 'actividade', atividade: 'actividade',
  vendas: 'vendas', media: 'media', visita: 'visita', supervisor: 'supervisor',
  'tipo agente': 'tipo', tipoagente: 'tipo' };
const chave = h => ALIAS[norm(h).replace(/[_\s]+/g, ' ')];

const scripts = {};
function carregar(url) {
  return scripts[url] ??= new Promise((ok, mau) => {
    const s = document.createElement('script'); s.src = url; s.onload = ok;
    s.onerror = () => { delete scripts[url]; mau(new Error('Não foi possível carregar a biblioteca de leitura de ficheiros. Verifica a internet.')); };
    document.head.appendChild(s);
  });
}

// Devolve { linhas: [{linha, d:{id,nome,...}}], ignoradas:[cabeçalhos não usados] }
export async function lerFicheiro(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const buf = await file.arrayBuffer();
  let grelha;
  if (ext === 'xlsx' || ext === 'xls') {
    await carregar(XLSX_URL);
    const wb = window.XLSX.read(buf, { type: 'array' });
    grelha = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true, blankrows: true });
  } else if (ext === 'csv' || ext === 'txt') {
    await carregar(PAPA_URL);
    let txt = new TextDecoder('utf-8').decode(buf);
    if (txt.includes('\ufffd')) txt = new TextDecoder('windows-1252').decode(buf);
    grelha = window.Papa.parse(txt.replace(/^\ufeff/, ''), { skipEmptyLines: false }).data;
  } else throw new Error('Formato não suportado. Usa um ficheiro CSV ou XLSX.');

  let h = -1, mapa = {};
  for (let i = 0; i < Math.min(grelha.length, 10); i++) {
    const m = {}; (grelha[i] || []).forEach((c, j) => { const k = chave(c); if (k && !(k in m)) m[k] = j; });
    if ('id' in m && 'supervisor' in m) { h = i; mapa = m; break; }
  }
  if (h < 0) throw new Error('Não encontrei os cabeçalhos. A primeira linha deve ter, pelo menos, as colunas ID e Supervisor (usa o modelo).');
  const usadas = new Set(Object.values(mapa));
  const ignoradas = (grelha[h] || []).filter((c, j) => String(c).trim() && !usadas.has(j)).map(String);
  const linhas = [];
  for (let i = h + 1; i < grelha.length; i++) {
    const r = grelha[i] || [];
    if (r.every(c => String(c ?? '').trim() === '')) continue;
    const d = {}; for (const k in mapa) d[k] = r[mapa[k]];
    linhas.push({ linha: i + 1, d });
  }
  if (!linhas.length) throw new Error('O ficheiro não tem linhas de dados.');
  return { linhas, ignoradas };
}

// ctx: { mapa: Map(normNome -> [perfis]), zonaChefe: 'Matola'|'Maputo'|null (null = admin) }
export function validar(linhas, ctx) {
  const vistos = new Map();
  linhas.forEach(({ linha, d }) => { const k = String(d.id ?? '').trim(); if (k) vistos.set(k, [...(vistos.get(k) || []), linha]); });
  return linhas.map(({ linha, d }) => {
    const erros = [], r = { linha };
    const idTxt = String(d.id ?? '').trim();
    const id = /^\d+(\.0+)?$/.test(idTxt) ? parseInt(idTxt, 10) : NaN;
    if (!Number.isSafeInteger(id) || id <= 0) erros.push('ID inválido');
    else if (vistos.get(idTxt).length > 1) erros.push(`ID repetido no ficheiro (linhas ${vistos.get(idTxt).join(', ')})`);
    r.id = id;
    r.nome = String(d.nome ?? '').trim(); if (!r.nome) erros.push('Nome em falta');
    r.tipo = String(d.tipo ?? '').trim() || null;

    const ent = parseData(d.entrada); if (ent === false) erros.push('Data de entrada inválida'); r.entrada = ent || null;
    const vis = parseData(d.visita);  if (vis === false) erros.push('Data de visita inválida');  r.visita = vis || null;

    const act = parseNum(d.actividade);
    if (Number.isNaN(act) || (act !== null && (act < 0 || !Number.isInteger(act) || act > 2e9))) erros.push('Actividade deve ser um número inteiro');
    r.actividade = Number.isNaN(act) ? null : act;
    const ven = parseNum(d.vendas);
    if (Number.isNaN(ven) || (ven !== null && (ven < 0 || ven >= 1e12))) erros.push('Vendas inválidas');
    r.vendas = Number.isNaN(ven) ? null : ven;
    const med = parseNum(d.media);
    if (Number.isNaN(med) || (med !== null && (med < 0 || med >= 1e10))) erros.push('Média inválida');
    r.media = Number.isNaN(med) ? null : med;

    const sTxt = String(d.supervisor ?? '').trim(); r.supervisor = sTxt;
    if (!sTxt) erros.push('Supervisor em falta');
    else {
      const k = normNome(sTxt), lista = ctx.mapa.get(k);
      if (!lista) {
        const outra = ctx.zonaChefe && ZONAS.some(z => k.startsWith(z) && z !== norm(ctx.zonaChefe));
        erros.push(outra ? `Supervisor "${sTxt}" é de outra zona` : `Supervisor "${sTxt}" não encontrado`);
      } else if (lista.length > 1) erros.push(`Supervisor "${sTxt}" é ambíguo`);
      else if (!lista[0].activo) erros.push(`Supervisor "${sTxt}" está desactivado`);
      else r.sup = lista[0];
    }
    r.erros = erros;
    return r;
  });
}
