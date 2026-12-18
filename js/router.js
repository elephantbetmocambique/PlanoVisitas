const rotas = [];
let guarda = null;

export const definirGuarda = f => { guarda = f; };
export const rota = (padrao, fn) =>
  rotas.push({ re: new RegExp('^' + padrao.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });
export const ir = h => { location.hash = h; };

export function parse() {
  const raw = location.hash.slice(1) || '/agentes';
  const [path, qs = ''] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs)) };
}

export async function resolver() {
  if (guarda && !(await guarda())) return;
  const { path, query } = parse();
  for (const r of rotas) {
    const m = path.match(r.re);
    if (m) return r.fn({ ...m.groups, query });
  }
  ir('#/agentes');
}

export function iniciar() { addEventListener('hashchange', resolver); resolver(); }
