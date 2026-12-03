import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePlayer } from '../lib/player';

const reduzirMovimento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function MotorDeEnergia() {
  const { analisador, tocando } = usePlayer();
  useEffect(() => {
    const raiz = document.documentElement;
    if (!tocando || reduzirMovimento()) { raiz.style.setProperty('--energia', '0'); return; }
    let quadro = 0; let suave = 0;
    const dados = new Uint8Array(128);
    const passo = () => {
      const a = analisador();
      if (a) {
        a.getByteFrequencyData(dados);
        let soma = 0; for (let i = 1; i < 10; i++) soma += dados[i];
        const e = Math.min(1, Math.max(0, (soma / 9 / 255 - 0.35) / 0.6));
        suave = suave * 0.7 + e * 0.3;
        raiz.style.setProperty('--energia', suave.toFixed(3));
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(quadro); raiz.style.setProperty('--energia', '0'); };
  }, [tocando, analisador]);
  return null;
}

export function Espectro() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { analisador, tocando } = usePlayer();
  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const ctx = c.getContext('2d')!;
    let quadro = 0;
    const dados = new Uint8Array(128);
    const desenhar = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const a = analisador();
      const barras = Math.floor(w / 6);
      if (a && tocando) a.getByteFrequencyData(dados); else dados.fill(0);
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, '#FF5A0A'); grad.addColorStop(1, '#FFB347');
      ctx.fillStyle = grad;
      for (let i = 0; i < barras; i++) {
        const meio = barras / 2;
        const dist = Math.abs(i - meio) / meio;
        const v = dados[Math.min(90, Math.floor(dist * 90))] / 255;
        const alt = Math.max(1, v * v * h);
        ctx.globalAlpha = 0.35 + v * 0.65;
        ctx.fillRect(i * 6, h - alt, 4, alt);
      }
      if (tocando && !reduzirMovimento()) quadro = requestAnimationFrame(desenhar);
    };
    desenhar();
    return () => cancelAnimationFrame(quadro);
  }, [analisador, tocando]);
  return <canvas ref={canvas} className="espectro" aria-hidden />;
}

export function Marca({ compacta }: { compacta?: boolean }) {
  return (
    <span className={`marca ${compacta ? 'marca-compacta' : ''}`} aria-label="EKKO Music">
      <svg viewBox="0 0 40 40" className="marca-eco" aria-hidden>
        <circle cx="20" cy="20" r="17" className="anel anel-2" />
        <circle cx="20" cy="20" r="11.5" className="anel anel-1" />
        <circle cx="20" cy="20" r="6" className="nucleo" />
      </svg>
      {!compacta && <span className="marca-texto">EKKO<small>music</small></span>}
    </span>
  );
}

export function Disco({ capa, tocando }: { capa?: string | null; tocando: boolean }) {
  return (
    <div className={`disco ${tocando ? 'girando-disco' : ''}`} aria-hidden>
      <div className="disco-sulcos" />
      <div className="disco-rotulo">{capa ? <img src={capa} alt="" /> : null}</div>
      <div className="disco-furo" />
    </div>
  );
}

export function CanvasTocando({ capa, video, tocando, children }: { capa?: string | null; video?: string | null; tocando: boolean; children?: ReactNode }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [video]);
  const comVideo = !!video && !falhou;
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (tocando && !reduzirMovimento()) v.play().catch(() => undefined); else v.pause();
  }, [tocando, comVideo, video]);
  return (
    <div className={`canvas-tocando ${tocando ? '' : 'pausado'} ${comVideo ? 'com-video' : ''}`}>
      {comVideo ? (
        <video ref={ref} key={video!} src={video!} muted loop playsInline preload="auto" poster={capa ?? undefined} onError={() => setFalhou(true)} aria-hidden />
      ) : (
        <div className="canvas-gerado" aria-hidden>
          {capa ? <div className="canvas-fundo" style={{ backgroundImage: `url("${capa}")` }} /> : <div className="canvas-fundo canvas-fundo-vazio" />}
          <div className="canvas-brilho" />
          {capa && <img className="canvas-capa" src={capa} alt="" />}
        </div>
      )}
      <div className="canvas-degrade" />
      <div className="canvas-textos">{children}</div>
    </div>
  );
}

export function PreviaLetra({ letra }: { letra: string }) {
  const [aberta, setAberta] = useState(false);
  const linhas = letra.split(/\r?\n/);
  const longa = linhas.filter((l) => l.trim()).length > 4;
  return (
    <section className={`previa-letra ${aberta || !longa ? 'aberta' : ''}`} aria-label="Letra">
      <h4>{aberta || !longa ? 'Letra' : 'Prévia da letra'}</h4>
      <p className="previa-letra-texto">{aberta || !longa ? letra : linhas.filter((l) => l.trim()).slice(0, 6).join('\n')}</p>
      {longa && <button type="button" className="botao botao-fantasma botao-pequeno" onClick={() => setAberta(!aberta)} aria-expanded={aberta}>{aberta ? 'Mostrar menos' : 'Mostrar letra completa'}</button>}
    </section>
  );
}
