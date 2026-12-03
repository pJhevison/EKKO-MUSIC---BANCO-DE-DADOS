import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:8080/api';

export const options = {
  scenarios: {
    rnf01: { executor: 'constant-vus', vus: Number(__ENV.VUS || 50), duration: __ENV.DURACAO || '10m' },
  },
  thresholds: {
    'http_req_duration{rota:Q1_historico}': ['p(95)<2000'],
    'http_req_duration{rota:Q5_catalogo}': ['p(95)<2000'],
    'http_req_duration{rota:Q2_recomendacao}': ['p(95)<3000'],
    'http_req_duration{rota:busca}': ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  const json = { headers: { 'Content-Type': 'application/json' } };
  const entrar = (email, senha) => {
    const r = http.post(`${BASE}/auth/login`, JSON.stringify({ email, senha }), json);
    return r.status === 200 || r.status === 201 ? r.json('token') : null;
  };
  const tokens = [];
  const ouvinte = entrar('ouvinte@ekko.com', 'Ekko@2026');
  if (ouvinte) tokens.push(ouvinte);
  const admin = entrar('admin@ekko.com', 'Ekko@2026');
  if (admin) {
    const lista = http.get(`${BASE}/admin/usuarios?busca=carga-&carga=true`, { headers: { Authorization: `Bearer ${admin}` } });
    const cargas = lista.status === 200 ? (lista.json('itens') || []).filter((u) => u.carga && u.maior).slice(0, 8) : [];
    for (const u of cargas) { const t = entrar(u.email, 'Carga@2026'); if (t) tokens.push(t); }
  }
  if (!tokens.length) throw new Error('Não foi possível entrar com nenhum usuário.');
  const musicas = http.get(`${BASE}/musicas/novidades?limite=100`, { headers: { Authorization: `Bearer ${tokens[0]}` } }).json().map((m) => m.id);
  if (!musicas.length) throw new Error('Catálogo vazio: importe músicas antes do teste.');
  console.log(`Usuários usados no teste: ${tokens.length} (ouvinte e usuários adultos da carga sintética).`);
  return { tokens, musicas };
}

export default function (d) {
  const token = d.tokens[(__VU - 1) % d.tokens.length];
  const h = (rota) => ({ headers: { Authorization: `Bearer ${token}` }, tags: { rota } });
  const m = d.musicas[Math.floor(Math.random() * d.musicas.length)];
  check(http.get(`${BASE}/eu/historico`, h('Q1_historico')), { 'Q1 200': (r) => r.status === 200 });
  check(http.get(`${BASE}/musicas/${m}`, h('Q5_catalogo')), { 'Q5 200': (r) => r.status === 200 });
  check(http.get(`${BASE}/musicas/${m}/tambem-ouviram`, h('Q2_recomendacao')), { 'Q2 200': (r) => r.status === 200 });
  check(http.get(`${BASE}/busca?q=amor`, h('busca')), { 'busca 200': (r) => r.status === 200 });
  sleep(1);
}
