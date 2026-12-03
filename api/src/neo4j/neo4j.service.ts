import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import neo4j, { Driver, ManagedTransaction, QueryResult, isInt, isDate, isDateTime, isLocalDateTime, isDuration, isTime } from 'neo4j-driver';
import { AsyncLocalStorage } from 'async_hooks';
import { config } from '../config';

export interface ContextoRequisicao { usuarioId?: string; }
export const contexto = new AsyncLocalStorage<ContextoRequisicao>();

export interface RegistroConsulta {
  seq: number;
  rotulo: string;
  cypher: string;
  parametros: Record<string, unknown>;
  ms: number;
  linhas: number;
  usuarioId?: string;
  em: string;
}

const CAMPOS_SENSIVEIS = ['senha', 'senhaHash', 'novaSenha', 'senhaAtual', 'usuarios', 'eventos'];

export function normalizar(valor: any): any {
  if (valor === null || valor === undefined) return valor;
  if (isInt(valor)) return valor.toNumber();
  if (isDate(valor) || isDateTime(valor) || isLocalDateTime(valor) || isTime(valor) || isDuration(valor)) return valor.toString();
  if (Array.isArray(valor)) return valor.map(normalizar);
  if (typeof valor === 'object') {
    if ('labels' in valor && 'properties' in valor) return normalizar(valor.properties);
    if ('type' in valor && 'properties' in valor && 'start' in valor) return normalizar(valor.properties);
    const saida: Record<string, any> = {};
    for (const [k, v] of Object.entries(valor)) saida[k] = normalizar(v);
    return saida;
  }
  return valor;
}

export function linhas(resultado: QueryResult): any[] {
  return resultado.records.map((r) => normalizar(r.toObject()));
}

export const int = (n: number) => neo4j.int(Math.trunc(n));

export class Tx {
  constructor(private readonly tx: ManagedTransaction, private readonly servico: Neo4jService) {}
  async run(rotulo: string, cypher: string, parametros: Record<string, unknown> = {}) {
    const inicio = Date.now();
    const r = await this.tx.run(cypher, parametros);
    this.servico.registrar(rotulo, cypher, parametros, Date.now() - inicio, r.records.length);
    return linhas(r);
  }
}

@Injectable()
export class Neo4jService implements OnModuleDestroy {
  private readonly log = new Logger('Neo4j');
  readonly driver: Driver;
  private historico: RegistroConsulta[] = [];
  private seq = 0;

  constructor() {
    this.driver = neo4j.driver(config.neo4j.uri, neo4j.auth.basic(config.neo4j.usuario, config.neo4j.senha), {
      maxConnectionPoolSize: 100,
      connectionAcquisitionTimeout: 20000,
      maxTransactionRetryTime: 15000,
    });
  }

  async aguardarConexao(tentativas = 90): Promise<void> {
    for (let i = 1; i <= tentativas; i++) {
      try {
        await this.driver.verifyConnectivity();
        this.log.log(`Conectado ao Neo4j em ${config.neo4j.uri}`);
        return;
      } catch (e: any) {
        if (i === 1 || i % 10 === 0) this.log.warn(`Aguardando o Neo4j (${i}/${tentativas})... ${e.code ?? e.message}`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    throw new Error('Não foi possível conectar ao Neo4j.');
  }

  registrar(rotulo: string, cypher: string, parametros: Record<string, unknown>, ms: number, nLinhas: number) {
    const seguros: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parametros)) {
      if (CAMPOS_SENSIVEIS.includes(k)) seguros[k] = Array.isArray(v) ? `[${v.length} itens]` : '***';
      else seguros[k] = normalizar(v);
    }
    this.historico.push({
      seq: ++this.seq, rotulo, cypher: cypher.trim(), parametros: seguros, ms, linhas: nLinhas,
      usuarioId: contexto.getStore()?.usuarioId, em: new Date().toISOString(),
    });
    if (this.historico.length > 400) this.historico.splice(0, this.historico.length - 400);
  }

  consultasRecentes(desde: number, usuarioId?: string) {
    return this.historico.filter((h) => h.seq > desde && (!usuarioId || h.usuarioId === usuarioId)).slice(-60);
  }

  async lerSemRegistro(cypher: string, parametros: Record<string, unknown> = {}) {
    const sessao = this.driver.session({ defaultAccessMode: neo4j.session.READ });
    try {
      return linhas(await sessao.executeRead((tx) => tx.run(cypher, parametros)));
    } catch (e) { throw this.traduzir(e); } finally { await sessao.close(); }
  }

  async ler(rotulo: string, cypher: string, parametros: Record<string, unknown> = {}) {
    const sessao = this.driver.session({ defaultAccessMode: neo4j.session.READ });
    try {
      return await sessao.executeRead((tx) => new Tx(tx, this).run(rotulo, cypher, parametros));
    } catch (e) { throw this.traduzir(e); } finally { await sessao.close(); }
  }

  async escrever(rotulo: string, cypher: string, parametros: Record<string, unknown> = {}) {
    return this.transacao((tx) => tx.run(rotulo, cypher, parametros));
  }

  async transacao<T>(trabalho: (tx: Tx) => Promise<T>): Promise<T> {
    const sessao = this.driver.session({ defaultAccessMode: neo4j.session.WRITE });
    try {
      return await sessao.executeWrite((tx) => trabalho(new Tx(tx, this)));
    } catch (e) { throw this.traduzir(e); } finally { await sessao.close(); }
  }

  async autoCommit(rotulo: string, cypher: string, parametros: Record<string, unknown> = {}) {
    const sessao = this.driver.session();
    try {
      const inicio = Date.now();
      const r = await sessao.run(cypher, parametros);
      this.registrar(rotulo, cypher, parametros, Date.now() - inicio, r.records.length);
      return linhas(r);
    } catch (e) { throw this.traduzir(e); } finally { await sessao.close(); }
  }

  private traduzir(e: any) {
    if (e?.code === 'ServiceUnavailable' || e?.code === 'SessionExpired') {
      return new ServiceUnavailableException('Banco de dados temporariamente indisponível. Tente novamente.');
    }
    return e;
  }

  async onModuleDestroy() { await this.driver.close(); }
}

export const MAIOR_DE_IDADE = `duration.between(u.dataNascimento, date({timezone: '${config.fuso}'})).years >= 18`;
export const visivel = (m = 'm', maior = 'maior') => `(${maior} OR coalesce(${m}.explicito, false) = false)`;
