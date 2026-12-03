import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Pencil, Plus, Trash2, Search, Upload, X, Check, Film } from 'lucide-react';
import { api, numero, tempo, urlCanvas } from '../../lib/api';
import { useAviso, useConfirmar, useDados } from '../../lib/contextos';
import { Cabecalho, Capa, CapaMusica, Carregando, Erro, Modal, Paginacao, SeloExplicito, SeloPrevia } from '../../componentes/base';

function useLista(caminho: string) {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const r = useDados<any>(`${caminho}?busca=${encodeURIComponent(busca)}&pagina=${pagina}`);
  return { ...r, busca, setBusca: (b: string) => { setBusca(b); setPagina(1); }, pagina, setPagina };
}

const CampoBusca = ({ valor, mudar, rotulo }: { valor: string; mudar: (v: string) => void; rotulo: string }) => (
  <div className="filtros"><label className="campo-busca"><Search size={16} /><input value={valor} onChange={(e) => mudar(e.target.value)} placeholder={rotulo} aria-label={rotulo} /></label></div>
);

function CampoCapa({ valor, mudar }: { valor: string; mudar: (v: string) => void }) {
  const avisar = useAviso();
  const [enviando, setEnviando] = useState(false);
  const enviar = async (f?: File) => {
    if (!f) return;
    const form = new FormData(); form.append('arquivo', f);
    setEnviando(true);
    try { const r = await api<{ url: string }>('/admin/upload/capa', { form }); mudar(r.url); } catch (e: any) { avisar(e.message, 'erro'); } finally { setEnviando(false); }
  };
  return (
    <div className="campo-capa">
      <Capa src={valor || null} tamanho={64} />
      <input value={valor} onChange={(e) => mudar(e.target.value)} placeholder="URL da imagem ou envie um arquivo" aria-label="Endereço da capa" />
      <label className="botao botao-fantasma botao-pequeno">{enviando ? 'Enviando...' : <><Upload size={14} /> Enviar</>}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => enviar(e.target.files?.[0])} /></label>
    </div>
  );
}

