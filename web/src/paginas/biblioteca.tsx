import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Play, Pause, Pencil, Trash2, UserPlus, Users, LogOut, Heart, History, Lock, Globe2, X } from 'lucide-react';
import { api, dataHora, tempo, type Musica } from '../lib/api';
import { useAuth, useAviso, useBiblioteca, useConfirmar, useDados } from '../lib/contextos';
import { usePlayer } from '../lib/player';
import { Abas, Cabecalho, Capa, Carregando, Erro, Modal, Vazio } from '../componentes/base';
import { CartaoArtista, ListaFaixas } from '../componentes/faixas';

export function Biblioteca() {
  const [aba, setAba] = useState<'playlists' | 'artistas'>('playlists');
  const { playlists } = useBiblioteca();
  const artistas = useDados<any[]>('/eu/artistas');
  return (
    <div className="pagina">
      <Cabecalho titulo="Sua biblioteca" />
      <div className="atalhos-biblioteca">
        <Link to="/curtidas" className="atalho atalho-curtidas"><Heart fill="currentColor" /> Músicas curtidas</Link>
        <Link to="/historico" className="atalho"><History /> Histórico de reprodução</Link>
      </div>
      <Abas abas={[{ id: 'playlists', rotulo: 'Playlists' }, { id: 'artistas', rotulo: 'Artistas que você segue' }]} atual={aba} aoMudar={setAba} />
      {aba === 'playlists' && (playlists.length === 0
        ? <Vazio titulo="Você ainda não tem playlists" texto="Crie uma pelo botão + na barra lateral ou pelo menu de qualquer música." />
        : (
          <div className="grade-cartoes">
            {playlists.map((p) => (
              <Link key={p.playlist.id} to={`/playlist/${p.playlist.id}`} className="cartao">
                <div className="cartao-capa mosaico">{p.capas.length >= 4 ? p.capas.slice(0, 4).map((c, i) => <img key={i} src={c} alt="" />) : <Capa src={p.capas[0]} icone="album" />}</div>
                <span className="cartao-titulo">{p.playlist.nome}</span>
                <span className="cartao-sub">{p.papel === 'dono' ? 'Sua' : `De ${p.dono}`}, {p.faixas} {p.faixas === 1 ? 'faixa' : 'faixas'}{p.playlist.colaborativa ? `, ${p.colaboradores} ${p.colaboradores === 1 ? 'colaborador' : 'colaboradores'}` : ''}</span>
              </Link>
            ))}
          </div>
        ))}
      {aba === 'artistas' && (artistas.carregando ? <Carregando /> : (artistas.dados?.length ?? 0) === 0
        ? <Vazio titulo="Você ainda não segue nenhum artista" texto="Abra a página de um artista e toque em Seguir." />
        : <div className="grade-cartoes">{artistas.dados!.map((a) => <CartaoArtista key={a.id} a={a} />)}</div>)}
    </div>
  );
}

export function Curtidas() {
  const { dados, carregando, erro, recarregar } = useDados<{ musica: Musica; em: string }[]>('/eu/curtidas');
  const { curtidas } = useBiblioteca();
  const player = usePlayer();
  const lista = (dados ?? []).filter((d) => curtidas.has(d.musica.id));
  return (
    <div className="pagina">
      <header className="hero hero-curtidas">
        <div className="hero-capa capa capa-curtidas"><Heart size={64} fill="currentColor" /></div>
        <div className="hero-textos">
          <span className="hero-tipo">Coleção</span>
          <h1 className="hero-titulo">Músicas curtidas</h1>
          <p className="texto-suave">{lista.length} {lista.length === 1 ? 'música' : 'músicas'} (relacionamento CURTIU)</p>
        </div>
      </header>
      <div className="barra-acoes">
        <button className="botao-play botao-play-grande" disabled={!lista.length} onClick={() => player.tocarLista(lista.map((d) => d.musica))} aria-label="Tocar curtidas"><Play size={24} fill="currentColor" /></button>
      </div>
      {carregando ? <Carregando /> : erro ? <Erro texto={erro} tentar={recarregar} /> : lista.length === 0
        ? <Vazio titulo="Nenhuma música curtida" texto="Toque no coração ao lado de qualquer música para guardá-la aqui." />
        : <ListaFaixas itens={lista.map((d) => ({ musica: d.musica, extra: dataHora(d.em) }))} colunaExtra="Curtida" />}
    </div>
  );
}

