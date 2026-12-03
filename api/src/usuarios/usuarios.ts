import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, Module,
  Param, Post, Put, Query, UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { IsDateString, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Neo4jService, int } from '../neo4j/neo4j.service';
import { Perfis, Publico, UsuarioAtual, UsuarioToken, Perfil } from '../comum/seguranca';
import { exigir, limite, novoId, validarData } from '../comum/util';
import { config } from '../config';
import * as Q from './consultas';

export class CadastroDto {
  @IsString() @Length(2, 80, { message: 'O nome deve ter entre 2 e 80 caracteres.' }) nome: string;
  @IsEmail({}, { message: 'Informe um e-mail válido.' }) @MaxLength(120) email: string;
  @IsString() @Length(6, 72, { message: 'A senha deve ter pelo menos 6 caracteres.' }) senha: string;
  @IsDateString({}, { message: 'Informe a data de nascimento.' }) dataNascimento: string;
}
export class LoginDto {
  @IsEmail({}, { message: 'Informe um e-mail válido.' }) email: string;
  @IsString() @Length(1, 72) senha: string;
}
export class PerfilDto {
  @IsString() @Length(2, 80) nome: string;
  @IsEmail({}, { message: 'Informe um e-mail válido.' }) @MaxLength(120) email: string;
}
export class SenhaDto {
  @IsString() senhaAtual: string;
  @IsString() @Length(6, 72, { message: 'A nova senha deve ter pelo menos 6 caracteres.' }) novaSenha: string;
}
export class UsuarioAdminDto {
  @IsString() @Length(2, 80) nome: string;
  @IsEmail({}, { message: 'Informe um e-mail válido.' }) @MaxLength(120) email: string;
  @IsDateString({}, { message: 'Informe a data de nascimento.' }) dataNascimento: string;
  @IsIn(['ADMIN', 'USUARIO']) perfil: Perfil;
  @IsOptional() @IsString() @Length(6, 72, { message: 'A senha deve ter pelo menos 6 caracteres.' }) senha?: string;
}

@Injectable()
export class UsuariosService {
  constructor(private readonly db: Neo4jService, private readonly jwt: JwtService) {}

  hash(senha: string) { return bcrypt.hash(senha, config.bcryptCusto); }

  async cadastrar(dto: { nome: string; email: string; senha: string; dataNascimento: string; perfil?: Perfil }, extra: Record<string, unknown> = {}) {
    validarData(dto.dataNascimento);
    const email = dto.email.trim().toLowerCase();
    try {
      const [r] = await this.db.escrever('Cadastrar usuário', Q.CADASTRAR_USUARIO, {
        id: novoId(), nome: dto.nome.trim(), email, senhaHash: await this.hash(dto.senha),
        dataNascimento: dto.dataNascimento.slice(0, 10), perfil: dto.perfil ?? 'USUARIO',
      });
      if (Object.keys(extra).length) {
        await this.db.escrever('Marcar usuário', 'MATCH (u:Usuario {id: $id}) SET u += $extra', { id: r.usuario.id, extra });
      }
      return r.usuario;
    } catch (e: any) {
      if (e?.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') throw new ConflictException('Este e-mail já está cadastrado.');
      throw e;
    }
  }

  emitirToken(u: { id: string; perfil: Perfil; nome: string }) {
    return this.jwt.sign({ sub: u.id, perfil: u.perfil, nome: u.nome });
  }

  async login(dto: LoginDto) {
    const [u] = await this.db.escrever('Login', Q.BUSCAR_PARA_LOGIN, { email: dto.email.trim().toLowerCase() });
    if (!u || !(await bcrypt.compare(dto.senha, u.senhaHash))) throw new UnauthorizedException('E-mail ou senha incorretos.');
    return { token: this.emitirToken(u), usuario: await this.obter(u.id) };
  }

  async obter(id: string) {
    const [r] = await this.db.ler('Perfil do usuário', Q.OBTER_USUARIO, { id });
    const x = exigir(r, 'Usuário não encontrado.');
    return { ...x.usuario, estatisticas: { reproducoes: x.reproducoes, minutos: Math.round(x.segundos / 60), playlists: x.playlists, curtidas: x.curtidas, seguindo: x.seguindo } };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly svc: UsuariosService) {}

  @Publico() @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('cadastro')
  async cadastro(@Body() dto: CadastroDto) {
    const usuario = await this.svc.cadastrar(dto);
    return { token: this.svc.emitirToken(usuario), usuario: await this.svc.obter(usuario.id) };
  }

  @Publico() @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login') @HttpCode(200)
  login(@Body() dto: LoginDto) { return this.svc.login(dto); }
}

@Controller('eu')
export class PerfilController {
  constructor(private readonly svc: UsuariosService, private readonly db: Neo4jService) {}