function CampoCanvas({ musicaId, canvas, mudou }: { musicaId: string; canvas?: string | null; mudou: (c: string | null) => void }) {
  const avisar = useAviso();
  const [enviando, setEnviando] = useState(false);
  const enviar = async (f?: File) => {
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) return avisar('O vídeo deve ter no máximo 20 MB.', 'erro');
    const form = new FormData(); form.append('arquivo', f);
    setEnviando(true);
    try { const r = await api<{ canvas: string }>(`/admin/musicas/${musicaId}/canvas`, { form }); mudou(r.canvas); avisar('Mini-clipe enviado'); }
    catch (e: any) { avisar(e.message, 'erro'); } finally { setEnviando(false); }
  };
  const remover = async () => {
    try { await api(`/admin/musicas/${musicaId}/canvas`, { metodo: 'DELETE' }); mudou(null); avisar('Mini-clipe removido'); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  return (
    <div className="campo-canvas">
      {canvas ? <video src={urlCanvas(musicaId, canvas)} muted loop autoPlay playsInline aria-label="Prévia do mini-clipe" /> : <div className="campo-canvas-vazio"><Film size={20} /></div>}
      <div className="campo-canvas-textos">
        <p className="texto-suave pequeno">Vídeo curto em loop, sem som, exibido no painel “Tocando agora” (MP4 ou WEBM, até 20 MB, de preferência vertical e com 3 a 8 segundos). Use apenas vídeo próprio ou com licença livre. Sem vídeo, o painel anima a capa.</p>
        <div className="linha-botoes">
          <label className="botao botao-fantasma botao-pequeno">{enviando ? 'Enviando...' : <><Upload size={14} /> {canvas ? 'Trocar vídeo' : 'Enviar vídeo'}</>}<input type="file" accept="video/mp4,video/webm" hidden disabled={enviando} onChange={(e) => { enviar(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {canvas && <button type="button" className="botao botao-fantasma botao-pequeno perigo" onClick={remover}><X size={14} /> Remover</button>}
        </div>
      </div>
    </div>
  );
}

export function AdminMusicas() {
  const l = useLista('/admin/musicas');
  const [params, setParams] = useSearchParams();
  const [editando, setEditando] = useState<string | null>(params.get('editar'));
  const confirmar = useConfirmar();
  const avisar = useAviso();
  const excluir = async (m: any) => {
    if (!(await confirmar({ titulo: `Excluir “${m.titulo}”?`, mensagem: 'A música será removida do catálogo, das playlists e dos históricos (DETACH DELETE). Os contadores diários já registrados permanecem.', confirmar: 'Excluir música', perigo: true }))) return;
    try { await api(`/admin/musicas/${m.id}`, { metodo: 'DELETE' }); avisar('Música excluída'); l.recarregar(); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  const fechar = () => { setEditando(null); if (params.get('editar')) setParams({}, { replace: true }); };
  return (
    <>
      <Cabecalho titulo="Músicas" subtitulo={l.dados ? `${numero(l.dados.total)} músicas no catálogo` : undefined}
        acoes={<button className="botao botao-primario" onClick={() => setEditando('nova')}><Plus size={16} /> Nova música</button>} />
      <CampoBusca valor={l.busca} mudar={l.setBusca} rotulo="Buscar por título ou artista" />
      {l.carregando && !l.dados ? <Carregando /> : l.erro ? <Erro texto={l.erro} tentar={l.recarregar} /> : (
        <div className="tabela-rolagem">
          <table className="tabela">
            <thead><tr><th>Música</th><th>Duração</th><th>Origem</th><th>Tags</th><th>Produção</th><th>Letra</th><th>Plays</th><th><span className="sr">Ações</span></th></tr></thead>
            <tbody>
              {l.dados.itens.map((m: any) => (
                <tr key={m.id}>
                  <td><div className="celula-musica"><CapaMusica m={m} tamanho={36} /><span><strong>{m.titulo}</strong> {m.explicito && <SeloExplicito />}{m.previa && <SeloPrevia />}<small className="texto-suave">{m.artistas.map((a: any) => a.nome).join(', ')}</small></span></div></td>
                  <td>{tempo(m.duracaoSeg)}</td>
                  <td><span className={`fonte fonte-${m.fonte ?? 'manual'}`}>{m.fonte ?? 'manual'}</span></td>
                  <td className="texto-suave">{m.tags.join(', ') || '—'}</td>
                  <td className="texto-suave">{m.produtores.join(', ') || '—'}</td>
                  <td>{m.temLetra ? <Check size={16} aria-label="Com letra" /> : <span className="texto-suave">—</span>}</td>
                  <td>{numero(m.reproducoes)}</td>
                  <td className="acoes-linha">
                    <button className="icone-botao" onClick={() => setEditando(m.id)} aria-label={`Editar ${m.titulo}`}><Pencil size={16} /></button>
                    <button className="icone-botao perigo" onClick={() => excluir(m)} aria-label={`Excluir ${m.titulo}`}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {l.dados && <Paginacao pagina={l.pagina} total={l.dados.total} tamanho={l.dados.tamanho} aoMudar={l.setPagina} />}
      {editando && <EditorMusica id={editando === 'nova' ? null : editando} fechar={fechar} salvo={l.recarregar} />}
    </>
  );
}

type TipoValor = 'texto' | 'numero' | 'booleano' | 'lista';
const tipoDe = (v: any): TipoValor => (Array.isArray(v) ? 'lista' : typeof v === 'number' ? 'numero' : typeof v === 'boolean' ? 'booleano' : 'texto');
const RESERVADAS = new Set(['id', 'titulo', 'duracaoSeg', 'explicito', 'idioma', 'audioUrl', 'letra', 'criadoEm', 'atualizadoEm', 'capaUrl', 'fonte', 'fonteId', 'previa', 'licenca', 'linkOriginal', 'origem', 'importadaPor', 'canvas']);

function EditorMusica({ id, fechar, salvo }: { id: string | null; fechar: () => void; salvo: () => void }) {
  const avisar = useAviso();
  const artistasDisp = useDados<any>('/admin/artistas?tamanho=1000');
  const albunsDisp = useDados<any>('/admin/albuns?tamanho=1000');
  const produtoresDisp = useDados<any[]>('/admin/produtores');
  const tagsDisp = useDados<any[]>('/generos?todas=true');
  const [carregando, setCarregando] = useState(!!id);
  const [d, setD] = useState<any>({ titulo: '', duracaoSeg: 180, explicito: false, idioma: 'pt-BR', audioUrl: '', letra: '', capaUrl: '', albumId: '', faixa: 1, artistas: [], produtores: [], tags: [] });
  const [original, setOriginal] = useState<any>(null);
  const [extras, setExtras] = useState<{ chave: string; tipo: TipoValor; valor: string; original?: boolean }[]>([]);
  const [novaTag, setNovaTag] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!id) return;
    api<any>(`/admin/musicas/${id}`).then((r) => {
      const m = r.musica;
      setOriginal(m);
      setD({
        titulo: m.titulo, duracaoSeg: m.duracaoSeg, explicito: !!m.explicito, idioma: m.idioma ?? '', audioUrl: m.audioUrl ?? '', letra: m.letra ?? '', capaUrl: m.capaUrl ?? '',
        albumId: r.album?.id ?? '', faixa: r.album?.faixa ?? 1,
        artistas: [...r.artistas].sort((a: any, b: any) => a.ordem - b.ordem).map((a: any) => ({ id: a.id, papel: a.papel ?? 'principal' })),
        produtores: r.produtores.map((p: any) => p.id), tags: r.tags,
      });
      setExtras(Object.entries(m).filter(([k]) => !RESERVADAS.has(k)).map(([k, v]) => ({ chave: k, tipo: tipoDe(v), valor: Array.isArray(v) ? v.join(', ') : String(v), original: true })));
      setCarregando(false);
    }).catch((e) => { setErro(e.message); setCarregando(false); });
  }, [id]);

  const salvar = async () => {
    setErro('');
    if (!d.artistas.length) return setErro('Selecione pelo menos um artista.');
    if (!(Number(d.duracaoSeg) > 0)) return setErro('A duração deve ser maior que zero.');
    const corpo: any = {
      titulo: d.titulo, duracaoSeg: Math.round(Number(d.duracaoSeg)), explicito: d.explicito, idioma: d.idioma || undefined, letra: d.letra || undefined,
      capaUrl: d.capaUrl || undefined, albumId: d.albumId || undefined, faixa: d.albumId ? Number(d.faixa) || 1 : undefined,
      artistas: d.artistas.map((a: any, i: number) => ({ id: a.id, papel: a.papel, ordem: i + 1 })), produtores: d.produtores, tags: d.tags,
    };
    if (!original || d.audioUrl !== (original.audioUrl ?? '')) corpo.audioUrl = d.audioUrl || undefined;
    try {
      const r = await api<{ id: string }>(id ? `/admin/musicas/${id}` : '/admin/musicas', { metodo: id ? 'PUT' : 'POST', corpo });
      const metadados: Record<string, any> = {};
      for (const x of extras) {
        if (!x.chave.trim()) continue;
        metadados[x.chave.trim()] = x.tipo === 'numero' ? Number(x.valor) : x.tipo === 'booleano' ? x.valor === 'true' : x.tipo === 'lista' ? x.valor.split(',').map((s) => s.trim()).filter(Boolean) : x.valor;
      }
      if (original) for (const k of Object.keys(original)) if (!RESERVADAS.has(k) && !(k in metadados)) metadados[k] = null;
      if (Object.keys(metadados).length) await api(`/admin/musicas/${r.id}/metadados`, { metodo: 'PUT', corpo: { metadados } });
      avisar(id ? 'Música atualizada' : 'Música criada'); salvo(); fechar();
    } catch (e: any) { setErro(e.message); }
  };

  const artistas = artistasDisp.dados?.itens ?? [];
  const nomeArtista = (aid: string) => artistas.find((a: any) => a.id === aid)?.nome ?? aid;
  return (
    <Modal largo titulo={id ? 'Editar música' : 'Nova música'} aoFechar={fechar}
      rodape={<><button className="botao botao-fantasma" onClick={fechar}>Cancelar</button><button className="botao botao-primario" onClick={salvar} disabled={carregando}>Salvar</button></>}>
      {carregando ? <Carregando /> : (
        <form className="formulario editor-musica" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
          <div className="linha-campos">
            <label className="flex-2">Título<input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} required /></label>
            <label>Duração (segundos)<input type="number" min={1} value={d.duracaoSeg} onChange={(e) => setD({ ...d, duracaoSeg: e.target.value })} required /></label>
            <label>Idioma<input value={d.idioma} onChange={(e) => setD({ ...d, idioma: e.target.value })} placeholder="pt-BR" /></label>
          </div>
          <label className="alternador"><input type="checkbox" checked={d.explicito} onChange={(e) => setD({ ...d, explicito: e.target.checked })} /> Conteúdo explícito (fica oculto para menores de 18 anos)</label>

          <fieldset>
            <legend>Artistas (INTERPRETADA_POR, pelo menos um)</legend>
            {d.artistas.map((a: any, i: number) => (
              <div key={a.id} className="linha-artista">
                <span>{i + 1}. {nomeArtista(a.id)}</span>
                <select value={a.papel} onChange={(e) => setD({ ...d, artistas: d.artistas.map((x: any, k: number) => (k === i ? { ...x, papel: e.target.value } : x)) })} aria-label="Papel do artista">
                  <option value="principal">Principal</option><option value="participacao">Participação</option>
                </select>
                <button type="button" className="icone-botao" onClick={() => setD({ ...d, artistas: d.artistas.filter((_: any, k: number) => k !== i) })} aria-label="Remover artista"><X size={16} /></button>
              </div>
            ))}
            <select value="" onChange={(e) => e.target.value && setD({ ...d, artistas: [...d.artistas, { id: e.target.value, papel: d.artistas.length ? 'participacao' : 'principal' }] })} aria-label="Adicionar artista">
              <option value="">Adicionar artista...</option>
              {artistas.filter((a: any) => !d.artistas.some((x: any) => x.id === a.id)).map((a: any) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </fieldset>

          <div className="linha-campos">
            <label className="flex-2">Álbum (CONTEM)
              <select value={d.albumId} onChange={(e) => setD({ ...d, albumId: e.target.value })}>
                <option value="">Sem álbum (single)</option>
                {(albunsDisp.dados?.itens ?? []).map((a: any) => <option key={a.id} value={a.id}>{a.titulo}</option>)}
              </select>
            </label>
            <label>Faixa nº<input type="number" min={1} value={d.faixa} onChange={(e) => setD({ ...d, faixa: e.target.value })} disabled={!d.albumId} /></label>
          </div>

          <fieldset>
            <legend>Produtores (PRODUZIDA_POR)</legend>
            <div className="chips">
              {(produtoresDisp.dados ?? []).map((p: any) => (
                <label key={p.id} className={`chip chip-opcao ${d.produtores.includes(p.id) ? 'ativo' : ''}`}>
                  <input type="checkbox" checked={d.produtores.includes(p.id)} onChange={(e) => setD({ ...d, produtores: e.target.checked ? [...d.produtores, p.id] : d.produtores.filter((x: string) => x !== p.id) })} />{p.nome}
                </label>
              ))}
              {!produtoresDisp.dados?.length && <span className="texto-suave pequeno">Cadastre produtores em “Produtores e tags”.</span>}
            </div>
          </fieldset>

          <fieldset>
            <legend>Tags de gênero (TEM_TAG, criadas na hora se não existirem)</legend>
            <div className="chips">
              {d.tags.map((t: string) => <span key={t} className="chip ativo">{t}<button type="button" onClick={() => setD({ ...d, tags: d.tags.filter((x: string) => x !== t) })} aria-label={`Remover tag ${t}`}><X size={12} /></button></span>)}
            </div>
            <div className="linha-campos">
              <input list="tags-existentes" value={novaTag} onChange={(e) => setNovaTag(e.target.value)} placeholder="Digite uma tag e pressione Adicionar" aria-label="Nova tag"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (novaTag.trim() && !d.tags.includes(novaTag.trim())) setD({ ...d, tags: [...d.tags, novaTag.trim()] }); setNovaTag(''); } }} />
              <datalist id="tags-existentes">{(tagsDisp.dados ?? []).map((t: any) => <option key={t.nome} value={t.nome} />)}</datalist>
              <button type="button" className="botao botao-fantasma" onClick={() => { if (novaTag.trim() && !d.tags.includes(novaTag.trim())) setD({ ...d, tags: [...d.tags, novaTag.trim()] }); setNovaTag(''); }}>Adicionar</button>
            </div>
          </fieldset>

          <label>Capa</label>
          <CampoCapa valor={d.capaUrl} mudar={(v) => setD({ ...d, capaUrl: v })} />
          <label>Áudio
            <input value={d.audioUrl} onChange={(e) => setD({ ...d, audioUrl: e.target.value })} placeholder="URL de um MP3 autorizado (para enviar arquivo, use Importar músicas)" disabled={original?.fonte === 'deezer' || original?.fonte === 'audius' || original?.fonte === 'local'} />
            {original?.fonte && original.fonte !== 'url' && <small className="texto-suave">Áudio de origem {original.fonte}: {original.licenca}</small>}
          </label>
          <label>Mini-clipe</label>
          {id ? <CampoCanvas musicaId={id} canvas={original?.canvas} mudou={(c) => setOriginal({ ...original, canvas: c })} />
            : <p className="texto-suave pequeno">Salve a música primeiro para enviar um mini-clipe.</p>}
          <label>Letra<textarea rows={6} value={d.letra} onChange={(e) => setD({ ...d, letra: e.target.value })} placeholder="Cole aqui a letra, se tiver autorização para exibi-la" /></label>

          <fieldset>
            <legend>Metadados flexíveis</legend>
            <p className="texto-suave pequeno">Campos livres gravados direto no nó Musica, sem alterar as outras músicas e sem migração. Exemplos: bpm, tom, versao, gravacao.</p>
            {extras.map((x, i) => (
              <div key={i} className="linha-metadado">
                <input value={x.chave} onChange={(e) => setExtras(extras.map((y, k) => (k === i ? { ...y, chave: e.target.value.replace(/\s/g, '') } : y)))} placeholder="campo" aria-label="Nome do campo" disabled={x.original} />
                <select value={x.tipo} onChange={(e) => setExtras(extras.map((y, k) => (k === i ? { ...y, tipo: e.target.value as TipoValor } : y)))} aria-label="Tipo do valor">
                  <option value="texto">Texto</option><option value="numero">Número</option><option value="booleano">Sim/Não</option><option value="lista">Lista</option>
                </select>
                {x.tipo === 'booleano'
                  ? <select value={x.valor} onChange={(e) => setExtras(extras.map((y, k) => (k === i ? { ...y, valor: e.target.value } : y)))} aria-label="Valor"><option value="true">Sim</option><option value="false">Não</option></select>
                  : <input value={x.valor} type={x.tipo === 'numero' ? 'number' : 'text'} onChange={(e) => setExtras(extras.map((y, k) => (k === i ? { ...y, valor: e.target.value } : y)))} placeholder={x.tipo === 'lista' ? 'valores separados por vírgula' : 'valor'} aria-label="Valor" />}
                <button type="button" className="icone-botao" onClick={() => setExtras(extras.filter((_, k) => k !== i))} aria-label="Remover campo"><X size={16} /></button>
              </div>
            ))}
            <button type="button" className="botao botao-fantasma botao-pequeno" onClick={() => setExtras([...extras, { chave: '', tipo: 'texto', valor: '' }])}><Plus size={14} /> Adicionar campo</button>
          </fieldset>
          {erro && <p className="erro-form" role="alert">{erro}</p>}
        </form>
      )}
    </Modal>
  );
}

export function AdminArtistas() {
  const l = useLista('/admin/artistas');
  const [editando, setEditando] = useState<any | null>(null);
  const confirmar = useConfirmar();
  const avisar = useAviso();
  const excluir = async (a: any) => {
    if (!(await confirmar({ titulo: `Excluir ${a.nome}?`, mensagem: 'O artista será removido com suas ligações. Se ele for o único intérprete de alguma música, a exclusão será bloqueada.', confirmar: 'Excluir artista', perigo: true }))) return;
    try { await api(`/admin/artistas/${a.id}`, { metodo: 'DELETE' }); avisar('Artista excluído'); l.recarregar(); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  return (
    <>
      <Cabecalho titulo="Artistas" subtitulo={l.dados ? `${numero(l.dados.total)} artistas` : undefined} acoes={<button className="botao botao-primario" onClick={() => setEditando({})}><Plus size={16} /> Novo artista</button>} />
      <CampoBusca valor={l.busca} mudar={l.setBusca} rotulo="Buscar artista" />
      {l.carregando && !l.dados ? <Carregando /> : l.erro ? <Erro texto={l.erro} /> : (
        <div className="tabela-rolagem"><table className="tabela">
          <thead><tr><th>Artista</th><th>País</th><th>Músicas</th><th>Álbuns</th><th><span className="sr">Ações</span></th></tr></thead>
          <tbody>{l.dados.itens.map((a: any) => (
            <tr key={a.id}>
              <td><div className="celula-musica"><Capa src={a.imagemUrl} redonda icone="artista" tamanho={36} /><strong>{a.nome}</strong></div></td>
              <td>{a.pais ?? '—'}</td><td>{a.musicas}</td><td>{a.albuns}</td>
              <td className="acoes-linha">
                <button className="icone-botao" onClick={() => setEditando(a)} aria-label={`Editar ${a.nome}`}><Pencil size={16} /></button>
                <button className="icone-botao perigo" onClick={() => excluir(a)} aria-label={`Excluir ${a.nome}`}><Trash2 size={16} /></button>
              </td>
            </tr>))}</tbody>
        </table></div>
      )}
      {l.dados && <Paginacao pagina={l.pagina} total={l.dados.total} tamanho={l.dados.tamanho} aoMudar={l.setPagina} />}
      {editando && <FormArtista a={editando} fechar={() => setEditando(null)} salvo={l.recarregar} />}
    </>
  );
}

function FormArtista({ a, fechar, salvo }: { a: any; fechar: () => void; salvo: () => void }) {
  const [d, setD] = useState({ nome: a.nome ?? '', pais: a.pais ?? '', imagemUrl: a.imagemUrl ?? '', bio: a.bio ?? '' });
  const [erro, setErro] = useState('');
  const avisar = useAviso();
  const salvar = async () => {
    try { await api(a.id ? `/admin/artistas/${a.id}` : '/admin/artistas', { metodo: a.id ? 'PUT' : 'POST', corpo: d }); avisar(a.id ? 'Artista atualizado' : 'Artista criado'); salvo(); fechar(); }
    catch (e: any) { setErro(e.message); }
  };
  return (
    <Modal titulo={a.id ? `Editar ${a.nome}` : 'Novo artista'} aoFechar={fechar} rodape={<><button className="botao botao-fantasma" onClick={fechar}>Cancelar</button><button className="botao botao-primario" onClick={salvar}>Salvar</button></>}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <label htmlFor="a-nome">Nome</label><input id="a-nome" value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} required />
        <label htmlFor="a-pais">País</label><input id="a-pais" value={d.pais} onChange={(e) => setD({ ...d, pais: e.target.value })} placeholder="Brasil" />
        <label>Foto</label><CampoCapa valor={d.imagemUrl} mudar={(v) => setD({ ...d, imagemUrl: v })} />
        <label htmlFor="a-bio">Biografia</label><textarea id="a-bio" rows={4} value={d.bio} onChange={(e) => setD({ ...d, bio: e.target.value })} />
        {erro && <p className="erro-form" role="alert">{erro}</p>}
      </form>
    </Modal>
  );
}

export function AdminAlbuns() {
  const l = useLista('/admin/albuns');
  const [editando, setEditando] = useState<any | null>(null);
  const confirmar = useConfirmar();
  const avisar = useAviso();
  const excluir = async (a: any) => {
    if (!(await confirmar({ titulo: `Excluir o álbum “${a.titulo}”?`, mensagem: 'As músicas continuam no catálogo, apenas sem álbum.', confirmar: 'Excluir álbum', perigo: true }))) return;
    try { await api(`/admin/albuns/${a.id}`, { metodo: 'DELETE' }); avisar('Álbum excluído'); l.recarregar(); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  return (
    <>
      <Cabecalho titulo="Álbuns" subtitulo={l.dados ? `${numero(l.dados.total)} álbuns` : undefined} acoes={<button className="botao botao-primario" onClick={() => setEditando({})}><Plus size={16} /> Novo álbum</button>} />
      <CampoBusca valor={l.busca} mudar={l.setBusca} rotulo="Buscar álbum" />
      {l.carregando && !l.dados ? <Carregando /> : l.erro ? <Erro texto={l.erro} /> : (
        <div className="tabela-rolagem"><table className="tabela">
          <thead><tr><th>Álbum</th><th>Artistas (LANCADO_POR)</th><th>Ano</th><th>Faixas</th><th><span className="sr">Ações</span></th></tr></thead>
          <tbody>{l.dados.itens.map((a: any) => (
            <tr key={a.id}>
              <td><div className="celula-musica"><Capa src={a.capaUrl} icone="album" tamanho={36} /><strong>{a.titulo}</strong></div></td>
              <td>{a.artistas.map((x: any) => x.nome).join(', ')}</td><td>{a.ano ?? '—'}</td><td>{a.faixas}</td>
              <td className="acoes-linha">
                <button className="icone-botao" onClick={() => setEditando(a)} aria-label={`Editar ${a.titulo}`}><Pencil size={16} /></button>
                <button className="icone-botao perigo" onClick={() => excluir(a)} aria-label={`Excluir ${a.titulo}`}><Trash2 size={16} /></button>
              </td>
            </tr>))}</tbody>
        </table></div>
      )}
      {l.dados && <Paginacao pagina={l.pagina} total={l.dados.total} tamanho={l.dados.tamanho} aoMudar={l.setPagina} />}
      {editando && <FormAlbum a={editando} fechar={() => setEditando(null)} salvo={l.recarregar} />}
    </>
  );
}

function FormAlbum({ a, fechar, salvo }: { a: any; fechar: () => void; salvo: () => void }) {
  const artistasDisp = useDados<any>('/admin/artistas?tamanho=1000');
  const [d, setD] = useState({ titulo: a.titulo ?? '', ano: a.ano ?? '', capaUrl: a.capaUrl ?? '', artistas: (a.artistas ?? []).map((x: any) => x.id) as string[] });
  const [erro, setErro] = useState('');
  const avisar = useAviso();
  const salvar = async () => {
    if (!d.artistas.length) return setErro('Selecione pelo menos um artista.');
    try {
      await api(a.id ? `/admin/albuns/${a.id}` : '/admin/albuns', { metodo: a.id ? 'PUT' : 'POST', corpo: { ...d, ano: d.ano ? Number(d.ano) : undefined, capaUrl: d.capaUrl || undefined } });
      avisar(a.id ? 'Álbum atualizado' : 'Álbum criado'); salvo(); fechar();
    } catch (e: any) { setErro(e.message); }
  };
  const lista = artistasDisp.dados?.itens ?? [];
  return (
    <Modal titulo={a.id ? `Editar “${a.titulo}”` : 'Novo álbum'} aoFechar={fechar} rodape={<><button className="botao botao-fantasma" onClick={fechar}>Cancelar</button><button className="botao botao-primario" onClick={salvar}>Salvar</button></>}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <label htmlFor="al-t">Título</label><input id="al-t" value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} required />
        <label htmlFor="al-a">Ano</label><input id="al-a" type="number" min={1900} max={2100} value={d.ano} onChange={(e) => setD({ ...d, ano: e.target.value })} />
        <label>Capa</label><CampoCapa valor={d.capaUrl} mudar={(v) => setD({ ...d, capaUrl: v })} />
        <fieldset><legend>Artistas</legend>
          <div className="chips">{d.artistas.map((id) => <span key={id} className="chip ativo">{lista.find((x: any) => x.id === id)?.nome ?? id}<button type="button" onClick={() => setD({ ...d, artistas: d.artistas.filter((x) => x !== id) })} aria-label="Remover"><X size={12} /></button></span>)}</div>
          <select value="" onChange={(e) => e.target.value && setD({ ...d, artistas: [...d.artistas, e.target.value] })} aria-label="Adicionar artista">
            <option value="">Adicionar artista...</option>
            {lista.filter((x: any) => !d.artistas.includes(x.id)).map((x: any) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </fieldset>
        {erro && <p className="erro-form" role="alert">{erro}</p>}
      </form>
    </Modal>
  );
}

export function AdminProdutoresTags() {
  const produtores = useDados<any[]>('/admin/produtores');
  const tags = useDados<any[]>('/generos?todas=true');
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [nomeProd, setNomeProd] = useState('');
  const [nomeTag, setNomeTag] = useState('');
  const acao = async (fn: () => Promise<any>, msg: string, recarregar: () => void) => { try { await fn(); avisar(msg); recarregar(); } catch (e: any) { avisar(e.message, 'erro'); } };
  return (
    <>
      <Cabecalho titulo="Produtores e tags" subtitulo="Nós Produtor e Tag. Uma tag nova é só um nó novo: não exige mudança de esquema." />
      <div className="admin-grade">
        <section className="cartao-form">
          <h2>Produtores</h2>
          <form className="linha-campos" onSubmit={(e) => { e.preventDefault(); if (nomeProd.trim()) acao(() => api('/admin/produtores', { corpo: { nome: nomeProd } }), 'Produtor criado', produtores.recarregar).then(() => setNomeProd('')); }}>
            <input value={nomeProd} onChange={(e) => setNomeProd(e.target.value)} placeholder="Nome do produtor" aria-label="Nome do produtor" />
            <button className="botao botao-primario">Adicionar</button>
          </form>
          <ul className="lista-simples">
            {(produtores.dados ?? []).map((p) => (
              <li key={p.id}><span>{p.nome} <small className="texto-suave">{p.musicas} {p.musicas === 1 ? 'música' : 'músicas'}</small></span>
                <span className="acoes-linha">
                  <button className="icone-botao" aria-label={`Renomear ${p.nome}`} onClick={() => { const n = window.prompt('Novo nome:', p.nome); if (n?.trim()) acao(() => api(`/admin/produtores/${p.id}`, { metodo: 'PUT', corpo: { nome: n } }), 'Produtor renomeado', produtores.recarregar); }}><Pencil size={15} /></button>
                  <button className="icone-botao perigo" aria-label={`Excluir ${p.nome}`} onClick={async () => { if (await confirmar({ titulo: `Excluir ${p.nome}?`, mensagem: 'As ligações PRODUZIDA_POR serão removidas.', confirmar: 'Excluir', perigo: true })) acao(() => api(`/admin/produtores/${p.id}`, { metodo: 'DELETE' }), 'Produtor excluído', produtores.recarregar); }}><Trash2 size={15} /></button>
                </span>
              </li>
            ))}
            {!produtores.dados?.length && <li className="texto-suave">Nenhum produtor cadastrado.</li>}
          </ul>
        </section>
        <section className="cartao-form">
          <h2>Tags e gêneros</h2>
          <form className="linha-campos" onSubmit={(e) => { e.preventDefault(); if (nomeTag.trim()) acao(() => api('/admin/tags', { corpo: { nome: nomeTag } }), 'Tag criada', tags.recarregar).then(() => setNomeTag('')); }}>
            <input value={nomeTag} onChange={(e) => setNomeTag(e.target.value)} placeholder="Nova tag" aria-label="Nova tag" />
            <button className="botao botao-primario">Adicionar</button>
          </form>
          <ul className="lista-simples">
            {(tags.dados ?? []).map((t) => (
              <li key={t.nome}><span>{t.nome} <small className="texto-suave">{t.musicas} {t.musicas === 1 ? 'música' : 'músicas'}</small></span>
                <span className="acoes-linha">
                  <button className="icone-botao" aria-label={`Renomear ${t.nome}`} onClick={() => { const n = window.prompt('Novo nome da tag:', t.nome); if (n?.trim()) acao(() => api(`/admin/tags/${encodeURIComponent(t.nome)}`, { metodo: 'PUT', corpo: { novoNome: n } }), 'Tag renomeada', tags.recarregar); }}><Pencil size={15} /></button>
                  <button className="icone-botao perigo" aria-label={`Excluir ${t.nome}`} onClick={async () => { if (await confirmar({ titulo: `Excluir a tag ${t.nome}?`, mensagem: 'As músicas continuam no catálogo, apenas sem esta tag.', confirmar: 'Excluir', perigo: true })) acao(() => api(`/admin/tags/${encodeURIComponent(t.nome)}`, { metodo: 'DELETE' }), 'Tag excluída', tags.recarregar); }}><Trash2 size={15} /></button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
