import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, urlAudio, uuid, type Musica } from './api';
import { useAuth, useAviso } from './contextos';

export type Repetir = 'nao' | 'fila' | 'uma';
interface EventoPendente { eventoId: string; musicaId: string; segundos: number; tentativas: number; }
export interface UltimoRegistro { titulo: string; segundos: number; status: 'registrado' | 'descartado' | 'duplicado' | 'pendente'; motivo?: string; em: number; }

interface Player {
  fila: Musica[]; indice: number; atual: Musica | null;
  tocando: boolean; carregando: boolean; erro: string | null;
  tempo: number; duracao: number; volume: number; mudo: boolean;
  aleatorio: boolean; repetir: Repetir; ouvido: number; minimo: number; ultimoRegistro: UltimoRegistro | null;
  tocarLista: (musicas: Musica[], inicio?: number) => void;
  tocar: (m: Musica) => void;
  alternar: () => void;
  proxima: () => void;
  anterior: () => void;
  buscar: (seg: number) => void;
  definirVolume: (v: number) => void;
  alternarMudo: () => void;
  alternarAleatorio: () => void;
  alternarRepetir: () => void;
  adicionarAFila: (m: Musica) => void;
  tocarEmSeguida: (m: Musica) => void;
  removerDaFila: (i: number) => void;
  moverNaFila: (de: number, para: number) => void;
  pularPara: (i: number) => void;
  limparFila: () => void;
  analisador: () => AnalyserNode | null;
}

const PlayerCtx = createContext<Player>(null as any);
export const usePlayer = () => useContext(PlayerCtx);

let usuarioDaFila = 'anonimo';
const chavePendentes = () => `ekko.eventos.pendentes.${usuarioDaFila}`;
const lerPendentes = (): EventoPendente[] => { try { return JSON.parse(localStorage.getItem(chavePendentes()) ?? '[]'); } catch { return []; } };
const gravarPendentes = (p: EventoPendente[]) => { try { localStorage.setItem(chavePendentes(), JSON.stringify(p.slice(-200))); } catch {  } };

