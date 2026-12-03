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
  const r = http.post(`${BASE}/auth/login`, JSON.stringify({ email: 'ouvinte@ekko.com', senha: 'Ekko@2026' }), { headers: { 'Content-Type': 'application/json' } });
  const token = r.json('token');
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const musicas = http.get(`${BASE}/musicas/novidades?limite=100`, h).json().map((m) => m.id);
  if (!musicas.length) throw new Error('Catálogo vazio: importe músicas antes do teste.');
  return { token, musicas };
}

export default function (d) {
  const h = (rota) => ({ headers: { Authorization: `Bearer ${d.token}` }, tags: { rota } });
  const m = d.musicas[Math.floor(Math.random() * d.musicas.length)];
  check(http.get(`${BASE}/eu/historico`, h('Q1_historico')), { 'Q1 200': (r) => r.status === 200 });
  check(http.get(`${BASE}/musicas/${m}`, h('Q5_catalogo')), { 'Q5 200': (r) => r.status === 200 });
  check(http.get(`${BASE}/musicas/${m}/tambem-ouviram`, h('Q2_recomendacao')), { 'Q2 200': (r) => r.status === 200 });
  check(http.get(`${BASE}/busca?q=amor`, h('busca')), { 'busca 200': (r) => r.status === 200 });
  sleep(1);
}
