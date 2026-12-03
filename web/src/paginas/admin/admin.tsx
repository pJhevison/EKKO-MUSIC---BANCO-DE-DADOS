import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router';
import { Users, Music, Mic2, Disc3, Tags, Download, BarChart3, FlaskConical, Database, LayoutDashboard, Loader2 } from 'lucide-react';
import { api, numero } from '../../lib/api';
import { useConfirmar, useAviso, useDados } from '../../lib/contextos';
import { Cabecalho, CapaMusica, Carregando, Erro } from '../../componentes/base';
import { BarrasDiarias, BarrasHorizontais } from '../../componentes/graficos';
import { AdminUsuarios } from './usuarios';
import { AdminMusicas, AdminArtistas, AdminAlbuns, AdminProdutoresTags } from './catalogo';
import { AdminImportar } from './importar';
import { AdminEstatisticas, AdminLaboratorio } from './laboratorio';

export default function Admin() {
  return (
    <div className="pagina admin">
      <nav className="admin-nav" aria-label="Seções da administração">
        <NavLink to="/admin" end><LayoutDashboard size={16} /> Painel</NavLink>
        <NavLink to="/admin/usuarios"><Users size={16} /> Usuários</NavLink>
        <NavLink to="/admin/musicas"><Music size={16} /> Músicas</NavLink>
        <NavLink to="/admin/artistas"><Mic2 size={16} /> Artistas</NavLink>
        <NavLink to="/admin/albuns"><Disc3 size={16} /> Álbuns</NavLink>
        <NavLink to="/admin/produtores-tags"><Tags size={16} /> Produtores e tags</NavLink>
        <NavLink to="/admin/importar"><Download size={16} /> Importar músicas</NavLink>
        <NavLink to="/admin/estatisticas"><BarChart3 size={16} /> Estatísticas</NavLink>
        <NavLink to="/admin/laboratorio"><FlaskConical size={16} /> Laboratório Cypher</NavLink>
        <NavLink to="/admin/dados"><Database size={16} /> Dados de teste</NavLink>
      </nav>
      <Routes>
        <Route index element={<Painel />} />
        <Route path="usuarios" element={<AdminUsuarios />} />
        <Route path="musicas" element={<AdminMusicas />} />
        <Route path="artistas" element={<AdminArtistas />} />
        <Route path="albuns" element={<AdminAlbuns />} />
        <Route path="produtores-tags" element={<AdminProdutoresTags />} />
        <Route path="importar" element={<AdminImportar />} />
        <Route path="estatisticas" element={<AdminEstatisticas />} />
        <Route path="laboratorio" element={<AdminLaboratorio />} />
        <Route path="dados" element={<AdminDados />} />
      </Routes>
    </div>
  );
}

