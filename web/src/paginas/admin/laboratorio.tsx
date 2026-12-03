import { useMemo, useState } from 'react';
import { Play, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { api, numero } from '../../lib/api';
import { useDados } from '../../lib/contextos';
import { Cabecalho, Carregando, Erro, Vazio } from '../../componentes/base';
import { BarrasDiarias, MapaDeCalor } from '../../componentes/graficos';

export function AdminEstatisticas() {
  const [dias, setDias] = useState(30);
  const [artistaId, setArtistaId] = useState('');
  const { dados, carregando, erro, recarregar } = useDados<any[]>(`/admin/estatisticas?dias=${dias}${artistaId ? `&artistaId=${artistaId}` : ''}`);
  const listaDias = useMemo(() => {
    const hoje = new Date(); const xs: string[] = [];
    for (let i = dias - 1; i >= 0; i--) { const d = new Date(hoje); d.setDate(d.getDate() - i); xs.push(d.toLocaleDateString('sv-SE', { timeZone: 'America/Manaus' })); }
    return xs;
  }, [dias]);
  const { linhas, porDia, artistas } = useMemo(() => {
    const mapa = new Map<string, { artista: string; id: string; valores: Record<string, number>; total: number }>();
    const pd: Record<string, number> = {};
    for (const r of dados ?? []) {
      if (!mapa.has(r.artistaId)) mapa.set(r.artistaId, { artista: r.artista, id: r.artistaId, valores: {}, total: 0 });
      const l = mapa.get(r.artistaId)!; l.valores[r.data] = r.reproducoes; l.total += r.reproducoes;
      pd[r.data] = (pd[r.data] ?? 0) + r.reproducoes;
    }
    const ls = [...mapa.values()].sort((a, b) => b.total - a.total);
    return { linhas: ls, porDia: listaDias.map((d) => ({ data: d, valor: pd[d] ?? 0 })), artistas: ls };
  }, [dados, listaDias]);
  const todosArtistas = useDados<any>('/admin/artistas?tamanho=1000');
  return (
    <>
      <Cabecalho titulo="Estatísticas por artista" subtitulo="Consulta Q4: lê os contadores EstatisticaDiaria pelo índice de intervalo estatistica_data, sem percorrer OUVIU." />
      <div className="filtros">
        <label>Período <select value={dias} onChange={(e) => setDias(Number(e.target.value))}><option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option></select></label>
        <label>Artista <select value={artistaId} onChange={(e) => setArtistaId(e.target.value)}>
          <option value="">Todos</option>
          {(todosArtistas.dados?.itens ?? []).map((a: any) => <option key={a.id} value={a.id}>{a.nome}</option>)}
        </select></label>
      </div>
      {carregando && !dados ? <Carregando /> : erro ? <Erro texto={erro} tentar={recarregar} /> : !linhas.length ? <Vazio titulo="Nenhuma reprodução válida no período" texto="Reproduções com menos de 30 segundos não entram nas estatísticas." /> : (
        <>
          <section className="cartao-form">
            <h2>{artistaId ? `Reproduções de ${artistas[0]?.artista ?? 'artista'} por dia` : 'Soma das reproduções por dia (todos os artistas)'}</h2>
            <BarrasDiarias dados={porDia} />
            <p className="texto-suave pequeno">Uma música com dois artistas conta uma vez para cada artista, como define o modelo (um contador por artista e por dia).</p>
          </section>
          <section className="cartao-form">
            <h2>Artista por dia</h2>
            <MapaDeCalor linhas={linhas.slice(0, 40)} dias={listaDias} />
          </section>
        </>
      )}
    </>
  );
}

function NoPlano({ n, nivel = 0 }: { n: any; nivel?: number }) {
  const bom = /NodeUniqueIndexSeek|NodeIndexSeek|RelationshipIndexSeek|DirectedRelationshipIndexSeek|UndirectedRelationshipIndexSeek|IndexSeek/.test(n.operador);
  const ruim = /AllNodesScan|NodeByLabelScan/.test(n.operador);
  return (
    <li>
      <div className={`op ${bom ? 'op-bom' : ''} ${ruim ? 'op-ruim' : ''}`}>
        <strong>{n.operador}</strong>
        <span className="op-numeros">{numero(n.linhas)} linhas, {numero(n.dbHits)} db hits</span>
        {n.detalhes && <code>{n.detalhes}</code>}
      </div>
      {n.filhos?.length > 0 && <ul>{n.filhos.map((f: any, i: number) => <NoPlano key={i} n={f} nivel={nivel + 1} />)}</ul>}
    </li>
  );
}

export function AdminLaboratorio() {
  const { dados, carregando, erro, recarregar } = useDados<any>('/admin/lab');
  const [sel, setSel] = useState('Q1');
  const [params, setParams] = useState<Record<string, string>>({});
  const [modo, setModo] = useState<'PROFILE' | 'EXPLAIN'>('PROFILE');
  const [res, setRes] = useState<Record<string, any>>({});
  const [executando, setExecutando] = useState(false);
  const [erroExec, setErroExec] = useState('');
  if (carregando) return <Carregando />;
  if (erro) return <Erro texto={erro} tentar={recarregar} />;
  const c = dados.consultas.find((x: any) => x.id === sel);
  const texto = params[sel] ?? JSON.stringify(c.parametros, null, 2);
  const executar = async () => {
    setErroExec(''); setExecutando(true);
    try {
      const p = JSON.parse(texto);
      setRes({ ...res, [sel]: await api('/admin/lab/executar', { corpo: { consulta: sel, parametros: p, modo } }) });
    } catch (e: any) { setErroExec(e instanceof SyntaxError ? 'Parâmetros inválidos: use JSON (aspas duplas nas chaves).' : e.message); } finally { setExecutando(false); }
  };
  const r = res[sel];
  return (
    <>
      <Cabecalho titulo="Laboratório Cypher" subtitulo="As cinco consultas críticas do documento, executadas com PROFILE dentro de uma transação desfeita ao final: nada é gravado." />
      <div className="lab-abas" role="tablist">
        {dados.consultas.map((x: any) => (
          <button key={x.id} role="tab" aria-selected={sel === x.id} className={`lab-aba ${sel === x.id ? 'ativa' : ''}`} onClick={() => setSel(x.id)}>
            <strong>{x.id}</strong><span>{x.titulo}</span>
            {res[x.id] && (res[x.id].atendeEsperado && res[x.id].semVarreduraCompleta ? <CheckCircle2 size={14} className="ok" aria-label="Plano conforme" /> : <AlertTriangle size={14} className="alerta" aria-label="Plano diferente do esperado" />)}
          </button>
        ))}
      </div>
      <div className="lab-grade">
        <section className="cartao-form">
          <p className="texto-suave pequeno">Caminho no grafo: {c.caminho}.</p>
          <pre className="cypher grande">{c.cypher}</pre>
          <label htmlFor="lab-params">Parâmetros</label>
          <textarea id="lab-params" className="codigo" rows={6} value={texto} onChange={(e) => setParams({ ...params, [sel]: e.target.value })} spellCheck={false} />
          <div className="linha-campos">
            <select value={modo} onChange={(e) => setModo(e.target.value as any)} aria-label="Modo"><option value="PROFILE">PROFILE (executa e mede)</option><option value="EXPLAIN">EXPLAIN (só o plano)</option></select>
            <button className="botao botao-primario" onClick={executar} disabled={executando}>{executando ? <Loader2 className="girando" size={16} /> : <Play size={16} fill="currentColor" />} Executar {sel}</button>
          </div>
          {erroExec && <p className="erro-form" role="alert">{erroExec}</p>}
        </section>
        <section className="cartao-form">
          {!r ? <p className="texto-suave">Execute a consulta para ver o plano de execução.</p> : (
            <>
              <div className={`veredito ${r.atendeEsperado && r.semVarreduraCompleta ? 'ok' : 'alerta'}`}>
                {r.atendeEsperado && r.semVarreduraCompleta ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                <span>Entrada por <strong>{r.operadoresDeEntrada.join(', ')}</strong>. Esperado: {r.esperado}{r.semVarreduraCompleta ? ', sem AllNodesScan ou NodeByLabelScan.' : '. Atenção: há varredura completa.'}</span>
              </div>
              <p className="pequeno">{r.modo} em {r.ms} ms, {numero(r.linhas)} linhas, {numero(r.dbHitsTotal)} db hits no total.</p>
              {r.observacao && <p className="texto-suave pequeno">{r.observacao}</p>}
              <h3>Plano de execução</h3>
              <ul className="plano"><NoPlano n={r.plano} /></ul>
              {r.resultado.length > 0 && <><h3>Primeiras linhas do resultado</h3><pre className="cypher parametros">{JSON.stringify(r.resultado, null, 1).slice(0, 4000)}</pre></>}
            </>
          )}
        </section>
      </div>
      <details className="cartao-form">
        <summary>Índices e restrições no banco agora (SHOW INDEXES / SHOW CONSTRAINTS)</summary>
        <div className="tabela-rolagem"><table className="tabela">
          <thead><tr><th>Nome</th><th>Tipo</th><th>Entidade</th><th>Rótulo / tipo</th><th>Propriedades</th><th>Estado</th></tr></thead>
          <tbody>{dados.indicesNoBanco.map((i: any) => <tr key={i.name}><td><code>{i.name}</code></td><td>{i.type}</td><td>{i.entityType}</td><td>{i.labelsOrTypes?.join(', ')}</td><td>{i.properties?.join(', ')}</td><td>{i.state}</td></tr>)}</tbody>
        </table></div>
        <p className="texto-suave pequeno">{dados.restricoesNoBanco.length} restrições de unicidade ativas: {dados.restricoesNoBanco.map((r: any) => r.name).join(', ')}.</p>
      </details>
    </>
  );
}
