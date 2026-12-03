import { useEffect, useState } from 'react';
import { Search, Upload, FolderSync, Loader2, Download, Check, ExternalLink, RefreshCw } from 'lucide-react';
import { api, tempo } from '../../lib/api';
import { useAviso, useDados } from '../../lib/contextos';
import { Cabecalho, Capa, Erro, SeloExplicito, SeloPrevia } from '../../componentes/base';

export function AdminImportar() {
  const status = useDados<any>('/admin/importar/status');
  const avisar = useAviso();
  const [termo, setTermo] = useState('');
  const [fonte, setFonte] = useState<'todas' | 'audius' | 'deezer'>('todas');
  const [genero, setGenero] = useState('');
  const [resultado, setResultado] = useState<any>(null);
  const [buscando, setBuscando] = useState(false);
  const [importando, setImportando] = useState<Set<string>>(new Set());
  const [pasta, setPasta] = useState<any>(null);
  const [lendoPasta, setLendoPasta] = useState(false);

  useEffect(() => {
    if (!status.dados?.executando) return;
    const t = setInterval(status.recarregar, 2000);
    return () => clearInterval(t);
  }, [status.dados?.executando]);

  const buscar = async () => {
    if (!termo.trim()) return;
    setBuscando(true);
    try { setResultado(await api(`/admin/importar/buscar?q=${encodeURIComponent(termo)}&fonte=${fonte}`)); } catch (e: any) { avisar(e.message, 'erro'); } finally { setBuscando(false); }
  };
  const importar = async (f: any) => {
    setImportando((s) => new Set(s).add(f.id));
    try {
      const r = await api<any>('/admin/importar', { corpo: { fonte: f.fonte, fonteId: f.fonteId, genero: genero || undefined } });
      avisar(r.nova ? `“${f.titulo}” importada para o grafo` : `“${f.titulo}” já estava no catálogo`);
      setResultado((x: any) => ({ ...x, faixas: x.faixas.map((y: any) => (y.id === f.id ? { ...y, jaImportada: true } : y)) }));
    } catch (e: any) { avisar(e.message, 'erro'); } finally { setImportando((s) => { const n = new Set(s); n.delete(f.id); return n; }); }
  };
  const lerPasta = async () => {
    setLendoPasta(true);
    try { setPasta(await api('/admin/importar/pasta', { corpo: {} })); } catch (e: any) { avisar(e.message, 'erro'); } finally { setLendoPasta(false); }
  };
  const s = status.dados;
  return (
    <>
      <Cabecalho titulo="Importar músicas" subtitulo="Extensão do escopo original: músicas reais de fontes autorizadas, relacionadas no Neo4j como qualquer outra faixa." />

      {s && (s.executando || s.concluidoEm) && (
        <div className={`tarefa ${s.executando ? 'em-andamento' : 'ok'}`} role="status">
          {s.executando ? <Loader2 className="girando" size={18} /> : <Check size={18} />}
          <span><strong>Catálogo inicial</strong>: {s.etapa}. {s.importadas} importadas, {s.ignoradas} já existiam{s.erros.length ? `, ${s.erros.length} erros` : ''}.</span>
        </div>
      )}
      {s?.erros?.length > 0 && <details className="erros-importacao"><summary>Ver erros da importação</summary><ul>{s.erros.slice(0, 30).map((e: string, i: number) => <li key={i}>{e}</li>)}</ul></details>}

      <div className="admin-grade">
        <section className="cartao-form largo">
          <h2>Buscar no Audius e na Deezer</h2>
          <p className="texto-suave pequeno">Audius: faixas completas publicadas pelos próprios artistas. Deezer: prévia oficial de 30 segundos, com capa e metadados reais (BPM e data de lançamento quando disponíveis).</p>
          <form className="linha-campos" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
            <input className="flex-2" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Artista, música ou gênero (ex.: forró, Marisa Monte)" aria-label="Termo de busca" />
            <select value={fonte} onChange={(e) => setFonte(e.target.value as any)} aria-label="Fonte">
              <option value="todas">Todas as fontes</option><option value="audius">Audius (completas)</option><option value="deezer">Deezer (prévias)</option>
            </select>
            <input value={genero} onChange={(e) => setGenero(e.target.value)} placeholder="Tag de gênero (opcional)" aria-label="Tag de gênero a aplicar" />
            <button className="botao botao-primario" disabled={buscando}>{buscando ? <Loader2 className="girando" size={16} /> : <Search size={16} />} Buscar</button>
          </form>
          {resultado?.erros?.map((e: string) => <Erro key={e} texto={e} />)}
          {resultado && (
            <div className="lista-externa">
              {resultado.faixas.length === 0 && <p className="texto-suave">Nenhum resultado.</p>}
              {resultado.faixas.map((f: any) => (
                <div key={f.id} className="externa">
                  <Capa src={f.capaUrl} tamanho={44} />
                  <div className="externa-textos"><strong>{f.titulo}</strong><span className="texto-suave">{f.explicito && <SeloExplicito />}{f.previa && <SeloPrevia />}{f.artista}{f.genero ? `, ${f.genero}` : ''}</span></div>
                  <span className={`fonte fonte-${f.fonte}`}>{f.fonte}</span>
                  <span className="texto-suave lf-tempo">{tempo(f.duracaoSeg)}</span>
                  {f.link && <a className="icone-botao" href={f.link} target="_blank" rel="noreferrer" aria-label="Abrir original"><ExternalLink size={16} /></a>}
                  <button className="botao botao-contorno botao-pequeno" onClick={() => importar(f)} disabled={f.jaImportada || importando.has(f.id)}>
                    {importando.has(f.id) ? <Loader2 className="girando" size={14} /> : f.jaImportada ? <><Check size={14} /> No catálogo</> : <><Download size={14} /> Importar</>}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="cartao-form">
          <h2>Pasta musicas-locais</h2>
          <p className="texto-suave pequeno">Coloque arquivos MP3 (ou M4A, OGG, FLAC, WAV) na pasta <code>musicas-locais</code> do projeto. Título, artista, álbum, gênero, capa e letra são lidos das tags do arquivo. A pasta também é lida a cada inicialização.</p>
          <button className="botao botao-contorno" onClick={lerPasta} disabled={lendoPasta}>{lendoPasta ? <Loader2 className="girando" size={16} /> : <FolderSync size={16} />} Ler a pasta agora</button>
          {pasta && <p className="pequeno">{pasta.encontrados} arquivos encontrados: {pasta.importados} importados, {pasta.ignorados} já estavam no catálogo.{pasta.erros.length > 0 && <><br />Erros: {pasta.erros.join('; ')}</>}</p>}
        </section>

        <EnvioArquivo />

        <section className="cartao-form">
          <h2>Catálogo inicial</h2>
          <p className="texto-suave pequeno">Na primeira execução o EKKO importa automaticamente até 70 faixas completas do Audius e prévias de 46 artistas brasileiros da Deezer. Se a internet estava indisponível, rode de novo aqui.</p>
          <button className="botao botao-contorno" disabled={s?.executando} onClick={async () => { try { await api('/admin/importar/catalogo-inicial', { corpo: {} }); status.recarregar(); } catch (e: any) { avisar(e.message, 'erro'); } }}><RefreshCw size={16} /> Importar catálogo inicial</button>
        </section>
      </div>
    </>
  );
}

function EnvioArquivo() {
  const avisar = useAviso();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [d, setD] = useState({ titulo: '', artista: '', album: '', genero: '', explicito: false });
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    if (!arquivo) return avisar('Selecione um arquivo de áudio.', 'erro');
    const form = new FormData();
    form.append('arquivo', arquivo);
    Object.entries(d).forEach(([k, v]) => form.append(k, String(v)));
    setEnviando(true);
    try { const r = await api<any>('/admin/upload/musica', { form }); avisar(`“${r.titulo}” enviada e cadastrada (${r.artistas.join(', ')})`); setArquivo(null); setD({ titulo: '', artista: '', album: '', genero: '', explicito: false }); }
    catch (e: any) { avisar(e.message, 'erro'); } finally { setEnviando(false); }
  };
  return (
    <section className="cartao-form">
      <h2>Enviar arquivo de áudio</h2>
      <p className="texto-suave pequeno">Somente arquivos que a equipe tem direito de usar. O arquivo fica fora do banco; o nó Musica guarda a referência (audioUrl). Campos vazios são preenchidos pelas tags do arquivo.</p>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <label className="arquivo-alvo">
          <Upload size={18} /> {arquivo ? arquivo.name : 'Escolher arquivo (até 60 MB)'}
          <input type="file" accept=".mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,audio/*" hidden onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </label>
        <div className="linha-campos">
          <label>Título<input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} placeholder="das tags" /></label>
          <label>Artista(s)<input value={d.artista} onChange={(e) => setD({ ...d, artista: e.target.value })} placeholder="separe por vírgula" /></label>
        </div>
        <div className="linha-campos">
          <label>Álbum<input value={d.album} onChange={(e) => setD({ ...d, album: e.target.value })} /></label>
          <label>Gênero<input value={d.genero} onChange={(e) => setD({ ...d, genero: e.target.value })} /></label>
        </div>
        <label className="alternador"><input type="checkbox" checked={d.explicito} onChange={(e) => setD({ ...d, explicito: e.target.checked })} /> Conteúdo explícito</label>
        <button className="botao botao-primario" disabled={enviando || !arquivo}>{enviando ? <Loader2 className="girando" size={16} /> : <Upload size={16} />} Enviar e cadastrar</button>
      </form>
    </section>
  );
}