function Painel() {
  const { dados, carregando, erro, recarregar } = useDados<any>('/admin/painel');
  if (carregando && !dados) return <Carregando texto="Consultando o Neo4j..." />;
  if (erro) return <Erro texto={erro} tentar={recarregar} />;
  const c = dados.contagens;
  const p = dados.perfis;
  const indicadores: [string, number, string][] = [
    ['Usuários', c.usuarios, '/admin/usuarios'], ['Músicas', c.musicas, '/admin/musicas'], ['Artistas', c.artistas, '/admin/artistas'],
    ['Álbuns', c.albuns, '/admin/albuns'], ['Playlists', c.playlists, ''], ['Reproduções válidas (OUVIU)', c.reproducoes, '/admin/estatisticas'],
  ];
  const fontes: Record<string, string> = { audius: 'Audius (completas)', deezer: 'Deezer (prévias)', local: 'Arquivos locais', url: 'URL externa', manual: 'Sem áudio' };
  return (
    <>
      <Cabecalho titulo="Painel" subtitulo="Todos os números abaixo são lidos agora do Neo4j." acoes={<button className="botao botao-fantasma" onClick={recarregar}>Atualizar</button>} />
      <section className="indicadores">
        {indicadores.map(([r, v, l]) => {
          const conteudo = <><strong>{numero(v)}</strong><span>{r}</span></>;
          return l ? <Link key={r} to={l} className="indicador">{conteudo}</Link> : <div key={r} className="indicador">{conteudo}</div>;
        })}
      </section>
      <div className="admin-grade">
        <section className="cartao-form largo">
          <h2>Reproduções por dia, últimos 30 dias</h2>
          <BarrasDiarias dados={dados.porDia.map((d: any) => ({ data: d.data, valor: d.reproducoes }))} />
        </section>
        <section className="cartao-form">
          <h2>Artistas mais ouvidos (Q4, 30 dias)</h2>
          <BarrasHorizontais itens={dados.topArtistas.map((a: any) => ({ rotulo: a.nome, valor: a.reproducoes }))} />
        </section>
        <section className="cartao-form">
          <h2>Músicas mais ouvidas (30 dias)</h2>
          <ol className="lista-top">
            {dados.topMusicas.map((t: any) => (
              <li key={t.musica.id}><CapaMusica m={t.musica} tamanho={36} /><span><Link to={`/musica/${t.musica.id}`}>{t.musica.titulo}</Link><small className="texto-suave">{t.musica.artistas.map((a: any) => a.nome).join(', ')}</small></span><strong>{numero(t.reproducoes)}</strong></li>
            ))}
            {!dados.topMusicas.length && <p className="texto-suave">Sem reproduções no período.</p>}
          </ol>
        </section>
        <section className="cartao-form">
          <h2>Catálogo por origem do áudio</h2>
          <BarrasHorizontais itens={(p?.fontes ?? []).map((f: any) => ({ rotulo: fontes[f.fonte] ?? f.fonte, valor: f.total }))} />
          <p className="texto-suave pequeno">{numero(p?.explicitas)} músicas marcadas como explícitas, {numero(p?.previas)} prévias.</p>
        </section>
        <section className="cartao-form">
          <h2>O grafo agora</h2>
          <dl className="grafo-numeros">
            <dt>Nós</dt><dd>{numero(c.nos)}</dd>
            <dt>Relacionamentos</dt><dd>{numero(c.relacionamentos)}</dd>
            <dt>Pares usuário-música (ESCUTA)</dt><dd>{numero(c.paresEscuta)}</dd>
            <dt>Contadores diários (EstatisticaDiaria)</dt><dd>{numero(c.estatisticas)}</dd>
            <dt>Faixas em playlists (CONTEM_FAIXA)</dt><dd>{numero(c.faixasEmPlaylists)}</dd>
            <dt>Colaborações (COLABORA_EM)</dt><dd>{numero(c.colaboracoes)}</dd>
            <dt>Produtores e tags</dt><dd>{numero(c.produtores)} e {numero(c.tags)}</dd>
            <dt>Administradores, ouvintes, menores de 18</dt><dd>{numero(p?.admins)}, {numero(p?.ouvintes)}, {numero(p?.menores)}</dd>
          </dl>
        </section>
      </div>
    </>
  );
}

