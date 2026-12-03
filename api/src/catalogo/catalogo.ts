import {
  BadGatewayException, BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Module,
  NotFoundException, Param, Post, Put, Query, Req, Res,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Length, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import type { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';
import { Neo4jService, int } from '../neo4j/neo4j.service';
import { Perfis, Publico, UsuarioAtual, UsuarioToken } from '../comum/seguranca';
import { exigir, limite, normalizarTexto, novoId } from '../comum/util';
import { config } from '../config';
import { Audius, Deezer } from '../importacao/fontes';
import { CatalogoService, consultaLucene } from './catalogo.service';
import * as Q from './consultas';

class ArtistaRefDto {
  @IsString() id: string;
  @IsOptional() @IsIn(['principal', 'participacao']) papel?: 'principal' | 'participacao';
  @IsOptional() @IsInt() @Min(1) ordem?: number;
}
export class MusicaDto {
  @IsString() @Length(1, 200, { message: 'Informe o título (até 200 caracteres).' }) titulo: string;
  @IsInt({ message: 'A duração deve ser um número inteiro de segundos.' }) @Min(1, { message: 'A duração deve ser maior que zero.' }) @Max(36000) duracaoSeg: number;
  @IsArray() @ArrayMinSize(1, { message: 'Selecione pelo menos um artista.' }) @ValidateNested({ each: true }) @Type(() => ArtistaRefDto) artistas: ArtistaRefDto[];
  @IsOptional() @IsBoolean() explicito?: boolean;
  @IsOptional() @IsString() @MaxLength(20) idioma?: string;
  @IsOptional() @IsString() @MaxLength(1000) audioUrl?: string;
  @IsOptional() @IsString() @MaxLength(20000) letra?: string;
  @IsOptional() @IsString() @MaxLength(1000) capaUrl?: string;
  @IsOptional() @IsString() albumId?: string;
  @IsOptional() @IsInt() @Min(1) faixa?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) produtores?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) @MaxLength(40, { each: true }) tags?: string[];
}
class MetadadosDto { @IsObject() metadados: Record<string, unknown>; }
class ArtistaDto {
  @IsString() @Length(1, 120) nome: string;
  @IsOptional() @IsString() @MaxLength(60) pais?: string;
  @IsOptional() @IsString() @MaxLength(1000) imagemUrl?: string;
  @IsOptional() @IsString() @MaxLength(3000) bio?: string;
}
class AlbumDto {
  @IsString() @Length(1, 200) titulo: string;
  @IsOptional() @IsInt() @Min(1900) @Max(2100) ano?: number;
  @IsOptional() @IsString() @MaxLength(1000) capaUrl?: string;
  @IsArray() @ArrayMinSize(1, { message: 'O álbum precisa de pelo menos um artista (LANCADO_POR 1..N).' }) @IsString({ each: true }) artistas: string[];
}
class NomeDto { @IsString() @Length(1, 80) nome: string; }
class RenomearTagDto { @IsString() @Length(1, 40) novoNome: string; }

@Controller()
export class CatalogoController {
  constructor(private readonly db: Neo4jService) {}

  @Get('busca')
  async buscar(@UsuarioAtual() u: UsuarioToken, @Query('q') q = '') {
    const termo = consultaLucene(String(q));
    if (!termo) return { musicas: [], artistas: [], albuns: [] };
    const [r] = await this.db.ler('Busca textual (índice catalogo_busca)', Q.BUSCA_TEXTUAL, { usuarioId: u.sub, termo, limite: int(30) });
    return r ?? { musicas: [], artistas: [], albuns: [] };
  }

  @Get('musicas/novidades')
  async novidades(@UsuarioAtual() u: UsuarioToken, @Query('limite') l?: string) {
    return (await this.db.ler('Novidades', Q.NOVIDADES, { usuarioId: u.sub, limite: int(limite(l, 20, 100)) })).map((x) => x.musica);
  }

