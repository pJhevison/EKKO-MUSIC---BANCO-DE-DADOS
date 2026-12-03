import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { config } from './config';
import { contexto } from './neo4j/neo4j.service';

async function iniciar() {
  for (const d of ['uploads', 'capas', 'canvas']) fs.mkdirSync(path.join(config.pastaMidia, d), { recursive: true });
  const app = await NestFactory.create(AppModule, { logger: ['log', 'warn', 'error'] });
  app.setGlobalPrefix('api');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, contentSecurityPolicy: false }));
  app.use((req: any, _res: any, next: () => void) => contexto.run({}, next));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true }));
  app.enableShutdownHooks();
  await app.listen(config.porta, '0.0.0.0');
  Logger.log(`API do EKKO Music ouvindo na porta ${config.porta}`, 'EKKO');
}
iniciar();
