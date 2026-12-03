import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Search, X, Play, Loader2, ExternalLink, Download } from 'lucide-react';
import { api, tempo, type Musica } from '../lib/api';
import { useAuth, useAviso, useDados } from '../lib/contextos';
import { usePlayer } from '../lib/player';
import { Abas, Cabecalho, Capa, Carregando, Erro, Prateleira, SeloExplicito, SeloPrevia, Vazio } from '../componentes/base';
import { CartaoAlbum, CartaoArtista, ListaFaixas } from '../componentes/faixas';

type Aba = 'tudo' | 'musicas' | 'artistas' | 'albuns' | 'externas';

export function Buscar() {
  const { usuario } = useAuth();
  const [params, setParams] = useSearchParams();
  const [texto, setTexto] = useState(params.get('q') ?? '');
  const [aba, setAba] = useState<Aba>((params.get('aba') as Aba) || 'tudo');
  const [resultado, setResultado] = useState<{ musicas: Musica[]; artistas: any[]; albuns: any[] } | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState('');
  const generos = useDados<{ nome: string; musicas: number; capaUrl?: string }[]>('/generos');
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = texto.trim();
    const t = setTimeout(async () => {
      setParams(q ? { q, ...(aba !== 'tudo' ? { aba } : {}) } : {}, { replace: true });
      if (!q) { setResultado(null); return; }
      setBuscando(true); setErro('');
      try { setResultado(await api(`/busca?q=${encodeURIComponent(q)}`)); } catch (e: any) { setErro(e.message); } finally { setBuscando(false); }
    }, 250);
    return () => clearTimeout(t);
  }, [texto]);

  const abas: { id: Aba; rotulo: string }[] = [
    { id: 'tudo', rotulo: 'Tudo' }, { id: 'musicas', rotulo: 'Músicas' }, { id: 'artistas', rotulo: 'Artistas' }, { id: 'albuns', rotulo: 'Álbuns' },
    ...(usuario?.maior ? [{ id: 'externas' as Aba, rotulo: 'Fontes externas' }] : []),
  ];
  const nada = resultado && !resultado.musicas.length && !resultado.artistas.length && !resultado.albuns.length;

  return (
    <div className="pagina">
      <div className="busca-campo">
        <Search aria-hidden size={20} />
        <input ref={campo} type="search" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus
          placeholder="O que você quer ouvir? Músicas, artistas ou álbuns" aria-label="Buscar músicas, artistas e álbuns" />
        {buscando ? <Loader2 className="girando" size={18} /> : texto && <button className="icone-botao" onClick={() => { setTexto(''); campo.current?.focus(); }} aria-label="Limpar busca"><X size={18} /></button>}
      </div>

      {!texto.trim() && (
        <>
          <h2 className="titulo-secao">Navegue por gênero</h2>
          {generos.carregando ? <Carregando /> : (
            <div className="grade-generos grade-generos-completa">
              {(generos.dados ?? []).map((g, i) => (
                <Link key={g.nome} to={`/genero/${encodeURIComponent(g.nome)}`} className={`genero genero-${i % 6}`}>
                  <span>{g.nome}</span><small>{g.musicas} {g.musicas === 1 ? 'música' : 'músicas'}</small>
                  {g.capaUrl && <img src={g.capaUrl} alt="" loading="lazy" />}
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {texto.trim() && (
        <>
          <Abas abas={abas} atual={aba} aoMudar={setAba} />
          {erro && <Erro texto={erro} />}
          {aba === 'externas' ? <BuscaExterna termo={texto.trim()} /> : nada ? (
            <Vazio titulo={`Nada encontrado para “${texto.trim()}”`} texto="Confira a grafia ou tente outro termo. A busca ignora acentos e tolera pequenos erros de digitação."
              acao={usuario?.maior ? <button className="botao botao-fantasma" onClick={() => setAba('externas')}>Procurar nas fontes externas</button> : undefined} />
          ) : resultado && (
            <>
              {(aba === 'tudo' || aba === 'musicas') && resultado.musicas.length > 0 && (
                <section>
                  {aba === 'tudo' && <h2 className="titulo-secao">Músicas</h2>}
                  <ListaFaixas itens={(aba === 'tudo' ? resultado.musicas.slice(0, 6) : resultado.musicas).map((m) => ({ musica: m }))} />
                </section>
              )}
              {(aba === 'tudo' || aba === 'artistas') && resultado.artistas.length > 0 && (
                <Prateleira titulo="Artistas">{resultado.artistas.map((a) => <CartaoArtista key={a.id} a={a} />)}</Prateleira>
              )}
              {(aba === 'tudo' || aba === 'albuns') && resultado.albuns.length > 0 && (
                <Prateleira titulo="Álbuns">{resultado.albuns.map((a) => <CartaoAlbum key={a.id} a={a} />)}</Prateleira>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function BuscaExterna({ termo }: { termo: string }) {
  const [dados, setDados] = useState<{ faixas: any[]; erros: string[] } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [importando, setImportando] = useState<string | null>(null);
  const player = usePlayer();
  const avisar = useAviso();
  useEffect(() => {
    setCarregando(true);
    const t = setTimeout(() => api(`/busca/externa?q=${encodeURIComponent(termo)}`).then(setDados).catch((e) => setDados({ faixas: [], erros: [e.message] })).finally(() => setCarregando(false)), 300);
    return () => clearTimeout(t);
  }, [termo]);

  const tocar = async (f: any) => {
    setImportando(f.id);
    try {
      const r = await api<{ id: string; nova: boolean }>('/busca/externa/importar', { corpo: { fonte: f.fonte, fonteId: f.fonteId } });
      const det = await api<any>(`/musicas/${r.id}`);
      player.tocar({ ...det.musica, artistas: det.artistas, album: det.album });
      if (r.nova) avisar(`“${f.titulo}” foi incorporada ao catálogo e ao grafo.`);
      setDados((d) => d && { ...d, faixas: d.faixas.map((x) => (x.id === f.id ? { ...x, jaImportada: true } : x)) });
    } catch (e: any) { avisar(e.message, 'erro'); } finally { setImportando(null); }
  };

  if (carregando) return <Carregando texto="Consultando Audius e Deezer..." />;
  return (
    <section>
      <p className="texto-suave pequeno">Faixas completas vêm do Audius, publicadas pelos próprios artistas. Da Deezer vêm prévias oficiais de 30 segundos. Ao tocar, a faixa passa a fazer parte do catálogo do EKKO.</p>
      {dados?.erros?.map((e) => <Erro key={e} texto={e} />)}
      {dados && dados.faixas.length === 0 && <Vazio titulo="Nenhum resultado nas fontes externas" />}
      <div className="lista-externa">
        {dados?.faixas.map((f) => (
          <div key={f.id} className="externa">
            <Capa src={f.capaUrl} tamanho={48} />
            <div className="externa-textos">
              <strong>{f.titulo}</strong>
              <span className="texto-suave">{f.explicito && <SeloExplicito />}{f.previa && <SeloPrevia />}{f.artista}{f.album ? `, ${f.album}` : ''}</span>
            </div>
            <span className={`fonte fonte-${f.fonte}`}>{f.fonte === 'audius' ? 'Audius, completa' : 'Deezer, prévia'}</span>
            <span className="texto-suave lf-tempo">{tempo(f.previa ? 30 : f.duracaoSeg)}</span>
            {f.link && <a className="icone-botao" href={f.link} target="_blank" rel="noreferrer" aria-label={`Abrir “${f.titulo}” no ${f.fonte}`}><ExternalLink size={16} /></a>}
            <button className="botao botao-primario botao-pequeno" onClick={() => tocar(f)} disabled={importando === f.id}>
              {importando === f.id ? <Loader2 className="girando" size={16} /> : f.jaImportada ? <Play size={16} fill="currentColor" /> : <Download size={16} />}
              {f.jaImportada ? 'Tocar' : 'Importar e tocar'}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Genero() {
  const { nome = '' } = useParams();
  const { dados, carregando, erro, recarregar } = useDados<{ musica: Musica; reproducoes: number }[]>(`/generos/${encodeURIComponent(nome)}`, [nome]);
  const player = usePlayer();
  const lista = dados?.map((d) => d.musica) ?? [];
  return (
    <div className="pagina">
      <Cabecalho titulo={nome} subtitulo={dados ? `${dados.length} ${dados.length === 1 ? 'música' : 'músicas'} com a tag “${nome}” (nó Tag ligado por TEM_TAG)` : undefined}
        acoes={lista.length > 0 && <button className="botao botao-primario" onClick={() => player.tocarLista(lista)}><Play size={18} fill="currentColor" /> Tocar</button>} />
      {carregando ? <Carregando /> : erro ? <Erro texto={erro} tentar={recarregar} /> : lista.length === 0
        ? <Vazio titulo="Nenhuma música neste gênero" texto="Pode haver músicas ocultas pela classificação etária do seu perfil." />
        : <ListaFaixas itens={dados!.map((d) => ({ musica: d.musica, extra: d.reproducoes }))} colunaExtra="Reproduções" />}
    </div>
  );
}
