import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { config } from './config';
import { Neo4jModule } from './neo4j/neo4j.module';
import { GuardaAutenticacao } from './comum/seguranca';
import { FiltroErros } from './comum/filtro-erros';
import { UsuariosModule } from './usuarios/usuarios';
import { CatalogoModule } from './catalogo/catalogo';
import { ReproducaoModule } from './reproducao/reproducao';
import { PlaylistsModule } from './playlists/playlists';
import { RecomendacaoModule } from './recomendacao/recomendacao';
import { ImportacaoModule } from './importacao/importacao';
import { AdminModule } from './admin/admin';
import { SeedModule } from './banco/seed';

@Module({
  imports: [
    Neo4jModule,
    JwtModule.register({ global: true, secret: config.jwt.segredo, signOptions: { expiresIn: config.jwt.expiracao as any } }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100000 }]),
    UsuariosModule, CatalogoModule, ReproducaoModule, PlaylistsModule, RecomendacaoModule, ImportacaoModule, AdminModule, SeedModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: GuardaAutenticacao },
    { provide: APP_FILTER, useClass: FiltroErros },
  ],
})
export class AppModule {}
