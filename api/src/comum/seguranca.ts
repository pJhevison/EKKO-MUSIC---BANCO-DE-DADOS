import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Neo4jService, contexto } from '../neo4j/neo4j.service';

export type Perfil = 'ADMIN' | 'USUARIO';
export interface UsuarioToken { sub: string; perfil: Perfil; nome: string; }

export const PUBLICO = 'rota_publica';
export const PERFIS = 'perfis_permitidos';
export const Publico = () => SetMetadata(PUBLICO, true);
export const Perfis = (...perfis: Perfil[]) => SetMetadata(PERFIS, perfis);

export const UsuarioAtual = createParamDecorator((_: unknown, ctx: ExecutionContext): UsuarioToken => {
  return ctx.switchToHttp().getRequest().usuario;
});

@Injectable()
export class GuardaAutenticacao implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector, private readonly db: Neo4jService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const alvo = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLICO, alvo)) return true;

    const req = ctx.switchToHttp().getRequest();
    const cabecalho: string | undefined = req.headers['authorization'];
    const token = cabecalho?.startsWith('Bearer ') ? cabecalho.slice(7) : (req.query?.t as string | undefined);
    if (!token) throw new UnauthorizedException('Faça login para continuar.');
    try {
      req.usuario = await this.jwt.verifyAsync<UsuarioToken>(token);
      const ctx = contexto.getStore();
      if (ctx) ctx.usuarioId = req.usuario.sub;
    } catch {
      throw new UnauthorizedException('Sua sessão expirou. Entre novamente.');
    }

    const perfis = this.reflector.getAllAndOverride<Perfil[]>(PERFIS, alvo);
    if (perfis?.length) {
      const r = await this.db.ler('Verificar perfil', 'MATCH (u:Usuario {id: $id}) RETURN u.perfil AS perfil', { id: req.usuario.sub });
      const perfil = r[0]?.perfil as Perfil | undefined;
      if (!perfil) throw new UnauthorizedException('Usuário não encontrado.');
      if (!perfis.includes(perfil)) throw new ForbiddenException('Você não tem permissão para acessar este recurso.');
    }
    return true;
  }
}
