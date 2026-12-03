import { useState } from 'react';
import { numero } from '../lib/api';

export function BarrasDiarias({ dados, rotulo = 'reproduções' }: { dados: { data: string; valor: number }[]; rotulo?: string }) {
  const [dica, setDica] = useState<{ x: number; texto: string } | null>(null);
  const max = Math.max(1, ...dados.map((d) => d.valor));
  const w = 720, h = 180, base = 156, larg = w / Math.max(1, dados.length);
  if (!dados.length) return <p className="texto-suave">Sem reproduções no período.</p>;
  const fmt = (s: string) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return (
    <div className="grafico" onMouseLeave={() => setDica(null)}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Gráfico de ${rotulo} por dia`}>
        <line x1={0} x2={w} y1={base} y2={base} className="grafico-eixo" />
        {[0.5, 1].map((f) => <line key={f} x1={0} x2={w} y1={base - f * 140} y2={base - f * 140} className="grafico-grade" />)}
        <text x={2} y={base - 140 - 4} className="grafico-rotulo">{numero(max)}</text>
        {dados.map((d, i) => {
          const alt = Math.max(2, (d.valor / max) * 140);
          return (
            <g key={d.data}>
              <rect x={i * larg + 1} y={base - alt} width={Math.max(2, larg - 2)} height={alt} rx={Math.min(4, larg / 3)} className="grafico-barra" />
              <rect x={i * larg} y={0} width={larg} height={h} fill="transparent"
                onMouseEnter={() => setDica({ x: ((i + 0.5) * larg) / w, texto: `${fmt(d.data)}: ${numero(d.valor)} ${rotulo}` })} />
              {(i === 0 || i === dados.length - 1 || i % Math.ceil(dados.length / 6) === 0) && <text x={i * larg + larg / 2} y={h - 4} textAnchor="middle" className="grafico-rotulo">{fmt(d.data)}</text>}
            </g>
          );
        })}
      </svg>
      {dica && <div className="grafico-dica" style={{ left: `${dica.x * 100}%` }}>{dica.texto}</div>}
    </div>
  );
}

export function BarrasHorizontais({ itens }: { itens: { rotulo: string; valor: number; link?: string }[] }) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  if (!itens.length) return <p className="texto-suave">Sem dados no período.</p>;
  return (
    <ul className="barras-h">
      {itens.map((i) => (
        <li key={i.rotulo} title={`${i.rotulo}: ${numero(i.valor)}`}>
          <span className="barras-h-rotulo">{i.rotulo}</span>
          <span className="barras-h-trilho"><span className="barras-h-barra" style={{ width: `${(i.valor / max) * 100}%` }} /></span>
          <span className="barras-h-valor">{numero(i.valor)}</span>
        </li>
      ))}
    </ul>
  );
}

export function MapaDeCalor({ linhas, dias }: { linhas: { artista: string; valores: Record<string, number>; total: number }[]; dias: string[] }) {
  const max = Math.max(1, ...linhas.flatMap((l) => Object.values(l.valores)));
  const fmt = (s: string) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return (
    <div className="calor-rolagem">
      <table className="calor">
        <thead><tr><th scope="col">Artista</th>{dias.map((d, i) => <th key={d} scope="col" className="calor-dia">{i % 5 === 0 || i === dias.length - 1 ? fmt(d) : ''}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.artista}>
              <th scope="row">{l.artista}</th>
              {dias.map((d) => {
                const v = l.valores[d] ?? 0;
                return <td key={d} title={`${l.artista}, ${fmt(d)}: ${v} reproduções`} style={{ ['--i' as any]: v ? 0.18 + 0.82 * (v / max) : 0 }} className={v ? 'cheia' : ''}><span className="sr">{v}</span></td>;
              })}
              <td className="calor-total">{numero(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
