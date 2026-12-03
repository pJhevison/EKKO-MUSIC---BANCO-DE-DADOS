import { Controller, Get, Module, Param, Query } from '@nestjs/common';
import { Neo4jService, int } from '../neo4j/neo4j.service';
import { UsuarioAtual, UsuarioToken } from '../comum/seguranca';
import { limite } from '../comum/util';
import * as Q from './consultas';

@Controller()
export class RecomendacaoController {
  constructor(private readonly db: Neo4jService) {}

  @Get('musicas/:id/tambem-ouviram')
  tambemOuviram(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Query('limite') l?: string) {
    return this.db.ler('Q2 — Quem ouviu também ouviu', Q.Q2_TAMBEM_OUVIRAM, { usuarioId: u.sub, musicaId: id, limite: int(limite(l, 12, 50)) });
  }

  @Get('recomendacoes')
  async recomendacoes(@UsuarioAtual() u: UsuarioToken, @Query('limite') l?: string) {
    const lim = int(limite(l, 12, 50));
    const p = { usuarioId: u.sub, limite: lim };
    const [paraVoce, porGenero, deArtistas, [ultima]] = await Promise.all([
      this.db.ler('Recomendação — ouvintes em comum (3 saltos)', Q.PARA_VOCE, p),
      this.db.ler('Recomendação — afinidade de gênero', Q.POR_GENERO, p),
      this.db.ler('Recomendação — artistas seguidos', Q.DE_ARTISTAS_SEGUIDOS, p),
      this.db.ler('Última música ouvida', Q.ULTIMA_OUVIDA, { usuarioId: u.sub }),
    ]);
    const porUltima = ultima
      ? await this.db.ler('Q2 — Porque você ouviu (última música)', Q.Q2_TAMBEM_OUVIRAM, { usuarioId: u.sub, musicaId: ultima.id, limite: lim })
      : [];
    return {
      porUltima: ultima ? {
        musica: ultima,
        itens: porUltima.map((r) => ({ ...r, motivo: `${r.ouvintesEmComum} ${r.ouvintesEmComum === 1 ? 'pessoa que ouviu' : 'pessoas que ouviram'} “${ultima.titulo}” também ${r.ouvintesEmComum === 1 ? 'ouviu' : 'ouviram'} esta` })),
      } : null,
      paraVoce: paraVoce.map((r) => ({
        ...r,
        motivo: r.porque.length
          ? `${r.ouvintesEmComum} ${r.ouvintesEmComum === 1 ? 'pessoa que ouviu' : 'pessoas que ouviram'} ${r.porque.map((t: string) => `“${t}”`).join(' e ')} também ${r.ouvintesEmComum === 1 ? 'ouviu' : 'ouviram'} esta`
          : `${r.ouvintesEmComum} ${r.ouvintesEmComum === 1 ? 'pessoa com gosto parecido com o seu ouviu' : 'pessoas com gosto parecido com o seu ouviram'} esta`,
      })),
      porGenero: porGenero.map((r) => ({ ...r, motivo: `Combina com ${r.tags.join(' e ')}, gêneros que você ouve` })),
      deArtistas: deArtistas.map((r) => ({ ...r, motivo: `De ${r.artista}, que você segue` })),
    };
  }

  @Get('eu/constelacao')
  async constelacao(@UsuarioAtual() u: UsuarioToken) {
    const musicas = await this.db.ler('Constelação — músicas mais ouvidas', Q.CONSTELACAO_MUSICAS, { usuarioId: u.sub });
    const ids = musicas.map((m) => m.id);
    const [playlists, vizinhos, recs] = await Promise.all([
      this.db.ler('Constelação — playlists', Q.CONSTELACAO_PLAYLISTS, { usuarioId: u.sub, ids }),
      this.db.ler('Constelação — ouvintes em comum', Q.CONSTELACAO_VIZINHOS, { usuarioId: u.sub, ids }),
      this.db.ler('Constelação — recomendações', Q.PARA_VOCE, { usuarioId: u.sub, limite: int(6) }),
    ]);
    const ligacoesRec = recs.length && vizinhos.length
      ? await this.db.ler('Constelação — caminho das recomendações', Q.CONSTELACAO_RECOMENDADAS, { vizinhos: vizinhos.map((v) => v.id), recs: recs.map((r) => r.musica.id) })
      : [];

    const nos: any[] = [{ id: 'eu', tipo: 'usuario', rotulo: 'Você' }];
    const arestas: any[] = [];
    const add = (n: any) => { if (!nos.find((x) => x.id === n.id)) nos.push(n); };
    for (const m of musicas) {
      add({ id: `m:${m.id}`, tipo: 'musica', rotulo: m.titulo, capa: m.capa, peso: m.total, ref: m.id });
      arestas.push({ de: 'eu', para: `m:${m.id}`, tipo: 'ESCUTA', peso: m.total });
      for (const a of m.artistas) { add({ id: `a:${a.id}`, tipo: 'artista', rotulo: a.nome, ref: a.id }); arestas.push({ de: `m:${m.id}`, para: `a:${a.id}`, tipo: 'INTERPRETADA_POR' }); }
      for (const t of m.tags.slice(0, 2)) { add({ id: `t:${t}`, tipo: 'tag', rotulo: t, ref: t }); arestas.push({ de: `m:${m.id}`, para: `t:${t}`, tipo: 'TEM_TAG' }); }
    }
    for (const p of playlists) {
      add({ id: `p:${p.id}`, tipo: 'playlist', rotulo: p.nome, ref: p.id });
      arestas.push({ de: 'eu', para: `p:${p.id}`, tipo: 'CRIOU/COLABORA_EM' });
      for (const mid of p.musicas) arestas.push({ de: `p:${p.id}`, para: `m:${mid}`, tipo: 'CONTEM_FAIXA' });
    }
    vizinhos.forEach((v, i) => {
      const vid = `o:${i + 1}`;
      add({ id: vid, tipo: 'ouvinte', rotulo: `Ouvinte ${i + 1}`, peso: v.comuns.length });
      for (const mid of v.comuns) arestas.push({ de: vid, para: `m:${mid}`, tipo: 'ESCUTA' });
      const l = ligacoesRec.find((x) => x.vizinho === v.id);
      for (const rid of l?.recs ?? []) {
        const r = recs.find((x) => x.musica.id === rid);
        if (!r) continue;
        add({ id: `r:${rid}`, tipo: 'recomendada', rotulo: r.musica.titulo, capa: r.musica.capaUrl ?? r.musica.album?.capaUrl, ref: rid });
        arestas.push({ de: vid, para: `r:${rid}`, tipo: 'ESCUTA' });
      }
    });
    return { nos, arestas };
  }
}

@Module({ controllers: [RecomendacaoController] })
export class RecomendacaoModule {}
