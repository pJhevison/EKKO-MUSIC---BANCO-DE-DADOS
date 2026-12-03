import {
  BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable,
  Module, NotFoundException, Param, Post, Put,
} from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Neo4jService, Tx } from '../neo4j/neo4j.service';
import { UsuarioAtual, UsuarioToken } from '../comum/seguranca';
import { exigir, novoId } from '../comum/util';
import * as Q from './consultas';

class PlaylistDto {
  @IsString() @Length(1, 100, { message: 'O nome deve ter entre 1 e 100 caracteres.' }) nome: string;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
  @IsOptional() @IsBoolean() colaborativa?: boolean;
}
class FaixaDto { @IsString() musicaId: string; }
class OrdemDto { @IsArray() @ArrayMaxSize(2000) @IsString({ each: true }) musicaIds: string[]; }
class ConviteDto { @IsEmail({}, { message: 'Informe um e-mail válido.' }) email: string; }

@Injectable()
export class PlaylistsService {
  constructor(private readonly db: Neo4jService) {}

  async papel(tx: Tx | null, usuarioId: string, playlistId: string): Promise<'dono' | 'colaborador' | null> {
    const exec = tx ? tx.run.bind(tx) : this.db.ler.bind(this.db);
    const [r] = await exec('Papel na playlist', Q.PAPEL_NA_PLAYLIST, { usuarioId, playlistId });
    if (!r) throw new NotFoundException('Playlist não encontrada.');
    return r.papel ?? null;
  }

  async adicionarFaixa(usuarioId: string, playlistId: string, musicaId: string) {
    try {
      return await this.db.transacao(async (tx) => {
        const [r] = await tx.run('Q3 — Verificar permissão e adicionar sem repetir', Q.Q3_ADICIONAR_FAIXA, { usuarioId, playlistId, musicaId });
        if (r) return { posicao: r.posicao };
        const [d] = await tx.run('Q3 — Diagnóstico', Q.DIAGNOSTICO_Q3, { usuarioId, playlistId, musicaId });
        if (!d?.playlistExiste) throw new NotFoundException('Playlist não encontrada.');
        if (!d.musicaExiste) throw new NotFoundException('Música não encontrada.');
        if (!d.temPermissao) throw new ForbiddenException('Somente o dono e os colaboradores podem alterar esta playlist.');
        if (!d.visivel) throw new ForbiddenException('Conteúdo explícito indisponível para menores de 18 anos.');
        if (d.jaContem) throw new ConflictException('Esta música já está na playlist.');
        throw new ConflictException('Não foi possível adicionar a música.');
      });
    } catch (e: any) {
      if (e?.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') throw new ConflictException('Esta música já está na playlist (restrição contemfaixachave).');
      throw e;
    }
  }
}

@Controller('playlists')
export class PlaylistsController {
  constructor(private readonly db: Neo4jService, private readonly svc: PlaylistsService) {}

  @Get()
  minhas(@UsuarioAtual() u: UsuarioToken) { return this.db.ler('Minhas playlists', Q.MINHAS_PLAYLISTS, { usuarioId: u.sub }); }

  @Post()
  async criar(@UsuarioAtual() u: UsuarioToken, @Body() dto: PlaylistDto) {
    const [r] = await this.db.escrever('Criar playlist (CRIOU)', Q.CRIAR_PLAYLIST, {
      usuarioId: u.sub, id: novoId(), nome: dto.nome.trim(), descricao: dto.descricao?.trim() || null, colaborativa: !!dto.colaborativa,
    });
    return r;
  }

  @Get(':id')
  async detalhe(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    const [r] = await this.db.ler('Detalhe da playlist', Q.DETALHE_PLAYLIST, { usuarioId: u.sub, playlistId: id });
    if (!r) {
      await this.svc.papel(null, u.sub, id);
      throw new ForbiddenException('Esta playlist é privada. Peça ao dono para convidar você.');
    }
    return r;
  }

