import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, type SimulationNodeDatum } from 'd3-force';
import { Sparkles } from 'lucide-react';
import { useDados } from '../lib/contextos';
import { Abas, Cabecalho, Carregando, Erro, Vazio } from '../componentes/base';
import { CartaoMusica } from '../componentes/faixas';

export function Descobrir() {
  const [aba, setAba] = useState<'recs' | 'grafo'>('recs');
  const recs = useDados<any>('/recomendacoes?limite=18');
  const grupos = recs.dados ? [
    ...(recs.dados.porUltima ? [{ titulo: `Porque você ouviu “${recs.dados.porUltima.musica.titulo}”`, descricao: 'Consulta Q2 partindo da última música ouvida: Música ← ESCUTA ← outros ouvintes → ESCUTA → recomendação.', itens: recs.dados.porUltima.itens }] : []),
    { titulo: 'Quem ouve o mesmo que você também ouve', descricao: 'Usuário → ESCUTA → Música ← ESCUTA ← outros ouvintes → ESCUTA → recomendação (3 saltos).', itens: recs.dados.paraVoce },
    { titulo: 'Dos artistas que você segue', descricao: 'Usuário → SEGUE → Artista ← INTERPRETADA_POR ← Música.', itens: recs.dados.deArtistas },
    { titulo: 'Pelos gêneros que você ouve', descricao: 'Usuário → ESCUTA ou CURTIU → Música → TEM_TAG → Tag ← TEM_TAG ← Música.', itens: recs.dados.porGenero },
  ] : [];
  return (
    <div className="pagina">
      <Cabecalho titulo="Descobrir" subtitulo="Recomendações calculadas por travessias no grafo de escuta, sem sorteio." />
      <Abas abas={[{ id: 'recs', rotulo: 'Recomendações' }, { id: 'grafo', rotulo: 'Sua constelação' }]} atual={aba} aoMudar={setAba} />
      {aba === 'recs' && (recs.carregando ? <Carregando texto="Percorrendo o grafo..." /> : recs.erro ? <Erro texto={recs.erro} tentar={recs.recarregar} /> : (
        grupos.every((g) => !g.itens.length)
          ? <Vazio titulo="Ainda não conhecemos seu gosto" texto="Ouça algumas músicas até atingir o tempo mínimo de reprodução, curta faixas ou siga artistas. As recomendações aparecem em seguida." />
          : grupos.filter((g) => g.itens.length).map((g) => (
            <section key={g.titulo} className="prateleira">
              <div className="prateleira-topo"><h2>{g.titulo}</h2></div>
              <p className="texto-suave pequeno caminho-grafo">{g.descricao}</p>
              <div className="prateleira-itens">
                {g.itens.map((r: any) => <CartaoMusica key={r.musica.id} m={r.musica} contexto={g.itens.map((x: any) => x.musica)} legenda={<span className="motivo"><Sparkles size={12} /> {r.motivo}</span>} />)}
              </div>
            </section>
          ))
      ))}
      {aba === 'grafo' && <Constelacao />}
    </div>
  );
}

interface No extends SimulationNodeDatum { id: string; tipo: string; rotulo: string; capa?: string; peso?: number; ref?: string; }
interface Aresta { source: any; target: any; tipo: string; }

const RAIO: Record<string, number> = { usuario: 26, musica: 17, artista: 13, tag: 10, playlist: 13, ouvinte: 10, recomendada: 15 };
const LEGENDA: [string, string][] = [['usuario', 'Você'], ['musica', 'Músicas que você ouve'], ['artista', 'Artistas'], ['tag', 'Tags'],
  ['playlist', 'Playlists'], ['ouvinte', 'Outros ouvintes (anônimos)'], ['recomendada', 'Recomendações']];