function AdminDados() {
  const { dados, recarregar } = useDados<any>('/admin/dados');
  const confirmar = useConfirmar();
  const avisar = useAviso();
  const [usuarios, setUsuarios] = useState(1000);
  const [reproducoes, setReproducoes] = useState(100000);
  const tarefa = dados?.tarefa;
  useEffect(() => {
    if (!tarefa?.executando) return;
    const t = setInterval(recarregar, 1500);
    return () => clearInterval(t);
  }, [tarefa?.executando]);
  const iniciar = async (caminho: string, corpo: any, pergunta?: { titulo: string; mensagem: string; perigo?: boolean; confirmar: string }) => {
    if (pergunta && !(await confirmar(pergunta))) return;
    try { await api(caminho, { corpo }); avisar('Tarefa iniciada'); recarregar(); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  const c = dados?.contagens;
  return (
    <>
      <Cabecalho titulo="Dados de teste" subtitulo="Dados gerados ficam marcados (Usuario.demo, Usuario.carga, OUVIU.origem) e podem ser removidos a qualquer momento." />
      {tarefa && tarefa.nome !== 'nenhuma' && (
        <div className={`tarefa ${tarefa.executando ? 'em-andamento' : tarefa.erro ? 'falhou' : 'ok'}`} role="status">
          {tarefa.executando && <Loader2 className="girando" size={18} />}
          <span><strong>{tarefa.nome}</strong>: {tarefa.erro ? `falhou (${tarefa.erro})` : tarefa.progresso}</span>
          {!tarefa.executando && tarefa.inicio && tarefa.fim && <small className="texto-suave">{((new Date(tarefa.fim).getTime() - new Date(tarefa.inicio).getTime()) / 1000).toFixed(1)} s</small>}
        </div>
      )}
      <div className="admin-grade">
        <section className="cartao-form">
          <h2>Demonstração</h2>
          <p className="texto-suave">Ouvintes demo e histórico gerado para que histórico, recomendações e estatísticas funcionem desde a primeira execução.</p>
          <p>{numero(c?.usuariosDemo)} usuários demo, {numero(c?.ouviuDemo)} reproduções demo</p>
          <div className="linha-botoes">
            <button className="botao botao-contorno" disabled={tarefa?.executando} onClick={() => iniciar('/admin/dados/historico-demo', {}, { titulo: 'Gerar novo histórico de demonstração?', mensagem: 'O histórico demo atual será substituído. Reproduções reais não são afetadas.', confirmar: 'Gerar' })}>Gerar histórico demo</button>
            <button className="botao botao-fantasma perigo" disabled={tarefa?.executando} onClick={() => iniciar('/admin/dados/remover', { marca: 'demo' }, { titulo: 'Remover dados de demonstração?', mensagem: 'Remove os ouvintes demo e todas as reproduções marcadas como demo. As contas admin, ouvinte e jovem continuam.', confirmar: 'Remover', perigo: true })}>Remover dados demo</button>
          </div>
        </section>
        <section className="cartao-form">
          <h2>Carga sintética</h2>
          <p className="texto-suave">Gerador do documento: 1.000 usuários e 100.000 relacionamentos OUVIU. Depois, rode o teste k6 (veja o README) para medir o tempo de resposta sob carga.</p>
          <div className="linha-campos">
            <label>Usuários <input type="number" min={10} max={5000} value={usuarios} onChange={(e) => setUsuarios(Number(e.target.value))} /></label>
            <label>Reproduções <input type="number" min={100} max={300000} step={1000} value={reproducoes} onChange={(e) => setReproducoes(Number(e.target.value))} /></label>
          </div>
          <p>{numero(c?.usuariosCarga)} usuários de carga, {numero(c?.ouviuCarga)} reproduções de carga</p>
          <div className="linha-botoes">
            <button className="botao botao-contorno" disabled={tarefa?.executando} onClick={() => iniciar('/admin/dados/carga', { usuarios, reproducoes }, { titulo: 'Gerar carga sintética?', mensagem: `Cria ${numero(usuarios)} usuários e ${numero(reproducoes)} reproduções marcados como carga. Pode levar alguns minutos.`, confirmar: 'Gerar carga' })}>Gerar carga</button>
            <button className="botao botao-fantasma perigo" disabled={tarefa?.executando} onClick={() => iniciar('/admin/dados/remover', { marca: 'carga' }, { titulo: 'Remover a carga sintética?', mensagem: 'Remove os usuários e reproduções marcados como carga e recalcula os contadores.', confirmar: 'Remover', perigo: true })}>Remover carga</button>
          </div>
        </section>
        <section className="cartao-form">
          <h2>Contadores pré-agregados</h2>
          <p className="texto-suave">Recalcula ESCUTA e EstatisticaDiaria a partir de OUVIU. Útil para provar que os contadores incrementados em tempo real batem com a contagem completa.</p>
          <button className="botao botao-contorno" disabled={tarefa?.executando} onClick={() => iniciar('/admin/dados/recalcular', {})}>Recalcular contadores</button>
        </section>
      </div>
    </>
  );
}
