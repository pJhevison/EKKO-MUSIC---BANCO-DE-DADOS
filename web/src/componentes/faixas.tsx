import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Heart, MoreHorizontal, Play, Pause, ListPlus, ListEnd, ListMusic, UserRound, Disc3, Info, Trash2, ChevronLeft, Plus, Clock3,
} from 'lucide-react';
import { api, tempo, type Musica } from '../lib/api';
import { useAviso, useBiblioteca } from '../lib/contextos';
import { usePlayer } from '../lib/player';
import { Capa, CapaMusica, LinksArtistas, SeloExplicito, SeloPrevia } from './base';

export function BotaoCurtir({ m, tamanho = 18 }: { m: Musica; tamanho?: number }) {
  const { curtidas, alternarCurtida } = useBiblioteca();
  const curtida = curtidas.has(m.id);
  return (
    <button className={`icone-botao curtir ${curtida ? 'ativo' : ''}`} aria-pressed={curtida}
      aria-label={curtida ? `Remover “${m.titulo}” das curtidas` : `Curtir “${m.titulo}”`} title={curtida ? 'Remover das curtidas' : 'Curtir'}
      onClick={(e) => { e.stopPropagation(); alternarCurtida(m.id); }}>
      <Heart size={tamanho} fill={curtida ? 'currentColor' : 'none'} />
    </button>
  );
}

export function useAdicionarAPlaylist() {
  const avisar = useAviso();
  const { recarregarPlaylists } = useBiblioteca();
  return async (playlistId: string, nome: string, m: Musica) => {
    try {
      await api(`/playlists/${playlistId}/faixas`, { corpo: { musicaId: m.id } });
      avisar(`Adicionada a “${nome}”`);
      recarregarPlaylists();
      window.dispatchEvent(new CustomEvent('ekko:playlist-alterada', { detail: playlistId }));
    } catch (e: any) {
      avisar(e.message, e.status === 409 ? 'info' : 'erro');
    }
  };
}

interface MenuProps { m: Musica; aoRemover?: () => void; rotuloRemover?: string; }

