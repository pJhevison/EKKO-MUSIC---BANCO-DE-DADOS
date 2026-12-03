import { Link, useParams } from 'react-router';
import { Play, Pause, UserPlus, UserCheck, ExternalLink, Users } from 'lucide-react';
import { api, capaDe, numero, tempo, type Musica } from '../lib/api';
import { useAuth, useAviso, useDados } from '../lib/contextos';
import { usePlayer } from '../lib/player';
import { Capa, Carregando, Erro, LinksArtistas, Prateleira, SeloExplicito, SeloPrevia, Vazio } from '../componentes/base';
import { BotaoCurtir, CartaoAlbum, CartaoArtista, CartaoMusica, ListaFaixas, MenuFaixa } from '../componentes/faixas';

function BotaoTocarLista({ lista }: { lista: Musica[] }) {
  const player = usePlayer();
  const tocandoEsta = player.tocando && lista.some((m) => m.id === player.atual?.id);
  return (
    <button className="botao-play botao-play-grande" disabled={!lista.length} onClick={() => (tocandoEsta ? player.alternar() : player.tocarLista(lista))}
      aria-label={tocandoEsta ? 'Pausar' : 'Tocar tudo'}>
      {tocandoEsta ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
    </button>
  );
}

export function PaginaArtista() {
  const { id = '' } = useParams();
  const { dados, carregando, erro, recarregar, setDados } = useDados<any>(`/artistas/${id}`, [id]);
  const avisar = useAviso();
  if (carregando && !dados) return <div className="pagina"><Carregando /></div>;
  if (erro) return <div className="pagina"><Erro texto={erro} tentar={recarregar} /></div>;
  const a = dados.artista;
  const musicas: Musica[] = dados.musicas;
  const seguir = async () => {
    try {
      await api(`/artistas/${id}/seguir`, { metodo: dados.seguindo ? 'DELETE' : 'POST' });
      setDados({ ...dados, seguindo: !dados.seguindo, seguidores: dados.seguidores + (dados.seguindo ? -1 : 1) });
      avisar(dados.seguindo ? `Você deixou de seguir ${a.nome}` : `Você agora segue ${a.nome}`);
    } catch (e: any) { avisar(e.message, 'erro'); }
  };
  return (
    <div className="pagina">
      <header className="hero hero-artista">
        <Capa src={a.imagemUrl} alt={a.nome} redonda icone="artista" className="hero-capa" />
        <div className="hero-textos">
          <span className="hero-tipo">Artista</span>
          <h1 className="hero-titulo">{a.nome}</h1>
          <p className="texto-suave">
            {numero(dados.ouvintes)} {dados.ouvintes === 1 ? 'ouvinte' : 'ouvintes'}, {numero(dados.seguidores)} {dados.seguidores === 1 ? 'seguidor' : 'seguidores'}, {numero(dados.reproducoes30dias)} reproduções nos últimos 30 dias
            {a.pais ? `, ${a.pais}` : ''}
          </p>
        </div>
      </header>
      <div className="barra-acoes">
        <BotaoTocarLista lista={musicas} />
        <button className={`botao ${dados.seguindo ? 'botao-fantasma' : 'botao-contorno'}`} onClick={seguir} aria-pressed={dados.seguindo}>
          {dados.seguindo ? <><UserCheck size={18} /> Seguindo</> : <><UserPlus size={18} /> Seguir</>}
        </button>
      </div>
      {a.bio && <p className="bio">{a.bio}</p>}
      <h2 className="titulo-secao">Músicas</h2>
      {musicas.length ? <ListaFaixas itens={musicas.map((m: any) => ({ musica: m, extra: numero(m.reproducoes) }))} colunaExtra="Reproduções" /> : <Vazio titulo="Nenhuma música disponível" texto="Pode haver faixas ocultas pela classificação etária do seu perfil." />}
      {dados.albuns.length > 0 && <Prateleira titulo="Álbuns">{dados.albuns.map((al: any) => <CartaoAlbum key={al.id} a={al} />)}</Prateleira>}
      {dados.relacionados.length > 0 && (
        <Prateleira titulo="Quem ouve este artista também ouve">
          {dados.relacionados.map((r: any) => <CartaoArtista key={r.artista.id} a={r.artista} legenda={`${r.ouvintesEmComum} ${r.ouvintesEmComum === 1 ? 'ouvinte' : 'ouvintes'} em comum`} />)}
        </Prateleira>
      )}
    </div>
  );
}

export function PaginaAlbum() {
  const { id = '' } = useParams();
  const { dados, carregando, erro, recarregar } = useDados<any>(`/albuns/${id}`, [id]);
  if (carregando && !dados) return <div className="pagina"><Carregando /></div>;
  if (erro) return <div className="pagina"><Erro texto={erro} tentar={recarregar} /></div>;
  const al = dados.album;
  const faixas: Musica[] = dados.faixas;
  const total = faixas.reduce((s, m) => s + (m.duracaoSeg || 0), 0);
  return (
    <div className="pagina">
      <header className="hero">
        <Capa src={al.capaUrl} alt={al.titulo} icone="album" className="hero-capa" />
        <div className="hero-textos">
          <span className="hero-tipo">Álbum</span>
          <h1 className="hero-titulo">{al.titulo}</h1>
          <p className="texto-suave">
            {dados.artistas.map((a: any, i: number) => <span key={a.id}>{i > 0 && ', '}<Link to={`/artista/${a.id}`}>{a.nome}</Link></span>)}
            {al.ano ? `, ${al.ano}` : ''}, {faixas.length} {faixas.length === 1 ? 'faixa' : 'faixas'}, {tempo(total)}
          </p>
        </div>
      </header>
      <div className="barra-acoes"><BotaoTocarLista lista={faixas} /></div>
      {dados.ocultas > 0 && <p className="aviso-inline">{dados.ocultas} {dados.ocultas === 1 ? 'faixa oculta' : 'faixas ocultas'} pela classificação etária do seu perfil.</p>}
      {faixas.length ? <ListaFaixas itens={faixas.map((m) => ({ musica: m }))} mostrarAlbum={false} /> : <Vazio titulo="Este álbum não tem faixas disponíveis" />}
    </div>
  );
}

const CAMPOS_FIXOS = new Set(['id', 'titulo', 'duracaoSeg', 'explicito', 'idioma', 'audioUrl', 'letra', 'criadoEm', 'atualizadoEm', 'capaUrl',
  'fonte', 'fonteId', 'previa', 'licenca', 'linkOriginal', 'origem', 'importadaPor', 'canvas']);
const NOMES_CAMPOS: Record<string, string> = { bpm: 'BPM', tom: 'Tom', versao: 'Versão', gravacao: 'Gravação', isrc: 'ISRC', dataLancamento: 'Lançamento', ano: 'Ano', formato: 'Formato' };

export function PaginaMusica() {
  const { id = '' } = useParams();
  const { usuario } = useAuth();
  const { dados, carregando, erro, recarregar } = useDados<any>(`/musicas/${id}`, [id]);
  const recs = useDados<any[]>(`/musicas/${id}/tambem-ouviram`, [id]);
  const player = usePlayer();
  if (carregando && !dados) return <div className="pagina"><Carregando /></div>;
  if (erro) return <div className="pagina"><Erro texto={erro} tentar={recarregar} /></div>;
  const m = dados.musica;
  const musica: Musica = { ...m, artistas: dados.artistas, album: dados.album };
  const ativa = player.atual?.id === m.id;
  const extras = Object.entries(m).filter(([k, v]) => !CAMPOS_FIXOS.has(k) && v !== null && v !== '' && (typeof v !== 'object' || Array.isArray(v)));
  const formatar = (v: any) => (Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v));
  return (
    <div className="pagina">
      <header className="hero">
        <Capa src={capaDe(musica)} alt={m.titulo} className="hero-capa" />
        <div className="hero-textos">
          <span className="hero-tipo">Música {m.explicito && <SeloExplicito />} {m.previa && <SeloPrevia />}</span>
          <h1 className="hero-titulo">{m.titulo}</h1>
          <p className="texto-suave">
            <LinksArtistas m={musica} />
            {dados.album && <>, <Link to={`/album/${dados.album.id}`}>{dados.album.titulo}</Link></>}
            , {tempo(m.duracaoSeg)}
          </p>
        </div>
      </header>
      <div className="barra-acoes">
        <button className="botao-play botao-play-grande" onClick={() => (ativa ? player.alternar() : player.tocar(musica))} aria-label={ativa && player.tocando ? 'Pausar' : 'Tocar'}>
          {ativa && player.tocando ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
        </button>
        <BotaoCurtir m={musica} tamanho={24} />
        <MenuFaixa m={musica} />
        <span className="texto-suave"><Users size={16} /> {dados.ouvintes} {dados.ouvintes === 1 ? 'ouvinte' : 'ouvintes'}{dados.minhasReproducoes ? `, você ouviu ${dados.minhasReproducoes}×` : ''}</span>
      </div>

      <div className="musica-grade">
        <section className="musica-letra">
          <h2 className="titulo-secao">Letra</h2>
          {m.letra ? <pre className="letra">{m.letra}</pre> : <p className="texto-suave">A letra desta música ainda não foi cadastrada.{usuario?.perfil === 'ADMIN' && <> Você pode incluí-la em <Link to={`/admin/musicas?editar=${m.id}`}>Administração</Link>.</>}</p>}
        </section>
        <aside className="musica-ficha">
          <h2 className="titulo-secao">Ficha técnica</h2>
          <dl>
            <dt>{dados.artistas.length > 1 ? 'Artistas' : 'Artista'}</dt>
            <dd>{[...dados.artistas].sort((a: any, b: any) => a.ordem - b.ordem).map((a: any) => <div key={a.id}><Link to={`/artista/${a.id}`}>{a.nome}</Link>{a.papel === 'participacao' && <span className="texto-suave"> (participação)</span>}</div>)}</dd>
            {dados.produtores.length > 0 && <><dt>Produção</dt><dd>{dados.produtores.map((p: any) => p.nome).join(', ')}</dd></>}
            {dados.album && <><dt>Álbum</dt><dd><Link to={`/album/${dados.album.id}`}>{dados.album.titulo}</Link>{dados.album.ano ? `, ${dados.album.ano}` : ''}{dados.album.faixa ? `, faixa ${dados.album.faixa}` : ''}</dd></>}
            {m.idioma && <><dt>Idioma</dt><dd>{m.idioma}</dd></>}
            {extras.map(([k, v]) => <div key={k} className="dl-par"><dt>{NOMES_CAMPOS[k] ?? k}</dt><dd>{formatar(v)}</dd></div>)}
            {dados.tags.length > 0 && <><dt>Tags</dt><dd className="chips">{dados.tags.map((t: string) => <Link key={t} className="chip" to={`/genero/${encodeURIComponent(t)}`}>{t}</Link>)}</dd></>}
            {m.licenca && <><dt>Origem do áudio</dt><dd className="pequeno">{m.licenca} {m.linkOriginal && <a href={m.linkOriginal} target="_blank" rel="noreferrer">Abrir original <ExternalLink size={12} /></a>}</dd></>}
          </dl>
        </aside>
      </div>

      <section>
        <h2 className="titulo-secao">Quem ouviu esta música também ouviu</h2>
        <p className="texto-suave pequeno">Calculado pela consulta Q2: parte desta música, chega aos ouvintes pelo relacionamento ESCUTA e volta às outras músicas que eles ouvem.</p>
        {recs.carregando ? <Carregando /> : (recs.dados?.length ?? 0) === 0
          ? <p className="texto-suave">Ainda não há ouvintes suficientes desta música, ou você já ouviu tudo o que eles ouvem.</p>
          : <div className="prateleira-itens">{recs.dados!.map((r) => <CartaoMusica key={r.musica.id} m={r.musica} contexto={recs.dados!.map((x) => x.musica)} legenda={`${r.ouvintesEmComum} ${r.ouvintesEmComum === 1 ? 'ouvinte' : 'ouvintes'} em comum`} />)}</div>}
      </section>
    </div>
  );
}
