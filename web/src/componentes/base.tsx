import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Disc3, Music2, UserRound, X, AlertTriangle, Loader2 } from 'lucide-react';
import { artistasOrdenados, capaDe, type Musica } from '../lib/api';

export function Capa({ src, alt = '', tamanho, redonda, icone = 'musica', className = '' }: {
  src?: string | null; alt?: string; tamanho?: number; redonda?: boolean; icone?: 'musica' | 'artista' | 'album'; className?: string;
}) {
  const estilo = tamanho ? { width: tamanho, height: tamanho } : undefined;
  const Icone = icone === 'artista' ? UserRound : icone === 'album' ? Disc3 : Music2;
  return (
    <div className={`capa ${redonda ? 'capa-redonda' : ''} ${className}`} style={estilo}>
      {src ? <img src={src} alt={alt} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
        : <Icone aria-hidden size={tamanho ? Math.max(16, tamanho * 0.36) : 28} />}
    </div>
  );
}

export const CapaMusica = ({ m, tamanho, className }: { m?: Musica | null; tamanho?: number; className?: string }) =>
  <Capa src={capaDe(m)} alt={m ? `Capa de ${m.titulo}` : ''} tamanho={tamanho} className={className} />;

export function LinksArtistas({ m, className = '' }: { m: Musica; className?: string }) {
  const lista = artistasOrdenados(m);
  return (
    <span className={`links-artistas ${className}`}>
      {lista.map((a, i) => (
        <span key={a.id}>{i > 0 && ', '}<Link to={`/artista/${a.id}`} onClick={(e) => e.stopPropagation()}>{a.nome}</Link></span>
      ))}
    </span>
  );
}

export const SeloExplicito = () => <span className="selo selo-e" title="Conteúdo explícito" aria-label="Conteúdo explícito">E</span>;
export const SeloPrevia = () => <span className="selo selo-previa" title="Prévia de 30 segundos fornecida pela Deezer">Prévia</span>;

export function Carregando({ texto = 'Carregando...' }: { texto?: string }) {
  return <div className="estado" role="status"><Loader2 className="girando" aria-hidden /> <span>{texto}</span></div>;
}
export function Erro({ texto, tentar }: { texto: string; tentar?: () => void }) {
  return (
    <div className="estado estado-erro" role="alert">
      <AlertTriangle aria-hidden /> <span>{texto}</span>
      {tentar && <button className="botao botao-fantasma botao-pequeno" onClick={tentar}>Tentar novamente</button>}
    </div>
  );
}
export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="vazio">
      <div className="vazio-eco" aria-hidden><span /><span /><span /></div>
      <h3>{titulo}</h3>
      {texto && <p className="texto-suave">{texto}</p>}
      {acao}
    </div>
  );
}

export function Modal({ titulo, aoFechar, children, largo, rodape }: { titulo: string; aoFechar: () => void; children: ReactNode; largo?: boolean; rodape?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar(); };
    window.addEventListener('keydown', tecla);
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.modal-fechar)')?.focus();
    return () => window.removeEventListener('keydown', tecla);
  }, [aoFechar]);
  return (
    <div className="modal-fundo" onMouseDown={aoFechar}>
      <div ref={ref} className={`modal ${largo ? 'modal-largo' : ''}`} role="dialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal-topo">
          <h2>{titulo}</h2>
          <button className="icone-botao modal-fechar" onClick={aoFechar} aria-label="Fechar"><X /></button>
        </header>
        <div className="modal-corpo">{children}</div>
        {rodape && <footer className="modal-acoes">{rodape}</footer>}
      </div>
    </div>
  );
}

export function Abas<T extends string>({ abas, atual, aoMudar }: { abas: { id: T; rotulo: string }[]; atual: T; aoMudar: (id: T) => void }) {
  return (
    <div className="abas" role="tablist">
      {abas.map((a) => (
        <button key={a.id} role="tab" aria-selected={atual === a.id} className={`aba ${atual === a.id ? 'ativa' : ''}`} onClick={() => aoMudar(a.id)}>{a.rotulo}</button>
      ))}
    </div>
  );
}

export function Paginacao({ pagina, total, tamanho, aoMudar }: { pagina: number; total: number; tamanho: number; aoMudar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / tamanho));
  if (paginas <= 1) return null;
  return (
    <nav className="paginacao" aria-label="Paginação">
      <button className="botao botao-fantasma botao-pequeno" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)}>Anterior</button>
      <span className="texto-suave">Página {pagina} de {paginas}</span>
      <button className="botao botao-fantasma botao-pequeno" disabled={pagina >= paginas} onClick={() => aoMudar(pagina + 1)}>Próxima</button>
    </nav>
  );
}

export function Cabecalho({ titulo, subtitulo, acoes }: { titulo: string; subtitulo?: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="cabecalho-pagina">
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p className="texto-suave">{subtitulo}</p>}
      </div>
      {acoes && <div className="cabecalho-acoes">{acoes}</div>}
    </header>
  );
}

export function Prateleira({ titulo, children, link }: { titulo: string; children: ReactNode; link?: { para: string; rotulo: string } }) {
  return (
    <section className="prateleira">
      <div className="prateleira-topo">
        <h2>{titulo}</h2>
        {link && <Link className="link-suave" to={link.para}>{link.rotulo}</Link>}
      </div>
      <div className="prateleira-itens">{children}</div>
    </section>
  );
}
