import {
  BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Module, NotFoundException, Param, Post, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import * as fs from 'fs';
import * as path from 'path';
import { diskStorage } from 'multer';
import { Neo4jService } from '../neo4j/neo4j.service';
import { Perfis, UsuarioAtual, UsuarioToken } from '../comum/seguranca';
import { novoId } from '../comum/util';
import { config } from '../config';
import { CatalogoModule } from '../catalogo/catalogo';
import { ImportacaoService, EXTENSOES_AUDIO } from './importacao.service';
import * as QC from '../catalogo/consultas';

class ImportarDto {
  @IsIn(['audius', 'deezer']) fonte: 'audius' | 'deezer';
  @IsString() @MaxLength(60) fonteId: string;
  @IsOptional() @IsString() @MaxLength(40) genero?: string;
}
class ImportarLoteDto {
  @IsArray() itens: ImportarDto[];
}

function assinaturaValida(arquivo: string, tipo: 'audio' | 'imagem') {
  const fd = fs.openSync(arquivo, 'r');
  const b = Buffer.alloc(12);
  fs.readSync(fd, b, 0, 12, 0);
  fs.closeSync(fd);
  if (tipo === 'imagem') {
    return (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
      || b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      || (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP');
  }
  const ascii = b.subarray(0, 4).toString('latin1');
  return ascii.startsWith('ID3')
    || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)
    || ascii === 'OggS' || ascii === 'fLaC' || ascii === 'RIFF'
    || b.subarray(4, 8).toString('latin1') === 'ftyp';
}

function videoValido(arquivo: string) {
  const fd = fs.openSync(arquivo, 'r');
  const b = Buffer.alloc(12);
  fs.readSync(fd, b, 0, 12, 0);
  fs.closeSync(fd);
  return b.subarray(4, 8).toString('latin1') === 'ftyp' || b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
}

const pastaCanvas = () => path.join(config.pastaMidia, 'canvas');
const apagarCanvas = (arquivo?: string | null) => {
  if (arquivo && /^[\w.-]+\.(mp4|webm)$/i.test(arquivo)) fs.rmSync(path.join(pastaCanvas(), arquivo), { force: true });
};

const armazenamento = (sub: string) => diskStorage({
  destination: (_req, _f, cb) => { const d = path.join(config.pastaMidia, sub); fs.mkdirSync(d, { recursive: true }); cb(null, d); },
  filename: (_req, f, cb) => cb(null, `${novoId()}${path.extname(f.originalname).toLowerCase()}`),
});

@Controller()
export class ImportacaoController {
  constructor(private readonly svc: ImportacaoService, private readonly db: Neo4jService) {}

  @Get('admin/importar/buscar') @Perfis('ADMIN')
  buscar(@Query('q') q = '', @Query('fonte') fonte: 'audius' | 'deezer' | 'todas' = 'todas') {
    if (!String(q).trim()) throw new BadRequestException('Digite um termo de busca.');
    return this.svc.buscarExterno(String(q).trim(), fonte);
  }

  @Post('admin/importar') @Perfis('ADMIN')
  importar(@Body() dto: ImportarDto, @UsuarioAtual() u: UsuarioToken) { return this.svc.importarExterna(dto.fonte, dto.fonteId, dto.genero, u.sub); }

  @Post('admin/importar/lote') @Perfis('ADMIN')
  async lote(@Body() dto: ImportarLoteDto, @UsuarioAtual() u: UsuarioToken) {
    const saida = { importadas: 0, existentes: 0, erros: [] as string[] };
    for (const item of dto.itens.slice(0, 50)) {
      try { const r = await this.svc.importarExterna(item.fonte, item.fonteId, item.genero, u.sub); r.nova ? saida.importadas++ : saida.existentes++; }
      catch (e: any) { saida.erros.push(`${item.fonte}:${item.fonteId} — ${e.message}`); }
    }
    return saida;
  }

  @Get('admin/importar/status') @Perfis('ADMIN')
  status() { return { ...this.svc.status, pastaLocal: config.pastaMusicasLocais }; }

  @Post('admin/importar/catalogo-inicial') @Perfis('ADMIN')
  catalogoInicial() {
    if (this.svc.status.executando) throw new BadRequestException('Uma importação já está em andamento.');
    this.svc.importarCatalogoInicial().catch(() => undefined);
    return { iniciado: true };
  }

  @Post('admin/importar/pasta') @Perfis('ADMIN')
  pasta() { return this.svc.importarPasta(); }

  @Post('admin/upload/musica') @Perfis('ADMIN')
  @UseInterceptors(FileInterceptor('arquivo', {
    storage: armazenamento('uploads'),
    limits: { fileSize: 60 * 1024 * 1024, files: 1 },
    fileFilter: (_req, f, cb) => cb(EXTENSOES_AUDIO.includes(path.extname(f.originalname).toLowerCase()) ? null : new BadRequestException('Envie um arquivo de áudio (MP3, M4A, OGG, WAV ou FLAC).'), true),
  }))
  async upload(@UploadedFile() arquivo: Express.Multer.File, @Body() corpo: Record<string, string>) {
    if (!arquivo) throw new BadRequestException('Selecione um arquivo de áudio.');
    if (!assinaturaValida(arquivo.path, 'audio')) { fs.unlinkSync(arquivo.path); throw new BadRequestException('O arquivo não parece ser um áudio válido.'); }
    try {
      return await this.svc.importarArquivo(arquivo.path, `local:midia/uploads/${arquivo.filename}`, {
        titulo: corpo.titulo?.trim() || undefined, artista: corpo.artista?.trim() || undefined, album: corpo.album?.trim() || undefined,
        genero: corpo.genero?.trim() || undefined, explicito: corpo.explicito === 'true',
      });
    } catch (e) { fs.rmSync(arquivo.path, { force: true }); throw e; }
  }

  @Post('admin/upload/capa') @Perfis('ADMIN')
  @UseInterceptors(FileInterceptor('arquivo', {
    storage: armazenamento('capas'),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, f, cb) => cb(/\.(jpe?g|png|webp)$/i.test(f.originalname) ? null : new BadRequestException('Envie uma imagem JPG, PNG ou WEBP.'), true),
  }))
  capa(@UploadedFile() arquivo: Express.Multer.File) {
    if (!arquivo) throw new BadRequestException('Selecione uma imagem.');
    if (!assinaturaValida(arquivo.path, 'imagem')) { fs.unlinkSync(arquivo.path); throw new BadRequestException('O arquivo não é uma imagem válida.'); }
    return { url: `/api/midia/capas/${arquivo.filename}` };
  }

  @Post('admin/musicas/:id/canvas') @Perfis('ADMIN')
  @UseInterceptors(FileInterceptor('arquivo', {
    storage: armazenamento('canvas'),
    limits: { fileSize: 20 * 1024 * 1024, files: 1 },
    fileFilter: (_req, f, cb) => cb(/\.(mp4|webm)$/i.test(f.originalname) ? null : new BadRequestException('Envie um vídeo MP4 ou WEBM.'), true),
  }))
  async enviarCanvas(@Param('id') id: string, @UploadedFile() arquivo: Express.Multer.File) {
    if (!arquivo) throw new BadRequestException('Selecione um vídeo.');
    if (!videoValido(arquivo.path)) { fs.rmSync(arquivo.path, { force: true }); throw new BadRequestException('O arquivo não parece ser um vídeo MP4 ou WEBM válido.'); }
    try {
      const [r] = await this.db.escrever('Definir mini-clipe da música', QC.DEFINIR_CANVAS, { musicaId: id, arquivo: arquivo.filename });
      if (!r) throw new NotFoundException('Música não encontrada.');
      if (r.anterior !== arquivo.filename) apagarCanvas(r.anterior);
      return { canvas: arquivo.filename };
    } catch (e) { fs.rmSync(arquivo.path, { force: true }); throw e; }
  }

  @Delete('admin/musicas/:id/canvas') @Perfis('ADMIN') @HttpCode(204)
  async removerCanvas(@Param('id') id: string) {
    const [r] = await this.db.escrever('Remover mini-clipe da música', QC.REMOVER_CANVAS, { musicaId: id });
    if (!r) throw new NotFoundException('Música não encontrada.');
    apagarCanvas(r.anterior);
  }

  private async exigirMaior(usuarioId: string) {
    const [r] = await this.db.ler('Verificar idade', "MATCH (u:Usuario {id: $id}) RETURN duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior", { id: usuarioId });
    if (!r?.maior) throw new ForbiddenException('A busca em fontes externas está disponível apenas para maiores de 18 anos.');
  }

  @Get('busca/externa')
  async buscaExterna(@UsuarioAtual() u: UsuarioToken, @Query('q') q = '') {
    await this.exigirMaior(u.sub);
    if (!String(q).trim()) return { faixas: [], erros: [] };
    return this.svc.buscarExterno(String(q).trim());
  }

  @Post('busca/externa/importar')
  async importarDaBusca(@UsuarioAtual() u: UsuarioToken, @Body() dto: ImportarDto) {
    await this.exigirMaior(u.sub);
    return this.svc.importarExterna(dto.fonte, dto.fonteId, undefined, u.sub);
  }
}

@Module({ imports: [CatalogoModule], providers: [ImportacaoService], controllers: [ImportacaoController], exports: [ImportacaoService] })
export class ImportacaoModule {}