  @Get('musicas/em-alta')
  async emAlta(@UsuarioAtual() u: UsuarioToken, @Query('limite') l?: string) {
    return this.db.ler('Em alta (índice ouviu_em)', Q.EM_ALTA, { usuarioId: u.sub, limite: int(limite(l, 20, 100)) });
  }

  @Get('musicas/:id')
  async musica(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    const [r] = await this.db.ler('Q5 — Detalhes da música', Q.Q5_DETALHE_MUSICA, { usuarioId: u.sub, musicaId: id });
    return exigir(r, 'Música não encontrada ou indisponível para o seu perfil.');
  }

  @Get('generos')
  async generos(@Query('todas') todas?: string) {
    return this.db.ler('Gêneros (nós Tag)', Q.GENEROS, { todas: todas === 'true' });
  }

  @Get('generos/:nome')
  async genero(@UsuarioAtual() u: UsuarioToken, @Param('nome') nome: string) {
    return this.db.ler('Músicas da tag', Q.MUSICAS_DA_TAG, { usuarioId: u.sub, tag: nome, limite: int(200) });
  }

  @Get('artistas')
  async artistas(@Query('limite') l?: string) {
    return this.db.ler('Artistas populares', Q.ARTISTAS_POPULARES, { limite: int(limite(l, 20, 200)) });
  }

  @Get('artistas/:id')
  async artista(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    const [[r], relacionados] = await Promise.all([
      this.db.ler('Página do artista', Q.ARTISTA, { usuarioId: u.sub, artistaId: id }),
      this.db.ler('Artistas relacionados (3 saltos)', Q.ARTISTAS_RELACIONADOS, { artistaId: id }),
    ]);
    const a = exigir(r, 'Artista não encontrado.');
    return { ...a, reproducoes30dias: (a.ultimos30 ?? []).reduce((s: number, n: number) => s + n, 0), relacionados };
  }

  @Get('albuns/:id')
  async album(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    const [r] = await this.db.ler('Página do álbum', Q.ALBUM, { usuarioId: u.sub, albumId: id });
    return exigir(r, 'Álbum não encontrado.');
  }

  @Post('musicas/:id/curtir') @HttpCode(204)
  async curtir(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    const [r] = await this.db.escrever('Curtir música (CURTIU)', Q.CURTIR, { usuarioId: u.sub, musicaId: id });
    exigir(r, 'Música não encontrada.');
  }
  @Delete('musicas/:id/curtir') @HttpCode(204)
  async descurtir(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    await this.db.escrever('Remover curtida', Q.DESCURTIR, { usuarioId: u.sub, musicaId: id });
  }
  @Get('eu/curtidas')
  curtidas(@UsuarioAtual() u: UsuarioToken) { return this.db.ler('Músicas curtidas', Q.CURTIDAS, { usuarioId: u.sub }); }
  @Get('eu/curtidas/ids')
  async idsCurtidos(@UsuarioAtual() u: UsuarioToken) { return (await this.db.ler('IDs curtidos', Q.IDS_CURTIDOS, { usuarioId: u.sub }))[0]?.ids ?? []; }

  @Post('artistas/:id/seguir') @HttpCode(204)
  async seguir(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    const [r] = await this.db.escrever('Seguir artista (SEGUE)', Q.SEGUIR, { usuarioId: u.sub, artistaId: id });
    exigir(r, 'Artista não encontrado.');
  }
  @Delete('artistas/:id/seguir') @HttpCode(204)
  async deixar(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string) {
    await this.db.escrever('Deixar de seguir', Q.DEIXAR_DE_SEGUIR, { usuarioId: u.sub, artistaId: id });
  }
  @Get('eu/artistas')
  async seguindo(@UsuarioAtual() u: UsuarioToken) { return (await this.db.ler('Artistas seguidos', Q.SEGUINDO, { usuarioId: u.sub })).map((x) => x.artista); }
}

function caminhoSeguro(base: string, relativo: string) {
  const abs = path.resolve(base, relativo);
  if (!abs.startsWith(path.resolve(base) + path.sep)) throw new ForbiddenException('Caminho de arquivo inválido.');
  return abs;
}