export function Historico() {
  const { minimo } = usePlayer();
  const [aba, setAba] = useState<'recentes' | 'mais'>('recentes');
  const hist = useDados<{ musica: Musica; em: string; segundos: number; origem?: string }[]>('/eu/historico');
  const mais = useDados<{ musica: Musica; total: number; ultima: string }[]>('/eu/mais-ouvidas?limite=50');
  useEffect(() => {
    const at = () => { hist.recarregar(); mais.recarregar(); };
    window.addEventListener('ekko:reproducao-registrada', at);
    return () => window.removeEventListener('ekko:reproducao-registrada', at);
  }, []);
  return (
    <div className="pagina">
      <Cabecalho titulo="Histórico de reprodução" subtitulo={`Só entram aqui as músicas ouvidas por pelo menos ${minimo} segundos.`} />
      <Abas abas={[{ id: 'recentes', rotulo: 'Tocadas recentemente' }, { id: 'mais', rotulo: 'Mais ouvidas' }]} atual={aba} aoMudar={setAba} />
      {aba === 'recentes' && (hist.carregando && !hist.dados ? <Carregando /> : hist.erro ? <Erro texto={hist.erro} /> : (hist.dados?.length ?? 0) === 0
        ? <Vazio titulo="Seu histórico está vazio" texto={`Ouça uma música por pelo menos ${minimo} segundos e ela aparecerá aqui.`} />
        : <ListaFaixas itens={hist.dados!.map((h, i) => ({ chave: `${h.musica.id}-${i}`, musica: h.musica, extra: <span title={`${tempo(h.segundos)} ouvidos${h.origem ? ' (dado de demonstração)' : ''}`}>{dataHora(h.em)}{h.origem === 'demo' && <small className="texto-suave"> demo</small>}</span> }))} colunaExtra="Quando" />)}
      {aba === 'mais' && (mais.carregando && !mais.dados ? <Carregando /> : (mais.dados?.length ?? 0) === 0
        ? <Vazio titulo="Ainda não há músicas mais ouvidas" />
        : <ListaFaixas itens={mais.dados!.map((h) => ({ musica: h.musica, extra: `${h.total}×` }))} colunaExtra="Vezes" />)}
    </div>
  );
}

