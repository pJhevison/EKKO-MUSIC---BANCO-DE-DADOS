import { randomUUID } from 'node:crypto';
import neo4j from 'neo4j-driver';

const BASE = process.env.BASE_URL || 'http://localhost:3000/api';
const DURACAO_S = Number(process.env.DURACAO_S) || 60;
const CONCORRENCIA = Number(process.env.CONCORRENCIA) || 50;
const RECALCULAR = ['1', 'sim', 'true'].includes(String(process.env.RECALCULAR ?? '').toLowerCase());

const driver = neo4j.driver(
  process.env.NEO4J_URI || 'bolt://localhost:7687',
  neo4j.auth.basic(process.env.NEO4J_USER || 'neo4j', process.env.NEO4J_PASSWORD || 'ekkomusic2026'),
);

const num = (v) => (neo4j.isInt(v) ? v.toNumber() : v);
async function cypher(q, p = {}) {
  const s = driver.session();
  try {
    const r = await s.run(q, p);
    return r.records.map((x) => Object.fromEntries(x.keys.map((k) => [k, num(x.get(k))])));
  } finally { await s.close(); }
}

async function chamar(caminho, { token, metodo, corpo } = {}) {
  const inicio = performance.now();
  const r = await fetch(BASE + caminho, {
    method: metodo ?? (corpo ? 'POST' : 'GET'),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const ms = performance.now() - inicio;
  let dados = null;
  if (r.status !== 204) { const t = await r.text(); try { dados = t ? JSON.parse(t) : null; } catch { dados = t; } }
  return { status: r.status, dados, ms };
}
const login = async (email, senha) => {
  const r = await chamar('/auth/login', { corpo: { email, senha } });
  return r.status === 200 || r.status === 201 ? r.dados : null;
};
const percentil = (xs, p) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const HOJE = `date({timezone: 'America/Manaus'})`;

async function principal() {
  console.log(`\nVazão de registro de reproduções em ${BASE}`);
  console.log(`${CONCORRENCIA} envios simultâneos durante ${DURACAO_S} s${RECALCULAR ? ', com recálculo dos contadores no meio do teste' : ''}\n`);

  const admin = await login('admin@ekko.com', 'Ekko@2026');
  if (!admin) throw new Error('Não foi possível entrar como administrador.');
  const usuarios = [];
  const ouvinte = await login('ouvinte@ekko.com', 'Ekko@2026');
  if (ouvinte) usuarios.push({ id: ouvinte.usuario.id, token: ouvinte.token });
  const lista = await chamar('/admin/usuarios?busca=carga-&carga=true', { token: admin.token });
  for (const u of (lista.dados?.itens ?? []).filter((x) => x.carga && x.maior).slice(0, 8)) {
    const l = await login(u.email, 'Carga@2026');
    if (l) usuarios.push({ id: l.usuario.id, token: l.token });
  }
  if (!usuarios.length) throw new Error('Nenhum usuário disponível para o teste.');

  const minimo = (await chamar('/config')).dados?.minimoSegundos ?? 30;
  const catalogo = (await chamar('/musicas/novidades?limite=100', { token: usuarios[0].token })).dados ?? [];
  const musicas = catalogo.filter((m) => m.duracaoSeg >= minimo).map((m) => m.id);
  if (!musicas.length) throw new Error('Catálogo vazio: importe músicas antes do teste.');

  const artistasPorMusica = new Map((await cypher(
    'MATCH (m:Musica)-[:INTERPRETADA_POR]->(a:Artista) WHERE m.id IN $ids RETURN m.id AS id, collect(DISTINCT a.id) AS artistas',
    { ids: musicas },
  )).map((r) => [r.id, r.artistas]));
  const artistas = [...new Set([...artistasPorMusica.values()].flat())];
  const ids = usuarios.map((u) => u.id);

  const lerEstado = async () => {
    const [d] = await cypher(`RETURN toString(${HOJE}) AS dia`);
    const stats = new Map((await cypher(
      `MATCH (a:Artista)-[:TEM_ESTATISTICA]->(s:EstatisticaDiaria) WHERE a.id IN $artistas AND s.data = ${HOJE} RETURN a.id AS id, s.reproducoes AS n`,
      { artistas },
    )).map((r) => [r.id, r.n]));
    const [e] = await cypher(
      'MATCH (u:Usuario)-[e:ESCUTA]->(m:Musica) WHERE u.id IN $ids AND m.id IN $musicas RETURN coalesce(sum(e.total), 0) AS total',
      { ids, musicas },
    );
    const [o] = await cypher(
      'MATCH (u:Usuario)-[o:OUVIU]->(m:Musica) WHERE u.id IN $ids AND m.id IN $musicas RETURN count(o) AS total',
      { ids, musicas },
    );
    return { dia: d.dia, stats, escuta: e.total, ouviu: o.total };
  };

  const antes = await lerEstado();
  console.log(`Usuários no teste: ${usuarios.length}. Músicas sorteadas entre ${musicas.length}. Tempo mínimo ativo: ${minimo} s.`);

  const registrados = [];
  const esperadoPorArtista = new Map();
  const tempos = [];
  const status = {};
  let recalculo = null;
  const inicio = Date.now();
  const fim = inicio + DURACAO_S * 1000;
  if (RECALCULAR) {
    setTimeout(async () => {
      const r = await chamar('/admin/dados/recalcular', { token: admin.token, corpo: {} });
      recalculo = { iniciadoAposS: ((Date.now() - inicio) / 1000).toFixed(1), status: r.status };
    }, (DURACAO_S * 1000) / 2);
  }

  const trabalhador = async () => {
    while (Date.now() < fim) {
      const u = usuarios[Math.floor(Math.random() * usuarios.length)];
      const m = musicas[Math.floor(Math.random() * musicas.length)];
      const eventoId = randomUUID();
      try {
        const r = await chamar('/reproducoes', { token: u.token, corpo: { eventoId, musicaId: m, segundos: minimo } });
        tempos.push(r.ms);
        status[r.status] = (status[r.status] ?? 0) + 1;
        if (r.status === 201) {
          registrados.push(eventoId);
          for (const a of artistasPorMusica.get(m) ?? []) esperadoPorArtista.set(a, (esperadoPorArtista.get(a) ?? 0) + 1);
        }
      } catch {
        status.erroDeRede = (status.erroDeRede ?? 0) + 1;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCORRENCIA }, trabalhador));
  const segundos = (Date.now() - inicio) / 1000;

  if (RECALCULAR) {
    for (let i = 0; i < 1200; i++) {
      const t = (await chamar('/admin/dados', { token: admin.token })).dados?.tarefa;
      if (t && !t.executando) { if (recalculo) recalculo.erro = t.erro ?? null; break; }
      await esperar(500);
    }
  }

  const amostra = registrados.slice(0, 200);
  const reenvios = await Promise.all(amostra.map((eventoId) => chamar('/reproducoes', {
    token: usuarios[0].token, corpo: { eventoId, musicaId: musicas[0], segundos: minimo },
  })));
  const reenviosDuplicados = reenvios.filter((r) => r.status === 200 && r.dados?.status === 'duplicado').length;

  let noBanco = 0;
  for (let i = 0; i < registrados.length; i += 5000) {
    const [r] = await cypher('UNWIND $ids AS id MATCH ()-[o:OUVIU {id: id}]->() RETURN count(o) AS n', { ids: registrados.slice(i, i + 5000) });
    noBanco += r.n;
  }
  const depois = await lerEstado();

  let artistasCertos = 0;
  const divergentes = [];
  for (const a of artistas) {
    const delta = (depois.stats.get(a) ?? 0) - (antes.stats.get(a) ?? 0);
    const esperado = esperadoPorArtista.get(a) ?? 0;
    if (delta === esperado) artistasCertos++; else divergentes.push(`${a}: esperado +${esperado}, gravado +${delta}`);
  }

  const verificacoes = [
    ['Cada reprodução aceita (201) existe como OUVIU no Neo4j', noBanco === registrados.length, `${noBanco} de ${registrados.length}`],
    ['Total de OUVIU desses usuários e músicas cresceu exatamente o número aceito', depois.ouviu - antes.ouviu === registrados.length, `+${depois.ouviu - antes.ouviu}`],
    ['Soma dos contadores ESCUTA cresceu exatamente o número aceito', depois.escuta - antes.escuta === registrados.length, `+${depois.escuta - antes.escuta}`],
    ['EstatisticaDiaria de hoje: cada artista recebeu exatamente uma unidade por reprodução', antes.dia === depois.dia && divergentes.length === 0, antes.dia !== depois.dia ? 'o dia mudou durante o teste; repita' : `${artistasCertos} de ${artistas.length} artistas corretos`],
    ['Reenvio de eventos já aceitos não conta de novo', reenviosDuplicados === amostra.length, `${reenviosDuplicados} de ${amostra.length} reconhecidos como duplicados`],
  ];
  if (RECALCULAR) verificacoes.push(['Recálculo executado durante o teste sem erro', !!recalculo && recalculo.status === 201 && !recalculo.erro, recalculo ? `iniciado aos ${recalculo.iniciadoAposS} s, status ${recalculo.status}${recalculo.erro ? `, erro: ${recalculo.erro}` : ''}` : 'não iniciou']);

  console.log('\nResultado');
  console.log(`  Duração efetiva ............ ${segundos.toFixed(1)} s`);
  console.log(`  Envios ..................... ${tempos.length}`);
  console.log(`  Respostas .................. ${Object.entries(status).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
  console.log(`  Reproduções registradas .... ${registrados.length}`);
  console.log(`  Vazão ...................... ${(registrados.length / segundos).toFixed(1)} reproduções registradas por segundo`);
  console.log(`  Tempo de resposta .......... p50 ${percentil(tempos, 50).toFixed(0)} ms, p95 ${percentil(tempos, 95).toFixed(0)} ms, p99 ${percentil(tempos, 99).toFixed(0)} ms`);
  console.log('\nConferência no Neo4j');
  for (const [nome, passou, detalhe] of verificacoes) console.log(`  ${passou ? 'OK   ' : 'FALHA'}  ${nome} — ${detalhe}`);
  if (divergentes.length) console.log('  Divergências:\n' + divergentes.slice(0, 10).map((d) => `    - ${d}`).join('\n'));
  console.log('\nObservação: rode sem outras pessoas usando o sistema, para que a conferência dos contadores não inclua reproduções de fora do teste.\n');
  return verificacoes.every(([, passou]) => passou) && registrados.length > 0;
}

principal()
  .then((ok) => { process.exitCode = ok ? 0 : 1; })
  .catch((e) => { console.error(`\nFalha: ${e.message}\n`); process.exitCode = 1; })
  .finally(() => driver.close());