  @Get()
  eu(@UsuarioAtual() u: UsuarioToken) { return this.svc.obter(u.sub); }

  @Post('renovar')
  async renovar(@UsuarioAtual() u: UsuarioToken) {
    const usuario = await this.svc.obter(u.sub);
    return { token: this.svc.emitirToken(usuario), usuario };
  }

  @Put()
  async atualizar(@UsuarioAtual() u: UsuarioToken, @Body() dto: PerfilDto) {
    try {
      await this.db.escrever('Atualizar perfil', Q.ATUALIZAR_PERFIL_PROPRIO, { id: u.sub, nome: dto.nome.trim(), email: dto.email.trim().toLowerCase() });
    } catch (e: any) {
      if (e?.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') throw new ConflictException('Este e-mail já está em uso.');
      throw e;
    }
    return this.svc.obter(u.sub);
  }

  @Put('senha') @HttpCode(204)
  async senha(@UsuarioAtual() u: UsuarioToken, @Body() dto: SenhaDto) {
    const [r] = await this.db.ler('Conferir senha', Q.OBTER_SENHA, { id: u.sub });
    if (!r || !(await bcrypt.compare(dto.senhaAtual, r.senhaHash))) throw new BadRequestException('A senha atual está incorreta.');
    await this.db.escrever('Alterar senha', Q.ALTERAR_SENHA, { id: u.sub, senhaHash: await this.svc.hash(dto.novaSenha) });
  }
}

@Controller('admin/usuarios') @Perfis('ADMIN')
export class UsuariosAdminController {
  constructor(private readonly svc: UsuariosService, private readonly db: Neo4jService) {}

  @Get()
  async listar(@Query('busca') busca = '', @Query('pagina') pagina = '1', @Query('carga') carga = 'false') {
    const tam = 25;
    const p = limite(pagina, 1, 100000);
    const params = { busca: String(busca).trim(), incluirCarga: carga === 'true' };
    const [itens, [t]] = await Promise.all([
      this.db.ler('Listar usuários', Q.LISTAR_USUARIOS, { ...params, pular: int((p - 1) * tam), limite: int(tam) }),
      this.db.ler('Contar usuários', Q.CONTAR_USUARIOS, params),
    ]);
    return { itens: itens.map((i) => ({ ...i.usuario, reproducoes: i.reproducoes, playlists: i.playlists })), total: t.total, pagina: p, tamanho: tam };
  }

  @Post()
  criar(@Body() dto: UsuarioAdminDto) {
    if (!dto.senha) throw new BadRequestException('Informe uma senha inicial.');
    return this.svc.cadastrar({ ...dto, senha: dto.senha });
  }

  @Put(':id')
  async atualizar(@Param('id') id: string, @Body() dto: UsuarioAdminDto, @UsuarioAtual() eu: UsuarioToken) {
    validarData(dto.dataNascimento);
    if (id === eu.sub && dto.perfil !== 'ADMIN') throw new BadRequestException('Você não pode remover o seu próprio acesso de administrador.');
    try {
      const [r] = await this.db.escrever('Atualizar usuário', Q.ATUALIZAR_USUARIO_ADMIN, {
        id, nome: dto.nome.trim(), email: dto.email.trim().toLowerCase(), dataNascimento: dto.dataNascimento.slice(0, 10), perfil: dto.perfil,
      });
      exigir(r, 'Usuário não encontrado.');
      if (dto.senha) await this.db.escrever('Redefinir senha', Q.ALTERAR_SENHA, { id, senhaHash: await this.svc.hash(dto.senha) });
      return r.usuario;
    } catch (e: any) {
      if (e?.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') throw new ConflictException('Este e-mail já está em uso.');
      throw e;
    }
  }

  @Delete(':id') @HttpCode(204)
  async excluir(@Param('id') id: string, @UsuarioAtual() eu: UsuarioToken) {
    if (id === eu.sub) throw new BadRequestException('Você não pode excluir a sua própria conta de administrador.');
    const [r] = await this.db.escrever('Excluir usuário', Q.EXCLUIR_USUARIO, { id });
    if (!r) throw new BadRequestException('Usuário não encontrado.');
  }
}

@Module({
  providers: [UsuariosService],
  controllers: [AuthController, PerfilController, UsuariosAdminController],
  exports: [UsuariosService],
})
export class UsuariosModule {}