export function PaginaPlaylist() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { usuario } = useAuth();
  const { dados, carregando, erro, recarregar } = useDados<any>(`/playlists/${id}`, [id]);
  const { recarregarPlaylists } = useBiblioteca();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const navegar = useNavigate();
  const player = usePlayer();
  const [editando, setEditando] = useState(params.get('editar') === '1');
  const [convidando, setConvidando] = useState(false);

  useEffect(() => {
    const at = (e: Event) => { if ((e as CustomEvent).detail === id) recarregar(); };
    window.addEventListener('ekko:playlist-alterada', at);
    return () => window.removeEventListener('ekko:playlist-alterada', at);
  }, [id]);

  if (carregando && !dados) return <div className="pagina"><Carregando /></div>;
  if (erro) return <div className="pagina"><Erro texto={erro} tentar={recarregar} /></div>;

  const pl = dados.playlist;
  const ehDono = dados.papel === 'dono';
  const podeEditar = !!dados.papel;
  const faixas: Musica[] = dados.faixas.map((f: any) => f.musica);
  const duracao = faixas.reduce((s, m) => s + (m.duracaoSeg || 0), 0);
  const tocandoEsta = player.tocando && faixas.some((m) => m.id === player.atual?.id);

  const remover = async (m: Musica) => {
    try {
      await api(`/playlists/${id}/faixas/${m.id}`, { metodo: 'DELETE' });
      recarregar(); recarregarPlaylists();
      avisar(`“${m.titulo}” removida da playlist`, 'ok', {
        rotulo: 'Desfazer',
        fn: async () => { try { await api(`/playlists/${id}/faixas`, { corpo: { musicaId: m.id } }); recarregar(); recarregarPlaylists(); } catch (e: any) { avisar(e.message, 'erro'); } },
      });
    } catch (e: any) { avisar(e.message, 'erro'); }
  };
  const reordenar = async (de: number, para: number) => {
    const nova = [...faixas]; const [x] = nova.splice(de, 1); nova.splice(para, 0, x);
    try { await api(`/playlists/${id}/ordem`, { metodo: 'PUT', corpo: { musicaIds: nova.map((m) => m.id) } }); recarregar(); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  const excluir = async () => {
    if (!(await confirmar({ titulo: `Excluir “${pl.nome}”?`, mensagem: 'A playlist será removida para você e para todos os colaboradores. Esta ação não pode ser desfeita.', confirmar: 'Excluir playlist', perigo: true }))) return;
    try { await api(`/playlists/${id}`, { metodo: 'DELETE' }); await recarregarPlaylists(); avisar('Playlist excluída'); navegar('/biblioteca'); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  const removerColaborador = async (c: any) => {
    const sair = c.id === usuario?.id;
    if (!(await confirmar({ titulo: sair ? 'Sair desta playlist?' : `Remover ${c.nome}?`, mensagem: sair ? 'Você deixará de ver e editar esta playlist.' : `${c.nome} não poderá mais adicionar nem remover músicas.`, confirmar: sair ? 'Sair' : 'Remover', perigo: true }))) return;
    try {
      await api(`/playlists/${id}/colaboradores/${c.id}`, { metodo: 'DELETE' });
      await recarregarPlaylists();
      if (sair) { avisar('Você saiu da playlist'); navegar('/biblioteca'); } else { avisar(`${c.nome} foi removido(a)`); recarregar(); }
    } catch (e: any) { avisar(e.message, 'erro'); }
  };

  return (
    <div className="pagina">
      <header className="hero">
        <div className="hero-capa cartao-capa mosaico">{dados.faixas.length >= 4
          ? dados.faixas.slice(0, 4).map((f: any) => <img key={f.musica.id} src={f.musica.capaUrl ?? f.musica.album?.capaUrl ?? ''} alt="" />)
          : <Capa src={faixas[0]?.capaUrl ?? faixas[0]?.album?.capaUrl} icone="album" />}</div>
        <div className="hero-textos">
          <span className="hero-tipo">{pl.colaborativa ? <><Users size={14} /> Playlist colaborativa</> : <><Lock size={14} /> Playlist</>}</span>
          <h1 className="hero-titulo">{pl.nome}</h1>
          {pl.descricao && <p className="texto-suave">{pl.descricao}</p>}
          <p className="texto-suave">De {dados.dono?.nome}, {faixas.length} {faixas.length === 1 ? 'faixa' : 'faixas'}, {tempo(duracao)}{dados.papel === 'colaborador' && ', você colabora'}</p>
        </div>
      </header>
      <div className="barra-acoes">
        <button className="botao-play botao-play-grande" disabled={!faixas.length} onClick={() => (tocandoEsta ? player.alternar() : player.tocarLista(faixas))} aria-label={tocandoEsta ? 'Pausar' : 'Tocar playlist'}>
          {tocandoEsta ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
        </button>
        {ehDono && <button className="botao botao-fantasma" onClick={() => setEditando(true)}><Pencil size={16} /> Editar</button>}
        {ehDono && <button className="botao botao-fantasma" onClick={() => setConvidando(true)}><UserPlus size={16} /> Convidar</button>}
        {ehDono && <button className="botao botao-fantasma perigo" onClick={excluir}><Trash2 size={16} /> Excluir</button>}
        {dados.papel === 'colaborador' && <button className="botao botao-fantasma" onClick={() => removerColaborador({ id: usuario!.id, nome: usuario!.nome })}><LogOut size={16} /> Sair da playlist</button>}
      </div>

      {(pl.colaborativa || dados.colaboradores.length > 0) && (
        <section className="colaboradores" aria-label="Pessoas nesta playlist">
          <span className="pessoa dono"><Capa redonda icone="artista" tamanho={28} /> {dados.dono?.nome} <small>dono</small></span>
          {dados.colaboradores.map((c: any) => (
            <span key={c.id} className="pessoa"><Capa redonda icone="artista" tamanho={28} /> {c.nome}
              {ehDono && <button className="icone-botao" onClick={() => removerColaborador(c)} aria-label={`Remover ${c.nome}`}><X size={14} /></button>}
            </span>
          ))}
          {ehDono && <button className="link-suave" onClick={() => setConvidando(true)}>+ Convidar</button>}
        </section>
      )}

      {dados.ocultas > 0 && <p className="aviso-inline">{dados.ocultas} {dados.ocultas === 1 ? 'faixa está oculta' : 'faixas estão ocultas'} pela classificação etária do seu perfil.</p>}
      {faixas.length === 0
        ? <Vazio titulo="Esta playlist está vazia" texto={podeEditar ? 'Use o menu de opções de qualquer música e escolha “Adicionar à playlist”.' : undefined} acao={podeEditar ? <Link to="/buscar" className="botao botao-primario">Buscar músicas</Link> : undefined} />
        : <ListaFaixas itens={dados.faixas.map((f: any) => ({ musica: f.musica, extra: f.adicionadaPor ? <span title={dataHora(f.adicionadaEm)}>{f.adicionadaPor}</span> : '—' }))}
            colunaExtra="Quem incluiu" aoRemover={podeEditar ? (m) => remover(m) : undefined} ordenavel={ehDono ? reordenar : undefined} />}
      {ehDono && faixas.length > 1 && <p className="texto-suave pequeno">Arraste as linhas para reorganizar a ordem.</p>}

      {editando && <EditarPlaylist pl={pl} fechar={() => { setEditando(false); if (params.get('editar')) setParams({}, { replace: true }); }} aoSalvar={() => { recarregar(); recarregarPlaylists(); }} temColaboradores={dados.colaboradores.length > 0} />}
      {convidando && <ConvidarColaborador id={id} fechar={() => setConvidando(false)} aoConvidar={() => { recarregar(); recarregarPlaylists(); }} />}
    </div>
  );
}

function EditarPlaylist({ pl, fechar, aoSalvar, temColaboradores }: { pl: any; fechar: () => void; aoSalvar: () => void; temColaboradores: boolean }) {
  const [nome, setNome] = useState(pl.nome);
  const [descricao, setDescricao] = useState(pl.descricao ?? '');
  const [colaborativa, setColaborativa] = useState(!!pl.colaborativa);
  const [erro, setErro] = useState('');
  const avisar = useAviso();
  const salvar = async () => {
    if (!nome.trim()) return setErro('Dê um nome à playlist.');
    try { await api(`/playlists/${pl.id}`, { metodo: 'PUT', corpo: { nome, descricao, colaborativa } }); avisar('Playlist atualizada'); aoSalvar(); fechar(); }
    catch (e: any) { setErro(e.message); }
  };
  return (
    <Modal titulo="Editar playlist" aoFechar={fechar} rodape={<><button className="botao botao-fantasma" onClick={fechar}>Cancelar</button><button className="botao botao-primario" onClick={salvar}>Salvar</button></>}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <label htmlFor="pl-nome">Nome</label>
        <input id="pl-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={100} required />
        <label htmlFor="pl-desc">Descrição</label>
        <textarea id="pl-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={300} rows={3} />
        <label className="alternador"><input type="checkbox" checked={colaborativa} onChange={(e) => setColaborativa(e.target.checked)} /> <span><Globe2 size={16} /> Playlist colaborativa: pessoas convidadas podem adicionar e remover músicas</span></label>
        {!colaborativa && temColaboradores && <p className="aviso-inline">Ao desativar, os colaboradores atuais perdem o acesso.</p>}
        {erro && <p className="erro-form" role="alert">{erro}</p>}
      </form>
    </Modal>
  );
}

function ConvidarColaborador({ id, fechar, aoConvidar }: { id: string; fechar: () => void; aoConvidar: () => void }) {
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState('');
  const avisar = useAviso();
  const convidar = async () => {
    setErro('');
    try { const c = await api<any>(`/playlists/${id}/colaboradores`, { corpo: { email } }); avisar(`${c.nome} agora colabora nesta playlist`); aoConvidar(); fechar(); }
    catch (e: any) { setErro(e.message); }
  };
  return (
    <Modal titulo="Convidar colaborador" aoFechar={fechar} rodape={<><button className="botao botao-fantasma" onClick={fechar}>Cancelar</button><button className="botao botao-primario" onClick={convidar}>Convidar</button></>}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); convidar(); }}>
        <p className="texto-suave">A pessoa poderá adicionar e remover músicas. Somente você poderá renomear, excluir e gerenciar colaboradores.</p>
        <label htmlFor="conv-email">E-mail da pessoa</label>
        <input id="conv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" required />
        <small className="texto-suave">Para testar: jovem@ekko.com ou demo01@ekko.local</small>
        {erro && <p className="erro-form" role="alert">{erro}</p>}
      </form>
    </Modal>
  );
}