function embaralhar<T>(xs: T[]) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function ProvedorPlayer({ children }: { children: ReactNode }) {
  const { usuario } = useAuth();
  const avisar = useAviso();
  const audioRef = useRef<HTMLAudioElement>(null as any);
  if (!audioRef.current && typeof Audio !== 'undefined') { audioRef.current = new Audio(); audioRef.current.preload = 'auto'; }

  const [fila, setFila] = useState<Musica[]>([]);
  const [indice, setIndice] = useState(-1);
  const [tocando, setTocando] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tempo, setTempo] = useState(0);
  const [duracao, setDuracao] = useState(0);
  const [volume, setVolume] = useState(() => Number(localStorage.getItem('ekko.volume') ?? 0.8));
  const [mudo, setMudo] = useState(false);
  const [aleatorio, setAleatorio] = useState(false);
  const [repetir, setRepetir] = useState<Repetir>('nao');
  const [ouvido, setOuvido] = useState(0);
  const [minimo, setMinimo] = useState(30);
  const [ultimoRegistro, setUltimoRegistro] = useState<UltimoRegistro | null>(null);
  const [carga, setCarga] = useState(0);
  const recarregar = () => setCarga((c) => c + 1);

  const estado = useRef({ fila, indice, repetir, aleatorio });
  estado.current = { fila, indice, repetir, aleatorio };
  const ouvidoRef = useRef(0);
  const ultimoTempoRef = useRef(0);
  const buscandoRef = useRef(false);
  const ordemOriginal = useRef<Musica[] | null>(null);
  const audioCtx = useRef<{ ctx: AudioContext; analisador: AnalyserNode } | null>(null);
  const tentouRecarregar = useRef(false);

  const atual = indice >= 0 ? fila[indice] ?? null : null;

  useEffect(() => {
    api<{ minimoSegundos: number }>('/config')
      .then((c) => { if (Number.isFinite(c?.minimoSegundos) && c.minimoSegundos > 0) setMinimo(c.minimoSegundos); })
      .catch(() => undefined);
  }, []);

  const enviar = useCallback(async (ev: EventoPendente, titulo?: string) => {
    try {
      const r: any = await api('/reproducoes', { corpo: { eventoId: ev.eventoId, musicaId: ev.musicaId, segundos: ev.segundos }, keepalive: true });
      const status = r?.status === 204 ? 'descartado' : r?.status === 'duplicado' ? 'duplicado' : 'registrado';
      if (titulo) setUltimoRegistro({ titulo, segundos: ev.segundos, status, motivo: r?.motivo, em: Date.now() });
      if (status === 'registrado') window.dispatchEvent(new Event('ekko:reproducao-registrada'));
      return true;
    } catch (e: any) {
      if (e?.status && e.status >= 400 && e.status < 500 && ![408, 429].includes(e.status)) return true;
      if (titulo) setUltimoRegistro({ titulo, segundos: ev.segundos, status: 'pendente', motivo: 'Sem conexão: será reenviado com o mesmo eventoId', em: Date.now() });
      return false;
    }
  }, []);

  const reenviarPendentes = useCallback(async () => {
    const pend = lerPendentes();
    if (!pend.length) return;
    const restantes: EventoPendente[] = [];
    for (const ev of pend) if (!(await enviar(ev))) restantes.push({ ...ev, tentativas: ev.tentativas + 1 });
    gravarPendentes(restantes.filter((x) => x.tentativas < 50));
  }, [enviar]);

  useEffect(() => {
    if (!usuario) return;
    usuarioDaFila = usuario.id;
    reenviarPendentes();
    const t = setInterval(reenviarPendentes, 30000);
    return () => clearInterval(t);
  }, [usuario, reenviarPendentes]);

  const finalizarEscuta = useCallback((m: Musica | null) => {
    const segundos = Math.floor(ouvidoRef.current + 1e-6);
    ouvidoRef.current = 0; setOuvido(0);
    if (!m || segundos <= 0) return;
    const ev: EventoPendente = { eventoId: uuid(), musicaId: m.id, segundos, tentativas: 0 };
    gravarPendentes([...lerPendentes(), ev]);
    enviar(ev, m.titulo).then((ok) => { if (ok) gravarPendentes(lerPendentes().filter((x) => x.eventoId !== ev.eventoId)); });
  }, [enviar]);

  const atualRef = useRef<Musica | null>(null);
  atualRef.current = atual;

  useEffect(() => {
    const audio = audioRef.current;
    if (!atual) { audio.removeAttribute('src'); audio.load(); setTocando(false); return; }
    tentouRecarregar.current = false;
    ouvidoRef.current = 0; setOuvido(0); ultimoTempoRef.current = 0;
    setErro(null); setCarregando(true); setTempo(0); setDuracao(atual.previa ? 30 : atual.duracaoSeg);
    audio.src = urlAudio(atual.id);
    audio.play().catch((e) => { if (e?.name !== 'AbortError') setTocando(false); });
  }, [carga]);

  useEffect(() => { audioRef.current.volume = mudo ? 0 : volume; localStorage.setItem('ekko.volume', String(volume)); }, [volume, mudo]);

  const irPara = useCallback((novo: number, origem: 'auto' | 'usuario' = 'usuario') => {
    const { fila: f, repetir: rep } = estado.current;
    finalizarEscuta(atualRef.current);
    if (novo >= f.length) {
      if (rep === 'fila' && f.length) { setIndice(0); recarregar(); }
      else { setTocando(false); audioRef.current.pause(); if (origem === 'auto') audioRef.current.currentTime = 0; }
      return;
    }
    if (novo < 0) novo = 0;
    setIndice(novo); recarregar();
  }, [finalizarEscuta]);

  useEffect(() => {
    const audio = audioRef.current;
    const aoTempo = () => {
      const t = audio.currentTime;
      const delta = t - ultimoTempoRef.current;
      if (!buscandoRef.current && (!audio.paused || audio.ended) && delta > 0 && delta < 1.5) {
        ouvidoRef.current += delta;
        setOuvido(ouvidoRef.current);
      }
      ultimoTempoRef.current = t;
      setTempo(t);
    };
    const aoBuscar = () => { buscandoRef.current = true; };
    const aoBuscou = () => { buscandoRef.current = false; ultimoTempoRef.current = audio.currentTime; };
    const aoTerminar = () => {
      const fim = Number.isFinite(audio.duration) ? audio.duration : audio.currentTime;
      const resto = fim - ultimoTempoRef.current;
      if (!buscandoRef.current && resto > 0 && resto < 1.5) {
        ouvidoRef.current += resto;
        setOuvido(ouvidoRef.current);
      }
      ultimoTempoRef.current = fim;
      if (estado.current.repetir === 'uma') {
        finalizarEscuta(atualRef.current);
        audio.currentTime = 0; ultimoTempoRef.current = 0; audio.play();
        return;
      }
      irPara(estado.current.indice + 1, 'auto');
    };
    const aoErro = () => {
      if (!audio.src || !atualRef.current) return;
      if (!tentouRecarregar.current) {
        tentouRecarregar.current = true;
        const pos = audio.currentTime;
        audio.src = urlAudio(atualRef.current.id);
        audio.currentTime = pos;
        audio.play().catch(() => undefined);
        return;
      }
      setCarregando(false); setTocando(false);
      setErro('Não foi possível reproduzir esta faixa agora. A fonte pode estar indisponível.');
    };
    const ev: [string, () => void][] = [
      ['timeupdate', aoTempo], ['seeking', aoBuscar], ['seeked', aoBuscou], ['ended', aoTerminar], ['error', aoErro],
      ['play', () => setTocando(true)], ['pause', () => setTocando(false)],
      ['waiting', () => setCarregando(true)], ['playing', () => { setCarregando(false); setTocando(true); }],
      ['canplay', () => setCarregando(false)],
      ['loadedmetadata', () => { if (Number.isFinite(audio.duration)) setDuracao(audio.duration); }],
    ];
    ev.forEach(([n, f]) => audio.addEventListener(n, f));
    return () => ev.forEach(([n, f]) => audio.removeEventListener(n, f));
  }, [finalizarEscuta, irPara]);

  useEffect(() => {
    const sair = () => finalizarEscuta(atualRef.current);
    window.addEventListener('pagehide', sair);
    const logout = () => { finalizarEscuta(atualRef.current); audioRef.current.pause(); setFila([]); setIndice(-1); recarregar(); };
    window.addEventListener('ekko:saiu', logout);
    return () => { window.removeEventListener('pagehide', sair); window.removeEventListener('ekko:saiu', logout); };
  }, [finalizarEscuta]);

  const prepararAudioContext = useCallback(() => {
    if (audioCtx.current) { if (audioCtx.current.ctx.state === 'suspended') audioCtx.current.ctx.resume(); return; }
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new Ctx();
      const fonte = ctx.createMediaElementSource(audioRef.current);
      const analisador = ctx.createAnalyser();
      analisador.fftSize = 256; analisador.smoothingTimeConstant = 0.82;
      fonte.connect(analisador); analisador.connect(ctx.destination);
      audioCtx.current = { ctx, analisador };
    } catch {  }
  }, []);

  const alternar = useCallback(() => {
    const audio = audioRef.current;
    if (!atualRef.current) return;
    prepararAudioContext();
    if (audio.paused) audio.play().catch(() => undefined); else audio.pause();
  }, [prepararAudioContext]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable) return;
      if (e.code === 'Space' && atualRef.current) { e.preventDefault(); alternar(); }
      if (e.altKey && e.key === 'ArrowRight') irPara(estado.current.indice + 1);
      if (e.altKey && e.key === 'ArrowLeft') irPara(Math.max(0, estado.current.indice - 1));
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [alternar, irPara]);

  useEffect(() => {
    if (!('mediaSession' in navigator) || !atual) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: atual.titulo, artist: atual.artistas.map((a) => a.nome).join(', '), album: atual.album?.titulo ?? '',
      artwork: atual.capaUrl || atual.album?.capaUrl ? [{ src: (atual.capaUrl ?? atual.album?.capaUrl)!, sizes: '480x480' }] : [],
    });
    navigator.mediaSession.setActionHandler('play', alternar);
    navigator.mediaSession.setActionHandler('pause', alternar);
    navigator.mediaSession.setActionHandler('nexttrack', () => irPara(estado.current.indice + 1));
    navigator.mediaSession.setActionHandler('previoustrack', () => irPara(Math.max(0, estado.current.indice - 1)));
  }, [atual, alternar, irPara]);

  const valor = useMemo<Player>(() => ({
    fila, indice, atual, tocando, carregando, erro, tempo, duracao, volume, mudo, aleatorio, repetir, ouvido, minimo, ultimoRegistro,
    tocarLista: (musicas, inicio = 0) => {
      if (!musicas.length) return;
      prepararAudioContext();
      finalizarEscuta(atualRef.current);
      let lista = musicas;
      ordemOriginal.current = musicas;
      if (estado.current.aleatorio) { const primeira = musicas[inicio]; lista = [primeira, ...embaralhar(musicas.filter((_, i) => i !== inicio))]; inicio = 0; }
      setFila(lista); setIndice(inicio); recarregar();
    },
    tocar: (m) => {
      prepararAudioContext();
      if (atualRef.current?.id === m.id) { alternar(); return; }
      finalizarEscuta(atualRef.current);
      const { fila: f, indice: i } = estado.current;
      const nova = [...f.slice(0, i + 1), m, ...f.slice(i + 1)];
      setFila(nova); setIndice(i + 1); recarregar();
    },
    alternar,
    proxima: () => irPara(estado.current.indice + 1),
    anterior: () => { if (audioRef.current.currentTime > 3) { audioRef.current.currentTime = 0; return; } irPara(Math.max(0, estado.current.indice - 1)); },
    buscar: (seg) => { const a = audioRef.current; if (Number.isFinite(seg)) { buscandoRef.current = true; a.currentTime = Math.max(0, Math.min(seg, a.duration || seg)); } },
    definirVolume: (v) => { setVolume(Math.max(0, Math.min(1, v))); setMudo(false); },
    alternarMudo: () => setMudo((x) => !x),
    alternarAleatorio: () => {
      const { fila: f, indice: i, aleatorio: al } = estado.current;
      if (!al) {
        ordemOriginal.current = f;
        const resto = embaralhar(f.filter((_, k) => k !== i));
        if (i >= 0) { setFila([f[i], ...resto]); setIndice(0); }
        avisar('Reprodução aleatória ativada', 'info');
      } else if (ordemOriginal.current) {
        const orig = ordemOriginal.current.filter((m) => f.some((x) => x.id === m.id));
        const extras = f.filter((m) => !orig.some((x) => x.id === m.id));
        const nova = [...orig, ...extras];
        setFila(nova); setIndice(Math.max(0, nova.findIndex((m) => m.id === f[i]?.id)));
        avisar('Reprodução aleatória desativada', 'info');
      }
      setAleatorio(!al);
    },
    alternarRepetir: () => setRepetir((r) => {
      const n: Repetir = r === 'nao' ? 'fila' : r === 'fila' ? 'uma' : 'nao';
      avisar(n === 'nao' ? 'Repetição desativada' : n === 'fila' ? 'Repetindo a fila' : 'Repetindo a música atual', 'info');
      return n;
    }),
    adicionarAFila: (m) => {
      setFila((f) => [...f, m]);
      if (estado.current.indice < 0) { setIndice(estado.current.fila.length); recarregar(); }
      avisar(`“${m.titulo}” adicionada à fila`);
    },
    tocarEmSeguida: (m) => {
      const { fila: f, indice: i } = estado.current;
      setFila([...f.slice(0, i + 1), m, ...f.slice(i + 1)]);
      if (i < 0) { setIndice(0); recarregar(); }
      avisar(`“${m.titulo}” vai tocar em seguida`);
    },
    removerDaFila: (k) => {
      const { fila: f, indice: i } = estado.current;
      if (k === i) return;
      setFila(f.filter((_, x) => x !== k));
      if (k < i) setIndice(i - 1);
    },
    moverNaFila: (de, para) => {
      const { fila: f, indice: i } = estado.current;
      if (de === para || para < 0 || para >= f.length) return;
      const nova = [...f]; const [m] = nova.splice(de, 1); nova.splice(para, 0, m);
      setFila(nova);
      setIndice(nova.indexOf(f[i]));
    },
    pularPara: (k) => { prepararAudioContext(); irPara(k); },
    limparFila: () => { const { fila: f, indice: i } = estado.current; if (i >= 0) { setFila([f[i]]); setIndice(0); } else setFila([]); },
    analisador: () => audioCtx.current?.analisador ?? null,
  }), [fila, indice, atual, tocando, carregando, erro, tempo, duracao, volume, mudo, aleatorio, repetir, ouvido, minimo, ultimoRegistro,
    alternar, irPara, finalizarEscuta, prepararAudioContext, avisar]);

  return <PlayerCtx.Provider value={valor}>{children}</PlayerCtx.Provider>;
}