export function MenuFaixa({ m, aoRemover, rotuloRemover = 'Remover desta playlist' }: MenuProps) {
  const [aberto, setAberto] = useState(false);
  const [modo, setModo] = useState<'principal' | 'playlists'>('principal');
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const botao = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const player = usePlayer();
  const { playlists, recarregarPlaylists } = useBiblioteca();
  const adicionar = useAdicionarAPlaylist();
  const avisar = useAviso();
  const navegar = useNavigate();

  useLayoutEffect(() => {
    if (!aberto || !botao.current) return;
    const r = botao.current.getBoundingClientRect();
    const altura = menu.current?.offsetHeight ?? 320;
    const largura = 260;
    setPos({
      top: r.bottom + altura + 8 > window.innerHeight ? Math.max(8, r.top - altura - 4) : r.bottom + 4,
      left: Math.max(8, Math.min(r.right - largura, window.innerWidth - largura - 8)),
    });
  }, [aberto, modo]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node) && !botao.current?.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus(); } };
    document.addEventListener('mousedown', fora); window.addEventListener('keydown', tecla);
    window.addEventListener('scroll', () => setAberto(false), { once: true, capture: true });
    return () => { document.removeEventListener('mousedown', fora); window.removeEventListener('keydown', tecla); };
  }, [aberto]);

  const fechar = () => { setAberto(false); setModo('principal'); };
  const criarENovaPlaylist = async () => {
    const nome = window.prompt('Nome da nova playlist:', m.titulo);
    if (!nome?.trim()) return;
    try {
      const r = await api<{ id: string }>('/playlists', { corpo: { nome: nome.trim() } });
      await adicionar(r.id, nome.trim(), m);
      recarregarPlaylists();
    } catch (e: any) { avisar(e.message, 'erro'); }
  };

  const item = (icone: ReactNode, rotulo: string, acao: () => void, perigo = false) => (
    <button role="menuitem" className={`menu-item ${perigo ? 'perigo' : ''}`} onClick={() => { acao(); if (modo === 'principal') fechar(); }}>{icone}<span>{rotulo}</span></button>
  );

  return (
    <>
      <button ref={botao} className="icone-botao menu-gatilho" aria-haspopup="menu" aria-expanded={aberto} aria-label={`Mais opções para “${m.titulo}”`}
        onClick={(e) => { e.stopPropagation(); setAberto((a) => !a); setModo('principal'); }}>
        <MoreHorizontal size={18} />
      </button>
      {aberto && (
        <div ref={menu} className="menu" role="menu" style={{ top: pos.top, left: pos.left }} onClick={(e) => e.stopPropagation()}>
          {modo === 'principal' ? (
            <>
              {item(<ListPlus size={16} />, 'Tocar em seguida', () => player.tocarEmSeguida(m))}
              {item(<ListEnd size={16} />, 'Adicionar à fila', () => player.adicionarAFila(m))}
              <button role="menuitem" className="menu-item" onClick={() => setModo('playlists')}><ListMusic size={16} /><span>Adicionar à playlist</span></button>
              <hr />
              {m.artistas[0] && item(<UserRound size={16} />, 'Ir para o artista', () => navegar(`/artista/${m.artistas[0].id}`))}
              {m.album && item(<Disc3 size={16} />, 'Ir para o álbum', () => navegar(`/album/${m.album!.id}`))}
              {item(<Info size={16} />, 'Ver detalhes e letra', () => navegar(`/musica/${m.id}`))}
              {aoRemover && <><hr />{item(<Trash2 size={16} />, rotuloRemover, aoRemover, true)}</>}
            </>
          ) : (
            <>
              <button className="menu-item" onClick={() => setModo('principal')}><ChevronLeft size={16} /><span>Voltar</span></button>
              <hr />
              <button className="menu-item" onClick={() => { criarENovaPlaylist(); fechar(); }}><Plus size={16} /><span>Nova playlist</span></button>
              <div className="menu-rolagem">
                {playlists.length === 0 && <p className="menu-vazio">Você ainda não tem playlists.</p>}
                {playlists.map((p) => (
                  <button key={p.playlist.id} className="menu-item" onClick={() => { adicionar(p.playlist.id, p.playlist.nome, m); fechar(); }}>
                    <ListMusic size={16} /><span>{p.playlist.nome}{p.papel === 'colaborador' && <small className="texto-suave"> (colaboração)</small>}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

export interface ItemLista { musica: Musica; extra?: ReactNode; chave?: string; }

export function ListaFaixas({ itens, contexto, mostrarAlbum = true, numerar = true, aoRemover, rotuloRemover, colunaExtra, ordenavel }: {
  itens: ItemLista[]; contexto?: Musica[]; mostrarAlbum?: boolean; numerar?: boolean;
  aoRemover?: (m: Musica, i: number) => void; rotuloRemover?: string; colunaExtra?: string;
  ordenavel?: (de: number, para: number) => void;
}) {
  const player = usePlayer();
  const lista = contexto ?? itens.map((i) => i.musica);
  const [arrastando, setArrastando] = useState<number | null>(null);
  const tocar = (i: number) => {
    const m = itens[i].musica;
    if (player.atual?.id === m.id) player.alternar();
    else player.tocarLista(lista, lista.findIndex((x) => x.id === m.id));
  };
  return (
    <div className={`lista-faixas ${mostrarAlbum ? '' : 'sem-album'} ${colunaExtra ? 'com-extra' : ''}`} role="table" aria-label="Lista de músicas">
      <div className="lf-linha lf-cabecalho" role="row">
        <span role="columnheader">#</span><span role="columnheader">Título</span>
        {mostrarAlbum && <span role="columnheader" className="lf-album">Álbum</span>}
        {colunaExtra && <span role="columnheader" className="lf-extra">{colunaExtra}</span>}
        <span role="columnheader" className="lf-duracao"><Clock3 size={15} aria-label="Duração" /></span>
      </div>
      {itens.map((it, i) => {
        const m = it.musica;
        const ativa = player.atual?.id === m.id;
        return (
          <div key={it.chave ?? `${m.id}-${i}`} role="row" tabIndex={0}
            className={`lf-linha ${ativa ? 'ativa' : ''} ${arrastando === i ? 'arrastando' : ''}`}
            onDoubleClick={() => tocar(i)} onKeyDown={(e) => { if (e.key === 'Enter') tocar(i); }}
            draggable={!!ordenavel} onDragStart={() => setArrastando(i)} onDragEnd={() => setArrastando(null)}
            onDragOver={(e) => { if (ordenavel) e.preventDefault(); }}
            onDrop={() => { if (ordenavel && arrastando !== null && arrastando !== i) ordenavel(arrastando, i); setArrastando(null); }}>
            <span className="lf-num" role="cell">
              <span className="lf-indice">{ativa && player.tocando ? <span className="equalizador" aria-label="Tocando"><i /><i /><i /></span> : numerar ? i + 1 : ''}</span>
              <button className="icone-botao lf-tocar" onClick={() => tocar(i)} aria-label={ativa && player.tocando ? `Pausar ${m.titulo}` : `Tocar ${m.titulo}`}>
                {ativa && player.tocando ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
              </button>
            </span>
            <span className="lf-titulo" role="cell">
              <CapaMusica m={m} tamanho={40} />
              <span className="lf-textos">
                <Link to={`/musica/${m.id}`} className="lf-nome">{m.titulo}</Link>
                <span className="lf-sub">{m.explicito && <SeloExplicito />}{m.previa && <SeloPrevia />}<LinksArtistas m={m} /></span>
              </span>
            </span>
            {mostrarAlbum && <span className="lf-album texto-suave" role="cell">{m.album ? <Link to={`/album/${m.album.id}`}>{m.album.titulo}</Link> : '—'}</span>}
            {colunaExtra && <span className="lf-extra texto-suave" role="cell">{it.extra}</span>}
            <span className="lf-duracao" role="cell">
              <BotaoCurtir m={m} />
              <span className="texto-suave lf-tempo">{tempo(m.previa ? 30 : m.duracaoSeg)}</span>
              <MenuFaixa m={m} aoRemover={aoRemover ? () => aoRemover(m, i) : undefined} rotuloRemover={rotuloRemover} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function CartaoMusica({ m, contexto, legenda }: { m: Musica; contexto?: Musica[]; legenda?: ReactNode }) {
  const player = usePlayer();
  const ativa = player.atual?.id === m.id;
  const tocar = () => {
    if (ativa) return player.alternar();
    const lista = contexto ?? [m];
    player.tocarLista(lista, Math.max(0, lista.findIndex((x) => x.id === m.id)));
  };
  return (
    <article className={`cartao ${ativa ? 'ativo' : ''}`}>
      <div className="cartao-capa">
        <CapaMusica m={m} />
        <button className="botao-play-flutuante" onClick={tocar} aria-label={ativa && player.tocando ? `Pausar ${m.titulo}` : `Tocar ${m.titulo}`}>
          {ativa && player.tocando ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
        </button>
      </div>
      <Link to={`/musica/${m.id}`} className="cartao-titulo">{m.titulo}</Link>
      <div className="cartao-sub">{m.explicito && <SeloExplicito />}{m.previa && <SeloPrevia />}<LinksArtistas m={m} /></div>
      {legenda && <div className="cartao-legenda">{legenda}</div>}
    </article>
  );
}

export function CartaoArtista({ a, legenda }: { a: { id: string; nome: string; imagemUrl?: string | null }; legenda?: ReactNode }) {
  return (
    <Link to={`/artista/${a.id}`} className="cartao cartao-artista">
      <div className="cartao-capa"><Capa src={a.imagemUrl} alt={a.nome} redonda icone="artista" /></div>
      <span className="cartao-titulo">{a.nome}</span>
      <span className="cartao-sub">{legenda ?? 'Artista'}</span>
    </Link>
  );
}

export function CartaoAlbum({ a }: { a: { id: string; titulo: string; capaUrl?: string | null; ano?: number | null; artistas?: string[] } }) {
  return (
    <Link to={`/album/${a.id}`} className="cartao">
      <div className="cartao-capa"><Capa src={a.capaUrl} alt={a.titulo} icone="album" /></div>
      <span className="cartao-titulo">{a.titulo}</span>
      <span className="cartao-sub">{a.artistas?.length ? a.artistas.join(', ') : 'Álbum'}{a.ano ? <span className="texto-suave">, {a.ano}</span> : null}</span>
    </Link>
  );
}