function Constelacao() {
  const { dados, carregando, erro, recarregar } = useDados<{ nos: No[]; arestas: { de: string; para: string; tipo: string }[] }>('/eu/constelacao');
  const [nos, setNos] = useState<No[]>([]);
  const [arestas, setArestas] = useState<Aresta[]>([]);
  const [foco, setFoco] = useState<string | null>(null);
  const navegar = useNavigate();
  const larg = 900, alt = 600;
  const sim = useRef<any>(null);

  useEffect(() => {
    if (!dados) return;
    const ns: No[] = dados.nos.map((n) => ({ ...n }));
    const ids = new Set(ns.map((n) => n.id));
    const as: Aresta[] = dados.arestas.filter((a) => ids.has(a.de) && ids.has(a.para)).map((a) => ({ source: a.de, target: a.para, tipo: a.tipo }));
    const eu = ns.find((n) => n.id === 'eu'); if (eu) { eu.fx = larg / 2; eu.fy = alt / 2; }
    const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sim.current?.stop();
    const s = forceSimulation(ns)
      .force('link', forceLink<No, any>(as).id((d) => d.id).distance((l: any) => (l.tipo === 'ESCUTA' ? 110 : 60)).strength(0.6))
      .force('carga', forceManyBody().strength(-260))
      .force('centro', forceCenter(larg / 2, alt / 2))
      .force('colisao', forceCollide<No>().radius((d) => RAIO[d.tipo] + 6));
    if (reduzir) { s.stop(); for (let i = 0; i < 300; i++) s.tick(); setNos([...ns]); setArestas([...as]); }
    else s.on('tick', () => { setNos([...ns]); setArestas([...as]); });
    sim.current = s;
    return () => { s.stop(); };
  }, [dados]);

  const vizinhos = useMemo(() => {
    if (!foco) return null;
    const v = new Set([foco]);
    for (const a of arestas) { if (a.source.id === foco) v.add(a.target.id); if (a.target.id === foco) v.add(a.source.id); }
    return v;
  }, [foco, arestas]);

  if (carregando) return <Carregando texto="Lendo seu subgrafo no Neo4j..." />;
  if (erro) return <Erro texto={erro} tentar={recarregar} />;
  if (!dados || dados.nos.length <= 1) return <Vazio titulo="Sua constelação ainda está vazia" texto="Ela se forma com as músicas que você ouve até atingir o tempo mínimo de reprodução." />;

  const abrir = (n: No) => {
    if (n.tipo === 'musica' || n.tipo === 'recomendada') navegar(`/musica/${n.ref}`);
    else if (n.tipo === 'artista') navegar(`/artista/${n.ref}`);
    else if (n.tipo === 'tag') navegar(`/genero/${encodeURIComponent(n.ref!)}`);
    else if (n.tipo === 'playlist') navegar(`/playlist/${n.ref}`);
  };

  return (
    <section className="constelacao">
      <p className="texto-suave pequeno">Cada ponto é um nó do grafo e cada linha um relacionamento. Siga uma linha laranja tracejada: ela mostra o caminho de uma recomendação, de um ouvinte que ouve o mesmo que você até a música sugerida. Passe o mouse para destacar as ligações e clique para abrir.</p>
      <div className="constelacao-quadro">
        <svg viewBox={`0 0 ${larg} ${alt}`} role="img" aria-label="Grafo das suas músicas, artistas, playlists e recomendações">
          <defs>
            {nos.filter((n) => n.capa).map((n) => (
              <pattern key={n.id} id={`img-${n.id.replace(/[^\w-]/g, '_')}`} width="1" height="1" patternContentUnits="objectBoundingBox">
                <image href={n.capa} width="1" height="1" preserveAspectRatio="xMidYMid slice" />
              </pattern>
            ))}
          </defs>
          {arestas.map((a, i) => {
            const apagada = vizinhos && !(vizinhos.has(a.source.id) && vizinhos.has(a.target.id));
            const rec = a.target.tipo === 'recomendada';
            return <line key={i} x1={a.source.x} y1={a.source.y} x2={a.target.x} y2={a.target.y}
              className={`aresta ${rec ? 'aresta-rec' : ''} ${apagada ? 'apagada' : ''}`} />;
          })}
          {nos.map((n) => {
            const r = RAIO[n.tipo] ?? 10;
            const apagado = vizinhos && !vizinhos.has(n.id);
            return (
              <g key={n.id} transform={`translate(${n.x ?? 0},${n.y ?? 0})`} className={`no no-${n.tipo} ${apagado ? 'apagado' : ''}`}
                onMouseEnter={() => setFoco(n.id)} onMouseLeave={() => setFoco(null)} onFocus={() => setFoco(n.id)} onBlur={() => setFoco(null)}
                onClick={() => abrir(n)} onKeyDown={(e) => { if (e.key === 'Enter') abrir(n); }}
                tabIndex={n.ref ? 0 : -1} role={n.ref ? 'link' : undefined} aria-label={`${n.rotulo} (${LEGENDA.find((l) => l[0] === n.tipo)?.[1]})`}>
                <circle r={r} style={n.capa ? { fill: `url(#img-${n.id.replace(/[^\w-]/g, '_')})` } : undefined} />
                {(foco === n.id || ['usuario', 'artista', 'playlist', 'recomendada'].includes(n.tipo)) && <text y={r + 13} textAnchor="middle">{n.rotulo.length > 26 ? n.rotulo.slice(0, 25) + '…' : n.rotulo}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <ul className="legenda-grafo">{LEGENDA.map(([t, r]) => <li key={t}><span className={`ponto no-${t}`} />{r}</li>)}</ul>
    </section>
  );
}
