export interface ArtistaResumo { id: string; nome: string; papel?: string; ordem?: number; imagemUrl?: string | null; }
export interface Musica {
  id: string;
  titulo: string;
  duracaoSeg: number;
  explicito?: boolean;
  capaUrl?: string | null;
  previa?: boolean;
  fonte?: string | null;
  artistas: ArtistaResumo[];
  album?: { id: string; titulo: string; capaUrl?: string | null } | null;
}
export interface Usuario {
  id: string; nome: string; email: string; perfil: 'ADMIN' | 'USUARIO';
  dataNascimento: string; idade: number; maior: boolean; criadoEm?: string;
  estatisticas?: { reproducoes: number; minutos: number; playlists: number; curtidas: number; seguindo: number };
}

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string, public dados?: any) { super(mensagem); }
}

const CHAVE = 'ekko.token';
let token: string | null = null;
try { token = sessionStorage.getItem(CHAVE); localStorage.removeItem(CHAVE); } catch {  }

export const obterToken = () => token;
export function definirToken(t: string | null) {
  token = t;
  try { t ? sessionStorage.setItem(CHAVE, t) : sessionStorage.removeItem(CHAVE); } catch {  }
}

type Opcoes = { metodo?: string; corpo?: unknown; form?: FormData; keepalive?: boolean; sinal?: AbortSignal };

export async function api<T = any>(caminho: string, op: Opcoes = {}): Promise<T> {
  const cabecalhos: Record<string, string> = {};
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  if (op.corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
  let r: Response;
  try {
    r = await fetch(`/api${caminho}`, {
      method: op.metodo ?? (op.corpo !== undefined || op.form ? 'POST' : 'GET'),
      headers: cabecalhos,
      body: op.form ?? (op.corpo !== undefined ? JSON.stringify(op.corpo) : undefined),
      keepalive: op.keepalive, signal: op.sinal,
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new ErroApi(0, 'Sem conexão com o servidor. Verifique se o EKKO está em execução.');
  }
  if (r.status === 204) return { status: 204, motivo: decodeURIComponent(r.headers.get('X-Motivo') ?? '') } as T;
  const texto = await r.text();
  let dados: any = null;
  try { dados = texto ? JSON.parse(texto) : null; } catch { dados = texto; }
  if (!r.ok) {
    if (r.status === 401 && token) window.dispatchEvent(new Event('ekko:sessao-expirada'));
    throw new ErroApi(r.status, dados?.mensagem ?? `Erro ${r.status}`, dados);
  }
  return dados as T;
}

export const urlAudio = (id: string) => `/api/musicas/${encodeURIComponent(id)}/audio?t=${encodeURIComponent(token ?? '')}`;
export const urlCanvas = (id: string, arquivo: string) => `/api/musicas/${encodeURIComponent(id)}/canvas?v=${encodeURIComponent(arquivo)}&t=${encodeURIComponent(token ?? '')}`;

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try { return crypto.randomUUID(); } catch {  }
  }
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0'));
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`;
}

export function tempo(seg?: number | null) {
  if (seg == null || !Number.isFinite(seg)) return '0:00';
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
export const capaDe = (m?: Partial<Musica> | null) => m?.capaUrl ?? m?.album?.capaUrl ?? null;
export const artistasOrdenados = (m?: Partial<Musica> | null) => [...(m?.artistas ?? [])].sort((a, b) => (a.ordem ?? 9) - (b.ordem ?? 9));
export const nomesArtistas = (m?: Partial<Musica> | null) => artistasOrdenados(m).map((a) => a.nome).join(', ');
export function dataHora(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso.replace(/\[.*\]$/, '').replace(/(\.\d{3})\d+/, '$1'));
  if (Number.isNaN(d.getTime())) return iso;
  const agora = Date.now(), dif = (agora - d.getTime()) / 1000;
  if (dif < 60) return 'agora mesmo';
  if (dif < 3600) return `há ${Math.floor(dif / 60)} min`;
  if (dif < 86400) return `há ${Math.floor(dif / 3600)} h`;
  if (dif < 86400 * 7) return `há ${Math.floor(dif / 86400)} dia${dif >= 172800 ? 's' : ''}`;
  return d.toLocaleDateString('pt-BR');
}
export const numero = (n?: number | null) => (n ?? 0).toLocaleString('pt-BR');