  @Put(':id')
  async editar(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Body() dto: PlaylistDto) {
    if ((await this.svc.papel(null, u.sub, id)) !== 'dono') throw new ForbiddenException('Somente o dono pode renomear a playlist.');
    await this.db.escrever('Editar playlist', Q.ATUALIZAR_PLAYLIST, {
      usuarioId: u.sub, playlistId: id, nome: dto.nome.trim(), descricao: dto.descricao?.trim() || null, colaborativa: !!dto.colaborativa,
    });
    return this.detalhe(u, id);
  }

  @Delete(':id') @HttpCode(204)
  async excluir(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    if ((await this.svc.papel(null, u.sub, id)) !== 'dono') throw new ForbiddenException('Somente o dono pode excluir a playlist.');
    await this.db.escrever('Excluir playlist', Q.EXCLUIR_PLAYLIST, { usuarioId: u.sub, playlistId: id });
  }

  @Post(':id/faixas') @HttpCode(201)
  adicionar(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Body() dto: FaixaDto) {
    return this.svc.adicionarFaixa(u.sub, id, dto.musicaId);
  }

  @Delete(':id/faixas/:musicaId') @HttpCode(204)
  async remover(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Param('musicaId') musicaId: string) {
    await this.db.transacao(async (tx) => {
      if (!(await this.svc.papel(tx, u.sub, id))) throw new ForbiddenException('Somente o dono e os colaboradores podem remover músicas.');
      const [r] = await tx.run('Remover faixa da playlist', Q.REMOVER_FAIXA, { playlistId: id, musicaId });
      if (!r?.removidas) throw new NotFoundException('A música não está nesta playlist.');
    });
  }

  @Put(':id/ordem') @HttpCode(204)
  async reordenar(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Body() dto: OrdemDto) {
    await this.db.transacao(async (tx) => {
      if (!(await this.svc.papel(tx, u.sub, id))) throw new ForbiddenException('Somente o dono e os colaboradores podem reorganizar a playlist.');
      await tx.run('Reordenar faixas', Q.REORDENAR_FAIXAS, { playlistId: id, musicaIds: dto.musicaIds });
    });
  }

  @Post(':id/colaboradores')
  async convidar(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Body() dto: ConviteDto) {
    if ((await this.svc.papel(null, u.sub, id)) !== 'dono') throw new ForbiddenException('Somente o dono pode convidar colaboradores.');
    const email = dto.email.trim().toLowerCase();
    const [alvo] = await this.db.ler('Localizar usuário pelo e-mail', Q.USUARIO_POR_EMAIL, { email });
    if (!alvo) throw new NotFoundException('Nenhum usuário com este e-mail. Peça para a pessoa se cadastrar primeiro.');
    if (alvo.id === u.sub) throw new BadRequestException('Você já é o dono desta playlist.');
    const [r] = await this.db.escrever('Convidar colaborador (COLABORA_EM)', Q.CONVIDAR_COLABORADOR, { usuarioId: u.sub, playlistId: id, email });
    return exigir(r).colaborador;
  }

  @Delete(':id/colaboradores/:colaboradorId') @HttpCode(204)
  async removerColaborador(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Param('colaboradorId') colaboradorId: string) {
    const papel = await this.svc.papel(null, u.sub, id);
    const saindo = colaboradorId === u.sub && papel === 'colaborador';
    if (papel !== 'dono' && !saindo) throw new ForbiddenException('Somente o dono pode remover colaboradores.');
    const [r] = await this.db.escrever(saindo ? 'Sair da playlist' : 'Remover colaborador', Q.REMOVER_COLABORADOR, { colaboradorId, playlistId: id });
    if (!r?.removidos) throw new NotFoundException('Colaborador não encontrado nesta playlist.');
  }
}

@Module({ providers: [PlaylistsService], controllers: [PlaylistsController], exports: [PlaylistsService] })
export class PlaylistsModule {}