async function repassarAudio(url: string, req: Request, res: Response) {
  const controle = new AbortController();
  req.on('close', () => controle.abort());
  const cabecalhos: Record<string, string> = { 'User-Agent': 'EKKO-Music/1.0' };
  if (req.headers.range) cabecalhos.Range = String(req.headers.range);
  let r: globalThis.Response;
  try {
    r = await fetch(url, { headers: cabecalhos, signal: controle.signal, redirect: 'follow' });
  } catch {
    throw new BadGatewayException('Não foi possível obter o áudio da fonte externa.');
  }
  if (!r.ok || !r.body) throw new BadGatewayException(`A fonte externa respondeu ${r.status}.`);
  res.status(r.status);
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const v = r.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  res.setHeader('Cache-Control', 'private, max-age=600');
  Readable.fromWeb(r.body as any).on('error', () => res.destroy()).pipe(res);
}

@Controller()
export class AudioController {
  constructor(private readonly db: Neo4jService) {}

  @Get('musicas/:id/audio')
  async audio(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const [m] = await this.db.ler('Obter referência do áudio', Q.AUDIO_DA_MUSICA, { usuarioId: u.sub, musicaId: id });
    if (!m) throw new NotFoundException('Música não encontrada.');
    if (m.explicito && !m.maior) throw new ForbiddenException('Conteúdo explícito indisponível para menores de 18 anos.');
    const ref: string = m.audioUrl ?? '';

    if (ref.startsWith('local:midia/') || ref.startsWith('local:pasta/')) {
      const base = ref.startsWith('local:midia/') ? config.pastaMidia : config.pastaMusicasLocais;
      const arquivo = caminhoSeguro(base, ref.replace(/^local:(midia|pasta)\//, ''));
      if (!fs.existsSync(arquivo)) throw new NotFoundException('Arquivo de áudio não encontrado no armazenamento.');
      const tipos: Record<string, string> = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
      return res.sendFile(arquivo, { acceptRanges: true, headers: { 'Content-Type': tipos[path.extname(arquivo).toLowerCase()] ?? 'audio/mpeg', 'Cache-Control': 'private, max-age=600' } });
    }
    if (m.fonte === 'deezer' && m.fonteId) return repassarAudio(await Deezer.urlPrevia(m.fonteId), req, res);
    if (m.fonte === 'audius' && m.fonteId) return repassarAudio(await Audius.urlStream(m.fonteId), req, res);
    if (/^https?:\/\//.test(ref)) return repassarAudio(ref, req, res);
    throw new NotFoundException('Esta música não possui arquivo de áudio cadastrado.');
  }

  @Get('musicas/:id/canvas')
  async canvas(@UsuarioAtual() u: UsuarioToken, @Param('id') id: string, @Res() res: Response) {
    const [m] = await this.db.ler('Obter mini-clipe da música', Q.CANVAS_DA_MUSICA, { usuarioId: u.sub, musicaId: id });
    if (!m) throw new NotFoundException('Música não encontrada.');
    if (m.explicito && !m.maior) throw new ForbiddenException('Conteúdo explícito indisponível para menores de 18 anos.');
    const arquivo: string = m.canvas ?? '';
    if (!/^[\w.-]+\.(mp4|webm)$/i.test(arquivo)) throw new NotFoundException('Esta música não tem mini-clipe.');
    const abs = caminhoSeguro(path.join(config.pastaMidia, 'canvas'), arquivo);
    if (!fs.existsSync(abs)) throw new NotFoundException('Arquivo do mini-clipe não encontrado no armazenamento.');
    const tipo = arquivo.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4';
    return res.sendFile(abs, { acceptRanges: true, headers: { 'Content-Type': tipo, 'Cache-Control': 'private, max-age=3600' } });
  }

  @Publico()
  @Get('midia/capas/:arquivo')
  capa(@Param('arquivo') arquivo: string, @Res() res: Response) {
    if (!/^[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(arquivo)) throw new NotFoundException();
    const abs = caminhoSeguro(path.join(config.pastaMidia, 'capas'), arquivo);
    if (!fs.existsSync(abs)) throw new NotFoundException();
    return res.sendFile(abs, { headers: { 'Cache-Control': 'public, max-age=86400' } });
  }
}

@Controller('admin') @Perfis('ADMIN')
export class CatalogoAdminController {
  constructor(private readonly db: Neo4jService, private readonly svc: CatalogoService) {}

  @Get('musicas')
  async listarMusicas(@Query('busca') busca = '', @Query('pagina') pagina = '1') {
    const tam = 20; const p = limite(pagina, 1, 100000); const b = String(busca).trim();
    const [itens, [t]] = await Promise.all([
      this.db.ler('Listar músicas', Q.LISTAR_MUSICAS_ADMIN, { busca: b, pular: int((p - 1) * tam), limite: int(tam) }),
      this.db.ler('Contar músicas', Q.CONTAR_MUSICAS_ADMIN, { busca: b }),
    ]);
    return { itens: itens.map((x) => x.musica), total: t.total, pagina: p, tamanho: tam };
  }
  @Get('musicas/:id')
  async obterMusica(@Param('id') id: string) {
    const [r] = await this.db.ler('Música para edição', Q.MUSICA_ADMIN, { musicaId: id });
    return exigir(r, 'Música não encontrada.');
  }
  @Post('musicas')
  async criarMusica(@Body() dto: MusicaDto) { return { id: await this.svc.salvarMusica({ ...dto, extras: { fonte: dto.audioUrl?.startsWith('local:') ? 'local' : dto.audioUrl ? 'url' : null } }) }; }
  @Put('musicas/:id')
  async editarMusica(@Param('id') id: string, @Body() dto: MusicaDto) {
    await this.obterMusica(id);
    const extras: Record<string, any> = {};
    if (dto.audioUrl !== undefined && dto.audioUrl && !dto.audioUrl.startsWith('local:') && !dto.audioUrl.startsWith('deezer:') && !dto.audioUrl.startsWith('audius:')) {
      extras.fonte = 'url'; extras.previa = false;
    }
    return { id: await this.svc.salvarMusica({ ...dto, id, extras }) };
  }
  @Put('musicas/:id/metadados')
  metadados(@Param('id') id: string, @Body() dto: MetadadosDto) { return this.svc.definirMetadados(id, dto.metadados); }
  @Delete('musicas/:id') @HttpCode(204)
  async excluirMusica(@Param('id') id: string) {
    const [r] = await this.db.escrever('Excluir música', Q.EXCLUIR_MUSICA, { musicaId: id });
    if (!r?.removidas) throw new NotFoundException('Música não encontrada.');
    if (typeof r.canvas === 'string' && /^[\w.-]+\.(mp4|webm)$/i.test(r.canvas)) fs.rmSync(path.join(config.pastaMidia, 'canvas', r.canvas), { force: true });
  }

  @Get('artistas')
  async listarArtistas(@Query('busca') busca = '', @Query('pagina') pagina = '1', @Query('tamanho') tamanho = '25') {
    const tam = limite(tamanho, 25, 1000); const p = limite(pagina, 1, 100000); const b = String(busca).trim();
    const [itens, [t]] = await Promise.all([
      this.db.ler('Listar artistas', Q.LISTAR_ARTISTAS_ADMIN, { busca: b, pular: int((p - 1) * tam), limite: int(tam) }),
      this.db.ler('Contar artistas', Q.CONTAR_ARTISTAS, { busca: b }),
    ]);
    return { itens: itens.map((x) => x.artista), total: t.total, pagina: p, tamanho: tam };
  }
  @Post('artistas')
  async criarArtista(@Body() dto: ArtistaDto) {
    const [r] = await this.db.escrever('Criar artista', Q.CRIAR_ARTISTA, {
      id: novoId(), nome: dto.nome.trim(), pais: dto.pais || null, chaveNome: normalizarTexto(dto.nome),
      extras: { imagemUrl: dto.imagemUrl || null, bio: dto.bio || null },
    });
    return r.artista;
  }
  @Put('artistas/:id')
  async editarArtista(@Param('id') id: string, @Body() dto: ArtistaDto) {
    const [r] = await this.db.escrever('Editar artista', Q.ATUALIZAR_ARTISTA, {
      id, nome: dto.nome.trim(), pais: dto.pais || null, chaveNome: normalizarTexto(dto.nome),
      extras: { imagemUrl: dto.imagemUrl || null, bio: dto.bio || null },
    });
    return exigir(r, 'Artista não encontrado.').artista;
  }
  @Delete('artistas/:id') @HttpCode(204)
  excluirArtista(@Param('id') id: string) { return this.svc.excluirArtista(id); }

  @Get('albuns')
  async listarAlbuns(@Query('busca') busca = '', @Query('pagina') pagina = '1', @Query('tamanho') tamanho = '25') {
    const tam = limite(tamanho, 25, 1000); const p = limite(pagina, 1, 100000); const b = String(busca).trim();
    const [itens, [t]] = await Promise.all([
      this.db.ler('Listar álbuns', Q.LISTAR_ALBUNS_ADMIN, { busca: b, pular: int((p - 1) * tam), limite: int(tam) }),
      this.db.ler('Contar álbuns', Q.CONTAR_ALBUNS, { busca: b }),
    ]);
    return { itens: itens.map((x) => x.album), total: t.total, pagina: p, tamanho: tam };
  }
  @Post('albuns')
  async criarAlbum(@Body() dto: AlbumDto) { return this.gravarAlbum(novoId(), dto); }
  @Put('albuns/:id')
  async editarAlbum(@Param('id') id: string, @Body() dto: AlbumDto) { return this.gravarAlbum(id, dto); }
  private async gravarAlbum(id: string, dto: AlbumDto) {
    return this.db.transacao((tx) => this.svc.gravarAlbum(tx, id, dto.titulo.trim(), dto.ano ?? null, dto.capaUrl || null, dto.artistas));
  }
  @Delete('albuns/:id') @HttpCode(204)
  async excluirAlbum(@Param('id') id: string) { await this.db.escrever('Excluir álbum', Q.EXCLUIR_ALBUM, { id }); }

  @Get('produtores')
  async produtores() { return (await this.db.ler('Listar produtores', Q.LISTAR_PRODUTORES)).map((x) => x.produtor); }
  @Post('produtores')
  async criarProdutor(@Body() dto: NomeDto) { return (await this.db.escrever('Criar produtor', Q.CRIAR_PRODUTOR, { id: novoId(), nome: dto.nome.trim() }))[0].produtor; }
  @Put('produtores/:id')
  async editarProdutor(@Param('id') id: string, @Body() dto: NomeDto) {
    return exigir((await this.db.escrever('Editar produtor', Q.ATUALIZAR_PRODUTOR, { id, nome: dto.nome.trim() }))[0]).produtor;
  }
  @Delete('produtores/:id') @HttpCode(204)
  async excluirProdutor(@Param('id') id: string) { await this.db.escrever('Excluir produtor', Q.EXCLUIR_PRODUTOR, { id }); }

  @Post('tags')
  async criarTag(@Body() dto: NomeDto) { return (await this.db.escrever('Criar tag (MERGE)', Q.CRIAR_TAG, { nome: dto.nome.trim() }))[0]; }
  @Put('tags/:nome')
  async renomearTag(@Param('nome') nome: string, @Body() dto: RenomearTagDto) {
    return exigir((await this.db.escrever('Renomear tag', Q.RENOMEAR_TAG, { nome, novoNome: dto.novoNome.trim() }))[0], 'Tag não encontrada.');
  }
  @Delete('tags/:nome') @HttpCode(204)
  async excluirTag(@Param('nome') nome: string) { await this.db.escrever('Excluir tag', Q.EXCLUIR_TAG, { nome }); }
}

@Module({
  providers: [CatalogoService],
  controllers: [CatalogoController, AudioController, CatalogoAdminController],
  exports: [CatalogoService],
})
export class CatalogoModule {}
