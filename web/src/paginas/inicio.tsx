import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { Play, Pause, Sparkles } from 'lucide-react';
import { type Musica } from '../lib/api';
import { useAuth, useDados } from '../lib/contextos';
import { usePlayer } from '../lib/player';
import { CapaMusica, Carregando, Erro, Prateleira, Vazio } from '../componentes/base';
import { CartaoArtista, CartaoMusica } from '../componentes/faixas';

function saudacao() {
  const h = new Date().getHours();
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export function Inicio() {
  const { usuario } = useAuth();
  const player = usePlayer();
  const historico = useDados<{ musica: Musica; em: string }[]>('/eu/historico?limite=50');
  const recs = useDados<any>('/recomendacoes?limite=12');
  const emAlta = useDados<{ musica: Musica; reproducoes: number }[]>('/musicas/em-alta?limite=12');
  const novidades = useDados<Musica[]>('/musicas/novidades?limite=12');
  const generos = useDados<{ nome: string; musicas: number; capaUrl?: string }[]>('/generos');
  const artistas = useDados<{ artista: any; ouvintes: number; musicas: number }[]>('/artistas?limite=12');

  useEffect(() => {
    const at = () => { historico.recarregar(); recs.recarregar(); };
    window.addEventListener('ekko:reproducao-registrada', at);
    return () => window.removeEventListener('ekko:reproducao-registrada', at);
  }, []);

  const recentes = useMemo(() => {
    const vistos = new Set<string>(); const lista: Musica[] = [];
    for (const h of historico.dados ?? []) if (!vistos.has(h.musica.id)) { vistos.add(h.musica.id); lista.push(h.musica); }
    return lista.slice(0, 8);
  }, [historico.dados]);

  const paraVoce = recs.dados?.paraVoce ?? [];
  const alternativas = [...(recs.dados?.deArtistas ?? []), ...(recs.dados?.porGenero ?? [])];
  const catalogoVazio = novidades.dados && novidades.dados.length === 0;

  return (
    <div className="pagina pagina-inicio">
      <header className="inicio-topo">
        <div className="inicio-eco" aria-hidden><span /><span /><span /></div>
        <h1>{saudacao()}, {usuario?.nome.split(' ')[0]}</h1>
        {!usuario?.maior && <p className="texto-suave">Conteúdo explícito está oculto no seu perfil.</p>}
      </header>

      {catalogoVazio && (
        <Vazio titulo="O catálogo ainda está vazio"
          texto={usuario?.perfil === 'ADMIN'
            ? 'Na primeira execução, as músicas são importadas em segundo plano (1 a 3 minutos). Acompanhe em Administração, Importar músicas.'
            : 'As músicas estão sendo importadas. Volte em alguns instantes.'}
          acao={usuario?.perfil === 'ADMIN' ? <Link className="botao botao-primario" to="/admin/importar">Ver importação</Link> : undefined} />
      )}

      {recentes.length > 0 && (
        <section className="grade-recentes" aria-label="Tocadas recentemente">
          {recentes.map((m, i) => {
            const ativa = player.atual?.id === m.id;
            return (
              <button key={m.id} className={`recente ${ativa ? 'ativa' : ''}`} onClick={() => (ativa ? player.alternar() : player.tocarLista(recentes, i))}>
                <CapaMusica m={m} tamanho={64} />
                <span className="recente-titulo">{m.titulo}</span>
                <span className="recente-play">{ativa && player.tocando ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</span>
              </button>
            );
          })}
        </section>
      )}

      {(recs.dados?.porUltima?.itens?.length ?? 0) > 0 && (
        <Prateleira titulo={`Porque você ouviu “${recs.dados.porUltima.musica.titulo}”`}>
          {recs.dados.porUltima.itens.map((r: any) => <CartaoMusica key={r.musica.id} m={r.musica} contexto={recs.dados.porUltima.itens.map((x: any) => x.musica)} legenda={<span title={r.motivo}><Sparkles size={12} /> {r.ouvintesEmComum} {r.ouvintesEmComum === 1 ? 'ouvinte' : 'ouvintes'} em comum</span>} />)}
        </Prateleira>
      )}

      {recs.carregando && !recs.dados ? <Carregando texto="Calculando recomendações no grafo..." /> : recs.erro ? <Erro texto={recs.erro} tentar={recs.recarregar} /> : null}
      {paraVoce.length > 0 && (
        <Prateleira titulo="Feito para você" link={{ para: '/descobrir', rotulo: 'Ver por que' }}>
          {paraVoce.map((r: any) => <CartaoMusica key={r.musica.id} m={r.musica} contexto={paraVoce.map((x: any) => x.musica)} legenda={<span title={r.motivo}><Sparkles size={12} /> {r.ouvintesEmComum} {r.ouvintesEmComum === 1 ? 'ouvinte' : 'ouvintes'} em comum</span>} />)}
        </Prateleira>
      )}
      {paraVoce.length === 0 && alternativas.length > 0 && (
        <Prateleira titulo="Para começar">
          {alternativas.slice(0, 12).map((r: any) => <CartaoMusica key={r.musica.id} m={r.musica} legenda={r.motivo} />)}
        </Prateleira>
      )}

      {(emAlta.dados?.length ?? 0) > 0 && (
        <Prateleira titulo="Em alta esta semana">
          {emAlta.dados!.map((r) => <CartaoMusica key={r.musica.id} m={r.musica} contexto={emAlta.dados!.map((x) => x.musica)} legenda={`${r.reproducoes} reproduções`} />)}
        </Prateleira>
      )}

      {(generos.dados?.length ?? 0) > 0 && (
        <section className="prateleira">
          <div className="prateleira-topo"><h2>Gêneros</h2><Link className="link-suave" to="/buscar">Ver todos</Link></div>
          <div className="grade-generos">
            {generos.dados!.slice(0, 8).map((g, i) => (
              <Link key={g.nome} to={`/genero/${encodeURIComponent(g.nome)}`} className={`genero genero-${i % 6}`}>
                <span>{g.nome}</span>
                {g.capaUrl && <img src={g.capaUrl} alt="" loading="lazy" />}
              </Link>
            ))}
          </div>
        </section>
      )}

      {(artistas.dados?.length ?? 0) > 0 && (
        <Prateleira titulo="Artistas">
          {artistas.dados!.map((a) => <CartaoArtista key={a.artista.id} a={a.artista} legenda={a.ouvintes ? `${a.ouvintes} ${a.ouvintes === 1 ? 'ouvinte' : 'ouvintes'}` : `${a.musicas} ${a.musicas === 1 ? 'música' : 'músicas'}`} />)}
        </Prateleira>
      )}

      {(novidades.dados?.length ?? 0) > 0 && (
        <Prateleira titulo="Chegou no catálogo">
          {novidades.dados!.map((m) => <CartaoMusica key={m.id} m={m} contexto={novidades.dados!} />)}
        </Prateleira>
      )}
    </div>
  );
}
