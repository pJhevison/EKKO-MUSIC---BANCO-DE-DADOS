import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  Home, Search, Compass, Library, Heart, History, Plus, Shield, LogOut, UserRound, HelpCircle, Play, Pause, SkipBack, SkipForward,
  Shuffle, Repeat, Repeat1, Volume2, VolumeX, Volume1, ListMusic, Disc3, DatabaseZap, X, ChevronUp, ChevronDown, Trash2, Loader2, ExternalLink,
} from 'lucide-react';
import { api, capaDe, dataHora, tempo, urlCanvas } from '../lib/api';
import { useAuth, useAviso, useBiblioteca } from '../lib/contextos';
import { usePlayer } from '../lib/player';
import { Capa, CapaMusica, LinksArtistas, SeloExplicito, SeloPrevia } from './base';
import { BotaoCurtir, MenuFaixa } from './faixas';
import { CanvasTocando, Espectro, Marca, MotorDeEnergia, PreviaLetra } from './visual';

type Painel = 'tocando' | 'fila' | 'banco' | null;

export function Estrutura() {
  const [painel, setPainel] = useState<Painel>(() => (localStorage.getItem('ekko.painel') as Painel) || null);
  const local = useLocation();
  const conteudo = useRef<HTMLElement>(null);
  useEffect(() => { localStorage.setItem('ekko.painel', painel ?? ''); }, [painel]);
  useEffect(() => { conteudo.current?.scrollTo({ top: 0 }); }, [local.pathname]);
  const alternarPainel = (p: Painel) => setPainel((atual) => (atual === p ? null : p));
  return (
    <div className={`app ${painel ? 'com-painel' : ''}`}>
      <a href="#conteudo" className="pular-link">Pular para o conteúdo</a>
      <MotorDeEnergia />
      <BarraLateral />
      <main id="conteudo" ref={conteudo} className="conteudo" tabIndex={-1}><Outlet /></main>
      {painel && (
        <aside className="painel-direito" aria-label="Painel lateral">
          {painel === 'tocando' && <PainelTocando fechar={() => setPainel(null)} />}
          {painel === 'fila' && <PainelFila fechar={() => setPainel(null)} />}
          {painel === 'banco' && <PainelBanco fechar={() => setPainel(null)} />}
        </aside>
      )}
      <BarraPlayer painel={painel} alternarPainel={alternarPainel} />
      <NavegacaoMovel />
    </div>
  );
}

function BarraLateral() {
  const { usuario, sair } = useAuth();
  const { playlists, recarregarPlaylists } = useBiblioteca();
  const navegar = useNavigate();
  const avisar = useAviso();
  const novaPlaylist = async () => {
    try {
      const r = await api<{ id: string }>('/playlists', { corpo: { nome: `Minha playlist nº ${playlists.filter((p) => p.papel === 'dono').length + 1}` } });
      await recarregarPlaylists();
      avisar('Playlist criada. Dê um nome a ela.');
      navegar(`/playlist/${r.id}?editar=1`);
    } catch (e: any) { avisar(e.message, 'erro'); }
  };
  return (
    <nav className="barra-lateral" aria-label="Navegação principal">
      <Link to="/" className="barra-marca"><Marca /></Link>
      <div className="nav-grupo">
        <NavLink to="/" end className="nav-item"><Home size={20} /> Início</NavLink>
        <NavLink to="/buscar" className="nav-item"><Search size={20} /> Buscar</NavLink>
        <NavLink to="/descobrir" className="nav-item"><Compass size={20} /> Descobrir</NavLink>
        <NavLink to="/biblioteca" className="nav-item"><Library size={20} /> Biblioteca</NavLink>
      </div>
      <div className="nav-grupo nav-biblioteca">
        <div className="nav-titulo">
          <span>Suas playlists</span>
          <button className="icone-botao" onClick={novaPlaylist} aria-label="Criar playlist" title="Criar playlist"><Plus size={18} /></button>
        </div>
        <NavLink to="/curtidas" className="nav-item nav-item-pequeno"><span className="mini-capa curtidas"><Heart size={14} fill="currentColor" /></span> Músicas curtidas</NavLink>
        <NavLink to="/historico" className="nav-item nav-item-pequeno"><span className="mini-capa"><History size={14} /></span> Histórico</NavLink>
        <div className="nav-playlists">
          {playlists.map((p) => (
            <NavLink key={p.playlist.id} to={`/playlist/${p.playlist.id}`} className="nav-item nav-item-pequeno">
              <Capa src={p.capas[0]} tamanho={28} icone="album" />
              <span className="nav-pl-texto"><span>{p.playlist.nome}</span><small>{p.papel === 'dono' ? 'Sua' : `de ${p.dono}`}{p.playlist.colaborativa ? ', colaborativa' : ''}</small></span>
            </NavLink>
          ))}
        </div>
      </div>
      <div className="nav-rodape">
        {usuario?.perfil === 'ADMIN' && <NavLink to="/admin" className="nav-item nav-admin"><Shield size={18} /> Administração</NavLink>}
        <NavLink to="/perfil" className="nav-item nav-item-pequeno"><UserRound size={18} /> {usuario?.nome.split(' ')[0]}</NavLink>
        <NavLink to="/ajuda" className="nav-item nav-item-pequeno"><HelpCircle size={18} /> Ajuda</NavLink>
        <button className="nav-item nav-item-pequeno" onClick={sair}><LogOut size={18} /> Sair</button>
      </div>
    </nav>
  );
}

