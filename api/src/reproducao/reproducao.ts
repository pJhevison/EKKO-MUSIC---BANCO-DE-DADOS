import { Body, Controller, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Post, Query, Res } from '@nestjs/common';
import { IsInt, IsString, IsUUID, Max, Min } from 'class-validator';
import type { Response } from 'express';
import { Neo4jService, int } from '../neo4j/neo4j.service';
import { Perfis, Publico, UsuarioAtual, UsuarioToken } from '../comum/seguranca';
import { config } from '../config';
import { limite } from '../comum/util';
import * as Q from './consultas';


export class EventoReproducaoDto {
  @IsUUID('4', { message: 'eventoId deve ser um UUID gerado pelo player.' }) eventoId: string;
  @IsString() musicaId: string;
  @IsInt() @Min(0) @Max(36000) segundos: number;
}

export type ResultadoRegistro =
  | { status: 'registrado'; totalDoPar: number; artistasAtualizados: number }
  | { status: 'duplicado' }
  | { status: 'descartado'; motivo: string };

@Injectable()
export class ReproducaoService {
  constructor(private readonly db: Neo4jService) {}

  async registrar(usuarioId: string, dto: EventoReproducaoDto): Promise<ResultadoRegistro> {
    const minimo = config.minimoSegundos;
    if (dto.segundos < minimo) return { status: 'descartado', motivo: `Ouvida por ${dto.segundos}s (mínimo ${minimo}s).` };
    try {
      return await this.db.transacao(async (tx) => {
        const [m] = await tx.run('Registro de reprodução — bloqueio e leitura', Q.INICIAR_REGISTRO, { usuarioId, musicaId: dto.musicaId });
        if (!m) throw new NotFoundException('Música não encontrada.');
        if (m.explicito && !m.maior) throw new ForbiddenException('Conteúdo explícito indisponível para menores de 18 anos.');
        const limiteFaixa = m.previa ? Math.min(m.duracao || 30, 30) : m.duracao;
        if (dto.segundos > limiteFaixa + 5) return { status: 'descartado', motivo: 'Tempo ouvido maior que a duração da faixa.' } as const;

        const ja = await tx.run('Idempotência (restrição ouviu_id)', Q.EVENTO_JA_REGISTRADO, { eventoId: dto.eventoId });
        if (ja.length) return { status: 'duplicado' } as const;

        const [r] = await tx.run('Registrar reprodução — OUVIU + ESCUTA + EstatisticaDiaria', Q.REGISTRAR_REPRODUCAO, {
          usuarioId, musicaId: dto.musicaId, eventoId: dto.eventoId, segundos: int(dto.segundos), chave: `${usuarioId}:${dto.musicaId}`,
        });
        return { status: 'registrado', totalDoPar: r?.totalDoPar ?? 1, artistasAtualizados: r?.artistasAtualizados ?? 0 } as const;
      });
    } catch (e: any) {
      if (e?.code === 'Neo.ClientError.Schema.ConstraintValidationFailed' && String(e.message).includes('OUVIU')) return { status: 'duplicado' };
      throw e;
    }
  }
}

@Controller()
export class ReproducaoController {
  constructor(private readonly svc: ReproducaoService, private readonly db: Neo4jService) {}

  @Get('config') @Publico()
  configuracao() {
    return { minimoSegundos: config.minimoSegundos, modo: config.minimoSegundos === 30 ? 'oficial' : 'apresentacao' };
  }

  @Post('reproducoes')
  async registrar(@UsuarioAtual() u: UsuarioToken, @Body() dto: EventoReproducaoDto, @Res() res: Response) {
    const r = await this.svc.registrar(u.sub, dto);
    if (r.status === 'descartado') return res.status(204).setHeader('X-Motivo', encodeURIComponent(r.motivo)).end();
    if (r.status === 'duplicado') return res.status(200).json({ ...r, mensagem: 'Evento já registrado anteriormente (reenvio idempotente).' });
    return res.status(201).json(r);
  }

  @Get('eu/historico')
  historico(@UsuarioAtual() u: UsuarioToken, @Query('limite') l?: string) {
    return this.db.ler('Q1 — Histórico de reprodução', Q.Q1_HISTORICO, { usuarioId: u.sub, limite: int(limite(l, 50, 50)) });
  }

  @Get('eu/mais-ouvidas')
  maisOuvidas(@UsuarioAtual() u: UsuarioToken, @Query('limite') l?: string) {
    return this.db.ler('Mais ouvidas (contador ESCUTA)', Q.MAIS_OUVIDAS_DO_USUARIO, { usuarioId: u.sub, limite: int(limite(l, 20, 100)) });
  }

  @Get('admin/estatisticas') @Perfis('ADMIN')
  estatisticas(@Query('dias') dias?: string, @Query('artistaId') artistaId?: string) {
    return this.db.ler('Q4 — Estatísticas por artista', Q.Q4_ESTATISTICAS_ARTISTAS, { dias: int(limite(dias, 30, 365)), artistaId: artistaId || null });
  }

  @Get('admin/painel') @Perfis('ADMIN')
  async painel() {
    const [[contagens], porDia, topArtistas, topMusicas, [perfis]] = await Promise.all([
      this.db.ler('Painel — contagens', Q.CONTAGENS),
      this.db.ler('Painel — reproduções por dia', Q.REPRODUCOES_POR_DIA),
      this.db.ler('Painel — top artistas (Q4)', Q.TOP_ARTISTAS_30),
      this.db.ler('Painel — top músicas', Q.TOP_MUSICAS_30),
      this.db.ler('Painel — perfis e fontes', Q.PERFIS_E_FONTES),
    ]);
    return { contagens, porDia, topArtistas, topMusicas, perfis };
  }
}

@Module({ providers: [ReproducaoService], controllers: [ReproducaoController], exports: [ReproducaoService] })
export class ReproducaoModule {}
