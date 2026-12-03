import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, definirToken, obterToken, type Usuario } from './api';

type Aviso = { id: number; texto: string; tipo: 'ok' | 'erro' | 'info'; acao?: { rotulo: string; fn: () => void } };
const AvisosCtx = createContext<(texto: string, tipo?: Aviso['tipo'], acao?: Aviso['acao']) => void>(() => undefined);
export const useAviso = () => useContext(AvisosCtx);

export function ProvedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const seq = useRef(0);
  const mostrar = useCallback((texto: string, tipo: Aviso['tipo'] = 'ok', acao?: Aviso['acao']) => {
    const id = ++seq.current;
    setAvisos((a) => [...a.slice(-3), { id, texto, tipo, acao }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), acao ? 7000 : tipo === 'erro' ? 6000 : 3500);
  }, []);
  return (
    <AvisosCtx.Provider value={mostrar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso aviso-${a.tipo}`}>
            <span>{a.texto}</span>
            {a.acao && <button className="aviso-acao" onClick={() => { a.acao!.fn(); setAvisos((x) => x.filter((y) => y.id !== a.id)); }}>{a.acao.rotulo}</button>}
          </div>
        ))}
      </div>
    </AvisosCtx.Provider>
  );
}

type PedidoConfirmacao = { titulo: string; mensagem: string; confirmar?: string; perigo?: boolean };
const ConfirmarCtx = createContext<(p: PedidoConfirmacao) => Promise<boolean>>(async () => false);
export const useConfirmar = () => useContext(ConfirmarCtx);

export function ProvedorConfirmacao({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<(PedidoConfirmacao & { resolver: (v: boolean) => void }) | null>(null);
  const confirmar = useCallback((p: PedidoConfirmacao) => new Promise<boolean>((resolver) => setPedido({ ...p, resolver })), []);
  const fechar = (v: boolean) => { pedido?.resolver(v); setPedido(null); };
  useEffect(() => {
    if (!pedido) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(false); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });
  return (
    <ConfirmarCtx.Provider value={confirmar}>
      {children}
      {pedido && (
        <div className="modal-fundo" onClick={() => fechar(false)}>
          <div className="modal modal-pequeno" role="alertdialog" aria-modal="true" aria-labelledby="conf-titulo" onClick={(e) => e.stopPropagation()}>
            <h2 id="conf-titulo">{pedido.titulo}</h2>
            <p className="texto-suave">{pedido.mensagem}</p>
            <div className="modal-acoes">
              <button className="botao botao-fantasma" onClick={() => fechar(false)}>Cancelar</button>
              <button className={`botao ${pedido.perigo ? 'botao-perigo' : 'botao-primario'}`} autoFocus onClick={() => fechar(true)}>{pedido.confirmar ?? 'Confirmar'}</button>
            </div>
          </div>
        </div>
      )}
    </ConfirmarCtx.Provider>
  );
}

interface Auth {
  usuario: Usuario | null; carregando: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  cadastrar: (d: { nome: string; email: string; senha: string; dataNascimento: string }) => Promise<void>;
  sair: () => void;
  recarregar: () => Promise<void>;
}
const AuthCtx = createContext<Auth>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function ProvedorAuth({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(!!obterToken());
  const avisar = useAviso();

  const recarregar = useCallback(async () => {
    try { setUsuario(await api<Usuario>('/eu')); } catch { definirToken(null); setUsuario(null); }
  }, []);

  useEffect(() => { if (obterToken()) recarregar().finally(() => setCarregando(false)); }, [recarregar]);

  useEffect(() => {
    const expirou = () => { definirToken(null); setUsuario(null); avisar('Sua sessão expirou. Entre novamente.', 'info'); };
    window.addEventListener('ekko:sessao-expirada', expirou);
    return () => window.removeEventListener('ekko:sessao-expirada', expirou);
  }, [avisar]);

  useEffect(() => {
    if (!usuario) return;
    const t = setInterval(async () => {
      try { const r = await api<{ token: string }>('/eu/renovar', { corpo: {} }); definirToken(r.token); } catch {  }
    }, 45 * 60 * 1000);
    return () => clearInterval(t);
  }, [usuario]);

  const valor = useMemo<Auth>(() => ({
    usuario, carregando, recarregar,
    entrar: async (email, senha) => {
      const r = await api<{ token: string; usuario: Usuario }>('/auth/login', { corpo: { email, senha } });
      definirToken(r.token); setUsuario(r.usuario);
    },
    cadastrar: async (d) => {
      const r = await api<{ token: string; usuario: Usuario }>('/auth/cadastro', { corpo: d });
      definirToken(r.token); setUsuario(r.usuario);
    },
    sair: () => { definirToken(null); setUsuario(null); window.dispatchEvent(new Event('ekko:saiu')); },
  }), [usuario, carregando, recarregar]);

  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>;
}

export interface PlaylistResumo {
  playlist: { id: string; nome: string; descricao?: string; colaborativa: boolean; atualizadaEm?: string };
  papel: 'dono' | 'colaborador'; faixas: number; colaboradores: number; capas: string[]; dono: string;
}
interface Biblioteca {
  curtidas: Set<string>;
  alternarCurtida: (id: string) => Promise<void>;
  playlists: PlaylistResumo[];
  recarregarPlaylists: () => Promise<void>;
}
const BibliotecaCtx = createContext<Biblioteca>(null as any);
export const useBiblioteca = () => useContext(BibliotecaCtx);

export function ProvedorBiblioteca({ children }: { children: ReactNode }) {
  const { usuario } = useAuth();
  const avisar = useAviso();
  const [curtidas, setCurtidas] = useState<Set<string>>(new Set());
  const [playlists, setPlaylists] = useState<PlaylistResumo[]>([]);

  const recarregarPlaylists = useCallback(async () => {
    try { setPlaylists(await api('/playlists')); } catch {  }
  }, []);

  useEffect(() => {
    if (!usuario) { setCurtidas(new Set()); setPlaylists([]); return; }
    api<string[]>('/eu/curtidas/ids').then((ids) => setCurtidas(new Set(ids))).catch(() => undefined);
    recarregarPlaylists();
  }, [usuario, recarregarPlaylists]);

  const alternarCurtida = useCallback(async (id: string) => {
    const tinha = curtidas.has(id);
    setCurtidas((c) => { const n = new Set(c); tinha ? n.delete(id) : n.add(id); return n; });
    try {
      await api(`/musicas/${id}/curtir`, { metodo: tinha ? 'DELETE' : 'POST' });
      avisar(tinha ? 'Removida das músicas curtidas' : 'Adicionada às músicas curtidas');
    } catch (e: any) {
      setCurtidas((c) => { const n = new Set(c); tinha ? n.add(id) : n.delete(id); return n; });
      avisar(e.message, 'erro');
    }
  }, [curtidas, avisar]);

  return <BibliotecaCtx.Provider value={{ curtidas, alternarCurtida, playlists, recarregarPlaylists }}>{children}</BibliotecaCtx.Provider>;
}

export function useDados<T>(caminho: string | null, deps: unknown[] = []) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(!!caminho);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!caminho) return;
    const c = new AbortController();
    setCarregando(true); setErro(null);
    api<T>(caminho, { sinal: c.signal })
      .then((d) => { setDados(d); setCarregando(false); })
      .catch((e) => { if (e?.name !== 'AbortError') { setErro(e.message); setCarregando(false); } });
    return () => c.abort();
  }, [caminho, versao, ...deps]);
  return { dados, erro, carregando, recarregar: () => setVersao((v) => v + 1), setDados };
}