function NavegacaoMovel() {
  const { usuario } = useAuth();
  return (
    <nav className="nav-movel" aria-label="Navegação">
      <NavLink to="/" end><Home size={22} /><span>Início</span></NavLink>
      <NavLink to="/buscar"><Search size={22} /><span>Buscar</span></NavLink>
      <NavLink to="/descobrir"><Compass size={22} /><span>Descobrir</span></NavLink>
      <NavLink to="/biblioteca"><Library size={22} /><span>Biblioteca</span></NavLink>
      {usuario?.perfil === 'ADMIN' ? <NavLink to="/admin"><Shield size={22} /><span>Admin</span></NavLink> : <NavLink to="/perfil"><UserRound size={22} /><span>Perfil</span></NavLink>}
    </nav>
  );
}

function BarraPlayer({ painel, alternarPainel }: { painel: Painel; alternarPainel: (p: Painel) => void }) {
  const p = usePlayer();
  const m = p.atual;
  const [arrastando, setArrastando] = useState<number | null>(null);
  const posicao = arrastando ?? p.tempo;
  const IconeVolume = p.mudo || p.volume === 0 ? VolumeX : p.volume < 0.5 ? Volume1 : Volume2;
  const IconeRepetir = p.repetir === 'uma' ? Repeat1 : Repeat;
  return (
    <footer className={`barra-player ${m ? '' : 'vazia'}`} aria-label="Player">
      <Espectro />
      <div className="player-faixa">
        {m ? (
          <>
            <button className="player-capa" onClick={() => alternarPainel('tocando')} aria-label="Abrir painel Tocando agora"><CapaMusica m={m} tamanho={56} /></button>
            <div className="player-textos">
              <Link to={`/musica/${m.id}`} className="player-titulo">{m.titulo}</Link>
              <span className="player-artistas">{m.explicito && <SeloExplicito />}{m.previa && <SeloPrevia />}<LinksArtistas m={m} /></span>
            </div>
            <BotaoCurtir m={m} />
          </>
        ) : <span className="texto-suave player-dica">Escolha uma música para começar</span>}
      </div>

      <div className="player-centro">
        <div className="player-controles">
          <button className={`icone-botao ${p.aleatorio ? 'ativo' : ''}`} onClick={p.alternarAleatorio} aria-pressed={p.aleatorio} title="Aleatório" aria-label="Reprodução aleatória"><Shuffle size={18} /></button>
          <button className="icone-botao" onClick={p.anterior} disabled={!m} title="Anterior (Alt + ←)" aria-label="Faixa anterior"><SkipBack size={20} fill="currentColor" /></button>
          <button className="botao-play" onClick={p.alternar} disabled={!m} aria-label={p.tocando ? 'Pausar (barra de espaço)' : 'Tocar (barra de espaço)'}>
            {p.carregando && p.tocando ? <Loader2 className="girando" size={20} /> : p.tocando ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
          <button className="icone-botao" onClick={p.proxima} disabled={!m} title="Próxima (Alt + →)" aria-label="Próxima faixa"><SkipForward size={20} fill="currentColor" /></button>
          <button className={`icone-botao ${p.repetir !== 'nao' ? 'ativo' : ''}`} onClick={p.alternarRepetir}
            title={p.repetir === 'nao' ? 'Repetir' : p.repetir === 'fila' ? 'Repetindo a fila' : 'Repetindo a música'}
            aria-label={p.repetir === 'nao' ? 'Repetição desligada' : p.repetir === 'fila' ? 'Repetindo a fila' : 'Repetindo a música atual'}><IconeRepetir size={18} /></button>
        </div>
        <div className="player-progresso">
          <span className="tempo">{tempo(posicao)}</span>
          <input type="range" className="barra" min={0} max={Math.max(1, p.duracao)} step={0.5} value={Math.min(posicao, p.duracao || 0)} disabled={!m}
            aria-label="Posição da música" aria-valuetext={`${tempo(posicao)} de ${tempo(p.duracao)}`}
            style={{ ['--progresso' as any]: `${p.duracao ? (posicao / p.duracao) * 100 : 0}%` }}
            onChange={(e) => setArrastando(Number(e.target.value))}
            onPointerUp={() => { if (arrastando !== null) { p.buscar(arrastando); setArrastando(null); } }}
            onKeyUp={() => { if (arrastando !== null) { p.buscar(arrastando); setArrastando(null); } }} />
          <span className="tempo">{tempo(p.duracao)}</span>
        </div>
        {p.erro && <span className="player-erro" role="alert">{p.erro}</span>}
      </div>

      <div className="player-extras">
        {m && <MenuFaixa m={m} />}
        <button className={`icone-botao ${painel === 'tocando' ? 'ativo' : ''}`} onClick={() => alternarPainel('tocando')} title="Tocando agora" aria-label="Painel Tocando agora" aria-pressed={painel === 'tocando'}><Disc3 size={18} /></button>
        <button className={`icone-botao ${painel === 'fila' ? 'ativo' : ''}`} onClick={() => alternarPainel('fila')} title="Fila de reprodução" aria-label="Fila de reprodução" aria-pressed={painel === 'fila'}><ListMusic size={18} /></button>
        <button className={`icone-botao ${painel === 'banco' ? 'ativo' : ''}`} onClick={() => alternarPainel('banco')} title="Banco ao vivo: consultas Cypher das suas ações" aria-label="Banco ao vivo" aria-pressed={painel === 'banco'}><DatabaseZap size={18} /></button>
        <div className="volume">
          <button className="icone-botao" onClick={p.alternarMudo} aria-label={p.mudo ? 'Ativar som' : 'Silenciar'}><IconeVolume size={18} /></button>
          <input type="range" className="barra barra-volume" min={0} max={1} step={0.01} value={p.mudo ? 0 : p.volume} aria-label="Volume"
            style={{ ['--progresso' as any]: `${(p.mudo ? 0 : p.volume) * 100}%` }} onChange={(e) => p.definirVolume(Number(e.target.value))} />
        </div>
      </div>
    </footer>
  );
}

function CabecalhoPainel({ titulo, fechar }: { titulo: string; fechar: () => void }) {
  return (
    <div className="painel-topo">
      <h2>{titulo}</h2>
      <button className="icone-botao" onClick={fechar} aria-label="Fechar painel"><X size={18} /></button>
    </div>
  );
}

function PainelTocando({ fechar }: { fechar: () => void }) {
  const p = usePlayer();
  const m = p.atual;
  const [detalhe, setDetalhe] = useState<any>(null);
  useEffect(() => {
    setDetalhe(null);
    if (!m) return;
    api(`/musicas/${m.id}`).then(setDetalhe).catch(() => undefined);
  }, [m?.id]);
  if (!m) return <div className="painel-rolagem"><CabecalhoPainel titulo="Tocando agora" fechar={fechar} /><p className="texto-suave painel-vazio">Nada tocando no momento. Escolha uma música para ver o mini-clipe, a letra e o contador do tempo mínimo de reprodução.</p></div>;
  const progressoMinimo = Math.min(1, p.ouvido / p.minimo);
  const r = p.ultimoRegistro;
  const musica = detalhe?.musica;
  return (
    <div className="painel-rolagem">
      <CabecalhoPainel titulo="Tocando agora" fechar={fechar} />
      <CanvasTocando capa={capaDe(m)} tocando={p.tocando} video={musica?.id === m.id && musica.canvas ? urlCanvas(m.id, musica.canvas) : null}>
        <h3 className="tocando-titulo"><Link to={`/musica/${m.id}`}>{m.titulo}</Link></h3>
        <p><LinksArtistas m={m} /></p>
      </CanvasTocando>
      {musica?.id === m.id && musica.letra && <PreviaLetra key={musica.id} letra={musica.letra} />}

      <section className="bloco-tempo" aria-label={`Regra dos ${p.minimo} segundos`}>
        <div className="tempo-topo">
          <strong>Tempo ouvido nesta reprodução</strong>
          <span>{tempo(p.ouvido)}</span>
        </div>
        <div className="tempo-barra"><span style={{ width: `${progressoMinimo * 100}%` }} /></div>
        <p className="texto-suave pequeno">
          {progressoMinimo >= 1 ? `Já passou de ${p.minimo} s: ao terminar ou trocar de faixa, a reprodução entra no histórico e nas estatísticas.`
            : `A reprodução só conta a partir de ${p.minimo} s ouvidos${m.previa ? ', inclusive nas prévias' : ''}. Avançar a barra não soma tempo.`}
        </p>
        {r && (
          <p className={`registro registro-${r.status}`}>
            {r.status === 'registrado' && <>“{r.titulo}” registrada no grafo ({tempo(r.segundos)} ouvidos): OUVIU, ESCUTA e estatística do artista.</>}
            {r.status === 'descartado' && <>“{r.titulo}” não contabilizada. {r.motivo}</>}
            {r.status === 'duplicado' && <>Evento de “{r.titulo}” já registrado; o reenvio não contou de novo.</>}
            {r.status === 'pendente' && <>“{r.titulo}”: {r.motivo}</>}
            <small> {dataHora(new Date(r.em).toISOString())}</small>
          </p>
        )}
      </section>

      {musica && (
        <section className="bloco-info">
          {(musica.fonte === 'deezer' || musica.fonte === 'audius') && (
            <p className="texto-suave pequeno">
              {musica.fonte === 'deezer' ? 'Prévia oficial fornecida pela Deezer.' : 'Faixa completa publicada pelo artista no Audius.'}{' '}
              {musica.linkOriginal && <a href={musica.linkOriginal} target="_blank" rel="noreferrer">Abrir no {musica.fonte === 'deezer' ? 'Deezer' : 'Audius'} <ExternalLink size={12} /></a>}
            </p>
          )}
          {detalhe.tags?.length > 0 && <div className="chips">{detalhe.tags.map((t: string) => <Link key={t} className="chip" to={`/genero/${encodeURIComponent(t)}`}>{t}</Link>)}</div>}
          {!musica.letra && <p className="texto-suave pequeno">Letra não cadastrada para esta faixa.</p>}
        </section>
      )}
    </div>
  );
}

function PainelFila({ fechar }: { fechar: () => void }) {
  const p = usePlayer();
  const proximas = p.fila.map((m, i) => ({ m, i })).filter((x) => x.i > p.indice);
  return (
    <div className="painel-rolagem">
      <CabecalhoPainel titulo="Fila de reprodução" fechar={fechar} />
      {p.atual && (<><h4 className="painel-secao">Tocando agora</h4><ItemFila m={p.atual} i={p.indice} ativo /></>)}
      <div className="painel-secao fila-cabecalho">
        <h4>A seguir</h4>
        {proximas.length > 0 && <button className="link-suave" onClick={p.limparFila}>Limpar fila</button>}
      </div>
      {proximas.length === 0 && <p className="texto-suave painel-vazio">A fila está vazia. Use “Adicionar à fila” no menu de qualquer música.</p>}
      {proximas.map(({ m, i }) => <ItemFila key={`${m.id}-${i}`} m={m} i={i} />)}
      {p.repetir === 'fila' && p.fila.length > 0 && <p className="texto-suave pequeno painel-vazio">Repetição da fila ativada: ao terminar, volta para a primeira música.</p>}
    </div>
  );
}

function ItemFila({ m, i, ativo }: { m: any; i: number; ativo?: boolean }) {
  const p = usePlayer();
  return (
    <div className={`item-fila ${ativo ? 'ativo' : ''}`}>
      <button className="item-fila-principal" onClick={() => !ativo && p.pularPara(i)} aria-label={`Tocar ${m.titulo}`}>
        <CapaMusica m={m} tamanho={40} />
        <span className="item-fila-textos"><span className="item-fila-titulo">{m.titulo}</span><small className="texto-suave">{m.artistas.map((a: any) => a.nome).join(', ')}</small></span>
      </button>
      {!ativo && (
        <span className="item-fila-acoes">
          <button className="icone-botao" onClick={() => p.moverNaFila(i, i - 1)} disabled={i - 1 <= p.indice} aria-label="Subir na fila"><ChevronUp size={16} /></button>
          <button className="icone-botao" onClick={() => p.moverNaFila(i, i + 1)} disabled={i + 1 >= p.fila.length} aria-label="Descer na fila"><ChevronDown size={16} /></button>
          <button className="icone-botao" onClick={() => p.removerDaFila(i)} aria-label="Remover da fila"><Trash2 size={16} /></button>
        </span>
      )}
    </div>
  );
}

function PainelBanco({ fechar }: { fechar: () => void }) {
  const [itens, setItens] = useState<any[]>([]);
  const [aberto, setAberto] = useState<number | null>(null);
  const ultimo = useRef(0);
  useEffect(() => {
    let vivo = true;
    const buscar = async () => {
      try {
        const novos = await api<any[]>(`/monitor?desde=${ultimo.current}`);
        if (!vivo || !novos.length) return;
        ultimo.current = novos[novos.length - 1].seq;
        setItens((x) => [...novos.filter((n) => n.rotulo !== 'Verificar perfil').reverse(), ...x].slice(0, 80));
      } catch {  }
    };
    buscar();
    const t = setInterval(buscar, 1500);
    return () => { vivo = false; clearInterval(t); };
  }, []);
  return (
    <div className="painel-rolagem">
      <CabecalhoPainel titulo="Banco ao vivo" fechar={fechar} />
      <p className="texto-suave pequeno painel-vazio">Cada ação na interface dispara consultas Cypher no Neo4j. Elas aparecem aqui assim que são executadas.</p>
      {itens.length === 0 && <p className="texto-suave painel-vazio">Toque uma música, curta ou adicione a uma playlist.</p>}
      <ol className="lista-consultas">
        {itens.map((c) => (
          <li key={c.seq} className={/Q[1-5]/.test(c.rotulo) ? 'critica' : ''}>
            <button className="consulta-topo" onClick={() => setAberto(aberto === c.seq ? null : c.seq)} aria-expanded={aberto === c.seq}>
              <span className="consulta-rotulo">{c.rotulo}</span>
              <span className="texto-suave pequeno">{c.ms} ms, {c.linhas} {c.linhas === 1 ? 'linha' : 'linhas'}</span>
            </button>
            {aberto === c.seq && (
              <>
                <pre className="cypher">{c.cypher}</pre>
                <pre className="cypher parametros">{JSON.stringify(c.parametros, null, 1)}</pre>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
