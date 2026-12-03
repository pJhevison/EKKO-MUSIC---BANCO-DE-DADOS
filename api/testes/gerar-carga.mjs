import neo4j from 'neo4j-driver';

const BASE = process.env.BASE_URL || 'http://localhost:3000/api';
const USUARIOS = Number(process.env.USUARIOS) || 1000;
const REPRODUCOES = Number(process.env.REPRODUCOES) || 100000;

const driver = neo4j.driver(
  process.env.NEO4J_URI || 'bolt://localhost:7687',
  neo4j.auth.basic(process.env.NEO4J_USER || 'neo4j', process.env.NEO4J_PASSWORD || 'ekkomusic2026'),
);

async function chamar(caminho, { token, corpo } = {}) {
  const r = await fetch(BASE + caminho, {
    method: corpo ? 'POST' : 'GET',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const t = await r.text();
  let dados = null; try { dados = t ? JSON.parse(t) : null; } catch { dados = t; }
  return { status: r.status, dados };
}

async function principal() {
  console.log(`\nGerando a base de teste: ${USUARIOS} usuários e ${REPRODUCOES} reproduções (OUVIU) em ${BASE}\n`);
  const login = await chamar('/auth/login', { corpo: { email: 'admin@ekko.com', senha: 'Ekko@2026' } });
  const token = login.dados?.token;
  if (!token) throw new Error('Não foi possível entrar como administrador.');

  const inicio = await chamar('/admin/dados/carga', { token, corpo: { usuarios: USUARIOS, reproducoes: REPRODUCOES } });
  if (inicio.status >= 400) throw new Error(inicio.dados?.mensagem ?? `Erro ${inicio.status}`);

  let ultimo = '';
  let tarefa;
  for (;;) {
    await new Promise((r) => setTimeout(r, 2000));
    tarefa = (await chamar('/admin/dados', { token })).dados?.tarefa;
    if (tarefa?.progresso && tarefa.progresso !== ultimo) { console.log(`  ${tarefa.progresso}`); ultimo = tarefa.progresso; }
    if (tarefa && !tarefa.executando) break;
  }
  if (tarefa.erro) throw new Error(tarefa.erro);
  const lote = tarefa.resultado?.lote;

  const s = driver.session();
  try {
    const r = await s.run(
      `MATCH (u:Usuario {cargaLote: $lote})
       WITH u, COUNT { (u)-[o:OUVIU]->(:Musica) WHERE o.origem = 'carga' } AS ouviu
       RETURN count(u) AS usuarios, sum(ouviu) AS reproducoes`,
      { lote },
    );
    const usuarios = r.records[0].get('usuarios').toNumber();
    const reproducoes = r.records[0].get('reproducoes').toNumber();
    const [total] = (await s.run(`
      CALL { MATCH (u:Usuario) RETURN count(u) AS usuariosNoBanco }
      CALL { MATCH ()-[o:OUVIU]->() RETURN count(o) AS ouviuNoBanco }
      RETURN usuariosNoBanco, ouviuNoBanco`)).records;
    console.log('\nConferência direta no Neo4j');
    console.log(`  ${usuarios === USUARIOS ? 'OK   ' : 'FALHA'}  Usuários de teste gravados neste lote: ${usuarios} de ${USUARIOS}`);
    console.log(`  ${reproducoes === REPRODUCOES ? 'OK   ' : 'FALHA'}  Reproduções (OUVIU) gravadas para esses usuários: ${reproducoes} de ${REPRODUCOES}`);
    console.log(`  Total no banco agora: ${total.get('usuariosNoBanco').toNumber()} usuários e ${total.get('ouviuNoBanco').toNumber()} relacionamentos OUVIU (inclui contas reais e de demonstração).`);
    console.log('\nPróximo passo: testes\\carga.bat (50 acessos simultâneos por 10 minutos).\n');
    return usuarios === USUARIOS && reproducoes === REPRODUCOES;
  } finally { await s.close(); }
}

principal()
  .then((ok) => { process.exitCode = ok ? 0 : 1; })
  .catch((e) => { console.error(`\nFalha: ${e.message}\n`); process.exitCode = 1; })
  .finally(() => driver.close());
