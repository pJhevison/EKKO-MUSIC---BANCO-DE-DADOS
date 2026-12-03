import { BadGatewayException, Logger } from '@nestjs/common';
import { config } from '../config';

const log = new Logger('Fontes');
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function obterJson(url: string, tentativas = 3): Promise<any> {
  let ultimoErro: any;
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'EKKO-Music/1.0 (projeto academico UFAM)', Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (r.status === 429) { await espera(1500 * (i + 1)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j: any = await r.json();
      if (j?.error) {
        if (j.error.code === 4) { await espera(1500 * (i + 1)); continue; }
        throw new Error(j.error.message ?? 'erro da API');
      }
      return j;
    } catch (e) { ultimoErro = e; await espera(500 * (i + 1)); }
  }
  throw new BadGatewayException(`Fonte externa indisponível (${new URL(url).host}): ${ultimoErro?.message ?? 'sem resposta'}`);
}

export interface FaixaExterna {
  fonte: 'audius' | 'deezer';
  fonteId: string;
  titulo: string;
  duracaoSeg: number;
  artista: string;
  artistaId: string;
  artistaImagem?: string | null;
  capaUrl?: string | null;
  album?: string | null;
  albumId?: string | null;
  explicito: boolean;
  previa: boolean;
  genero?: string | null;
  link?: string | null;
}

let baseAudius: string | null = null;
async function hostAudius(): Promise<string> {
  if (baseAudius) return baseAudius;
  try {
    await obterJson(`https://api.audius.co/v1/tracks/trending?limit=1&app_name=${config.audiusApp}`, 1);
    baseAudius = 'https://api.audius.co';
  } catch {
    const lista = await obterJson('https://api.audius.co', 2);
    baseAudius = (lista?.data ?? [])[0] ?? 'https://api.audius.co';
  }
  log.log(`Audius: usando ${baseAudius}`);
  return baseAudius!;
}

const GENEROS_AUDIUS: Record<string, string> = {
  'Hip-Hop/Rap': 'Rap', Rap: 'Rap', 'R&B/Soul': 'R&B', Pop: 'Pop', Rock: 'Rock', Alternative: 'Alternativo',
  Electronic: 'Eletrônica', Latin: 'Latina', Acoustic: 'Acústico', Folk: 'Folk', Country: 'Country', Jazz: 'Jazz',
  Funk: 'Funk', Reggae: 'Reggae', World: 'World Music', Devotional: 'Gospel', Soundtrack: 'Trilha sonora',
  Classical: 'Clássica', Ambient: 'Ambiente', Blues: 'Blues', Metal: 'Metal', Punk: 'Punk', 'Lo-Fi': 'Lo-Fi',
};

function faixaAudius(t: any): FaixaExterna | null {
  const bloqueada = t.is_stream_gated || t.stream_conditions || t.is_streamable === false || t.is_delete || t.is_unlisted;
  if (bloqueada || !t.duration) return null;
  const texto = `${t.title} ${t.tags ?? ''} ${t.description ?? ''}`.toLowerCase();
  return {
    fonte: 'audius', fonteId: String(t.id), titulo: String(t.title).trim(), duracaoSeg: Math.round(t.duration),
    artista: t.user?.name?.trim() || t.user?.handle, artistaId: String(t.user?.id),
    artistaImagem: t.user?.profile_picture?.['480x480'] ?? t.user?.profile_picture?.['150x150'] ?? null,
    capaUrl: t.artwork?.['480x480'] ?? t.artwork?.['1000x1000'] ?? t.artwork?.['150x150'] ?? null,
    album: null, albumId: null,
    explicito: /explicit|expl[ií]cito|\+18|\bnsfw\b|putaria|safadeza|proibid[ãa]o/.test(texto),
    previa: false,
    genero: GENEROS_AUDIUS[t.genre] ?? t.genre ?? null,
    link: t.permalink ? `https://audius.co${t.permalink}` : null,
  };
}

export const Audius = {
  async buscar(termo: string, limite = 20): Promise<FaixaExterna[]> {
    const base = await hostAudius();
    const j = await obterJson(`${base}/v1/tracks/search?query=${encodeURIComponent(termo)}&limit=${limite}&app_name=${config.audiusApp}`);
    return (j.data ?? []).map(faixaAudius).filter(Boolean) as FaixaExterna[];
  },
  async faixa(id: string): Promise<FaixaExterna> {
    const base = await hostAudius();
    const j = await obterJson(`${base}/v1/tracks/${encodeURIComponent(id)}?app_name=${config.audiusApp}`);
    const f = faixaAudius(j.data);
    if (!f) throw new BadGatewayException('Esta faixa do Audius não está liberada para streaming.');
    return f;
  },
  async urlStream(id: string) {
    const base = await hostAudius();
    return `${base}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${config.audiusApp}`;
  },
};

function faixaDeezer(t: any): FaixaExterna | null {
  if (!t?.id || !t.preview) return null;
  return {
    fonte: 'deezer', fonteId: String(t.id), titulo: String(t.title).trim(), duracaoSeg: Number(t.duration) || 30,
    artista: t.artist?.name, artistaId: String(t.artist?.id),
    artistaImagem: t.artist?.picture_xl ?? t.artist?.picture_big ?? null,
    capaUrl: t.album?.cover_xl ?? t.album?.cover_big ?? null,
    album: t.album?.title ?? null, albumId: t.album?.id ? String(t.album.id) : null,
    explicito: !!t.explicit_lyrics, previa: true, genero: null,
    link: t.link ?? `https://www.deezer.com/track/${t.id}`,
  };
}

const cachePrevia = new Map<string, { url: string; expira: number }>();

export const Deezer = {
  async buscar(termo: string, limite = 20): Promise<FaixaExterna[]> {
    const j = await obterJson(`https://api.deezer.com/search?q=${encodeURIComponent(termo)}&limit=${limite}`);
    return (j.data ?? []).map(faixaDeezer).filter(Boolean) as FaixaExterna[];
  },
  async topDoArtista(nome: string, limite = 2): Promise<FaixaExterna[]> {
    const a = await obterJson(`https://api.deezer.com/search/artist?q=${encodeURIComponent(nome)}&limit=5`);
    const alvo = (a.data ?? []).find((x: any) => x.name?.toLowerCase() === nome.toLowerCase()) ?? a.data?.[0];
    if (!alvo) return [];
    await espera(120);
    const t = await obterJson(`https://api.deezer.com/artist/${alvo.id}/top?limit=${limite}`);
    return (t.data ?? []).map(faixaDeezer).filter(Boolean) as FaixaExterna[];
  },
  async detalhes(id: string): Promise<any> {
    return obterJson(`https://api.deezer.com/track/${encodeURIComponent(id)}`);
  },
  async urlPrevia(id: string): Promise<string> {
    const c = cachePrevia.get(id);
    if (c && c.expira > Date.now()) return c.url;
    const t = await obterJson(`https://api.deezer.com/track/${encodeURIComponent(id)}`);
    if (!t.preview) throw new BadGatewayException('A Deezer não disponibilizou prévia para esta faixa.');
    cachePrevia.set(id, { url: t.preview, expira: Date.now() + 10 * 60 * 1000 });
    return t.preview;
  },
};

export { espera };
