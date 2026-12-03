import { BadRequestException, Body, Controller, Get, HttpCode, Module, Post, Query, Res, ServiceUnavailableException } from '@nestjs/common';
import { IsIn, IsInt, IsObject, IsOptional, Max, Min } from 'class-validator';
import type { Response } from 'express';
import { Neo4jService, int, normalizar } from '../neo4j/neo4j.service';
import { Perfis, Publico, UsuarioAtual, UsuarioToken } from '../comum/seguranca';
import { ESQUEMA } from '../banco/esquema';
import { Q1_HISTORICO } from '../reproducao/consultas';
import { Q4_ESTATISTICAS_ARTISTAS } from '../reproducao/consultas';
import { Q5_DETALHE_MUSICA } from '../catalogo/consultas';
import { Q2_TAMBEM_OUVIRAM } from '../recomendacao/consultas';
import { Q3_ADICIONAR_FAIXA } from '../playlists/consultas';
import { DadosService } from './dados.service';
import { ImportacaoModule } from '../importacao/importacao';
import { ImportacaoService } from '../importacao/importacao.service';
import * as Q from './consultas';

export const CONSULTAS_CRITICAS: Record<string, { titulo: string; caminho: string; cypher: string; esperado: string; escrita?: boolean }> = {
  Q1: { titulo: 'Últimas 50 músicas ouvidas pelo usuário', caminho: 'Usuario.id → OUVIU → Musica', cypher: Q1_HISTORICO, esperado: 'NodeUniqueIndexSeek' },
  Q2: { titulo: 'Quem ouviu a música X também ouviu', caminho: 'Musica.id ← ESCUTA ← Usuario → ESCUTA → Musica', cypher: Q2_TAMBEM_OUVIRAM, esperado: 'NodeUniqueIndexSeek' },
  Q3: { titulo: 'Permissão e inclusão na playlist sem repetir', caminho: 'Usuario → CRIOU | COLABORA_EM → Playlist → CONTEM_FAIXA → Musica', cypher: Q3_ADICIONAR_FAIXA, esperado: 'NodeUniqueIndexSeek', escrita: true },
  Q4: { titulo: 'Reproduções por artista por dia (30 dias)', caminho: 'EstatisticaDiaria.data (intervalo) ← TEM_ESTATISTICA ← Artista', cypher: Q4_ESTATISTICAS_ARTISTAS, esperado: 'NodeIndexSeekByRange' },
  Q5: { titulo: 'Todos os dados da música', caminho: 'Musica.id → CONTEM, INTERPRETADA_POR, PRODUZIDA_POR, TEM_TAG', cypher: Q5_DETALHE_MUSICA, esperado: 'NodeUniqueIndexSeek' },
};

class LabDto {
  @IsIn(['Q1', 'Q2', 'Q3', 'Q4', 'Q5']) consulta: string;
  @IsOptional() @IsObject() parametros?: Record<string, unknown>;
  @IsOptional() @IsIn(['PROFILE', 'EXPLAIN']) modo?: 'PROFILE' | 'EXPLAIN';
}
class CargaDto {
  @IsOptional() @IsInt() @Min(10) @Max(5000) usuarios?: number;
  @IsOptional() @IsInt() @Min(100) @Max(300000) reproducoes?: number;
}
class RemoverDto { @IsIn(['demo', 'carga']) marca: 'demo' | 'carga'; }

function plano(p: any): any {
  if (!p) return null;
  const args = normalizar(p.arguments ?? {});
  return {
    operador: String(p.operatorType).replace(/@.*$/, ''),
    detalhes: args.Details ?? args.details ?? '',
    identificadores: p.identifiers,
    dbHits: normalizar(p.dbHits) ?? 0,
    linhas: normalizar(p.rows) ?? args.EstimatedRows ?? 0,
    linhasEstimadas: args.EstimatedRows ? Math.round(args.EstimatedRows) : undefined,
    filhos: (p.children ?? []).map(plano),
  };
}
const folhas = (n: any): string[] => (!n ? [] : n.filhos.length ? n.filhos.flatMap(folhas) : [n.operador]);
const somaHits = (n: any): number => (!n ? 0 : (n.dbHits || 0) + n.filhos.reduce((s: number, f: any) => s + somaHits(f), 0));

@Controller()
export class AdminController {
  constructor(private readonly db: Neo4jService, private readonly dados: DadosService, private readonly importacao: ImportacaoService) {}

  @Publico() @Get('health')
  async health(@Res() res: Response) {
    const inicio = Date.now();
    try {
      await this.db.driver.verifyConnectivity();
      return res.json({ status: 'ok', neo4j: 'ok', latenciaMs: Date.now() - inicio, em: new Date().toISOString() });
    } catch {
      throw new ServiceUnavailableException({ status: 'erro', neo4j: 'indisponível' });
    }
  }

  @Get('monitor')
  monitor(@UsuarioAtual() u: UsuarioToken, @Query('desde') desde = '0', @Query('todos') todos?: string) {
    const verTodos = todos === 'true' && u.perfil === 'ADMIN';
    return this.db.consultasRecentes(Number(desde) || 0, verTodos ? undefined : u.sub);
  }

  @Get('admin/lab') @Perfis('ADMIN')
  async lab() {
    const [ex] = await this.db.ler('Parâmetros de exemplo do laboratório', Q.PARAMETROS_DE_EXEMPLO);
    const e = ex ?? {};
    const parametros: Record<string, Record<string, unknown>> = {
      Q1: { usuarioId: e.usuarioId, limite: 50 },
      Q2: { usuarioId: e.usuarioId, musicaId: e.musicaPopular, limite: 12 },
      Q3: { usuarioId: e.usuarioId, playlistId: e.playlistId, musicaId: e.musicaFora },
      Q4: { dias: 30, artistaId: null },
      Q5: { usuarioId: e.usuarioId, musicaId: e.musicaPopular },
    };
    return {
      consultas: Object.entries(CONSULTAS_CRITICAS).map(([id, c]) => ({ id, ...c, cypher: c.cypher.trim(), parametros: parametros[id] })),
      esquema: ESQUEMA,
      indicesNoBanco: await this.db.autoCommit('Índices existentes', 'SHOW INDEXES YIELD name, type, entityType, labelsOrTypes, properties, state RETURN name, type, entityType, labelsOrTypes, properties, state ORDER BY name'),
      restricoesNoBanco: await this.db.autoCommit('Restrições existentes', 'SHOW CONSTRAINTS YIELD name, type, entityType, labelsOrTypes, properties RETURN name, type, entityType, labelsOrTypes, properties ORDER BY name'),
    };
  }

  @Post('admin/lab/executar') @Perfis('ADMIN') @HttpCode(200)
  async executar(@Body() dto: LabDto) {
    const c = CONSULTAS_CRITICAS[dto.consulta];
    const params: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dto.parametros ?? {})) params[k] = typeof v === 'number' && Number.isInteger(v) ? int(v) : v;
    const modo = dto.modo ?? 'PROFILE';
    const sessao = this.db.driver.session();
    const tx = sessao.beginTransaction();
    const inicio = Date.now();
    try {
      const r = await tx.run(`${modo}\n${c.cypher.trim()}`, params);
      const ms = Date.now() - inicio;
      const arvore = plano(r.summary.profile || r.summary.plan);
      this.db.registrar(`Laboratório — ${modo} ${dto.consulta}`, `${modo} ${c.cypher.trim()}`, params, ms, r.records.length);
      const entradas = folhas(arvore);
      return {
        consulta: dto.consulta, modo, ms, linhas: r.records.length,
        resultado: r.records.slice(0, 10).map((x) => normalizar(x.toObject())),
        plano: arvore, dbHitsTotal: somaHits(arvore), operadoresDeEntrada: [...new Set(entradas)],
        semVarreduraCompleta: !entradas.some((o) => /AllNodesScan|NodeByLabelScan/.test(o)),
        esperado: c.esperado, atendeEsperado: entradas.some((o) => o.startsWith(c.esperado)),
        observacao: c.escrita ? 'Consulta de escrita executada em transação desfeita (rollback): nenhuma alteração foi gravada.' : undefined,
      };
    } catch (e: any) {
      throw new BadRequestException(`Erro ao executar ${dto.consulta}: ${e.message}`);
    } finally {
      await tx.rollback().catch(() => undefined);
      await sessao.close();
    }
  }

  @Get('admin/dados') @Perfis('ADMIN')
  async estado() { return { contagens: await this.dados.contagens(), tarefa: this.dados.tarefa, importacao: this.importacao.status }; }

  @Post('admin/dados/carga') @Perfis('ADMIN')
  carga(@Body() dto: CargaDto) {
    const u = dto.usuarios ?? 1000; const r = dto.reproducoes ?? 100000;
    return this.dados.iniciar(`Carga sintética (${u} usuários, ${r} reproduções)`, (p) => this.dados.gerarCarga(u, r, p));
  }
  @Post('admin/dados/historico-demo') @Perfis('ADMIN')
  historicoDemo() { return this.dados.iniciar('Gerar histórico de demonstração', (p) => this.dados.gerarHistoricoDemo(p)); }
  @Post('admin/dados/remover') @Perfis('ADMIN')
  remover(@Body() dto: RemoverDto) { return this.dados.iniciar(`Remover dados (${dto.marca})`, (p) => this.dados.removerMarcados(dto.marca, p)); }
  @Post('admin/dados/recalcular') @Perfis('ADMIN')
  recalcular() { return this.dados.iniciar('Recalcular contadores ESCUTA e EstatisticaDiaria', (p) => this.dados.recalcular(p)); }
}

@Module({ imports: [ImportacaoModule], providers: [DadosService], controllers: [AdminController], exports: [DadosService] })
export class AdminModule {}
