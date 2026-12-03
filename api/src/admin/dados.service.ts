import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { Neo4jService, int } from '../neo4j/neo4j.service';
import { config } from '../config';
import * as Q from './consultas';

const log = new Logger('Dados');

export interface Tarefa { nome: string; executando: boolean; progresso: string; inicio?: string; fim?: string; erro?: string; resultado?: any; }

interface MusicaBase { id: string; duracao: number; explicito: boolean; tags: string[]; }

function emRecente(dias = 30) {
  const agora = Date.now();
  const t = new Date(agora - Math.random() * dias * 24 * 3600 * 1000);
  const local = new Date(t.getTime() - 4 * 3600 * 1000);
  return local.toISOString().replace('Z', '-04:00');
}
const sortear = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

@Injectable()
export class DadosService {
  tarefa: Tarefa = { nome: 'nenhuma', executando: false, progresso: '' };

  constructor(private readonly db: Neo4jService) {}

  private async executar(nome: string, fn: (p: (s: string) => void) => Promise<any>) {
    if (this.tarefa.executando) throw new BadRequestException(`Aguarde: "${this.tarefa.nome}" ainda está em execução.`);
    this.tarefa = { nome, executando: true, progresso: 'Iniciando...', inicio: new Date().toISOString() };
    const progresso = (s: string) => { this.tarefa.progresso = s; };
    try {
      this.tarefa.resultado = await fn(progresso);
      this.tarefa.progresso = this.tarefa.resultado?.resumo ?? 'Concluído';
    } catch (e: any) {
      this.tarefa.erro = e.message; this.tarefa.progresso = 'Falhou';
      log.error(`${nome}: ${e.message}`);
    } finally {
      this.tarefa.executando = false; this.tarefa.fim = new Date().toISOString();
    }
  }

  iniciar(nome: string, fn: (p: (s: string) => void) => Promise<any>) {
    if (this.tarefa.executando) throw new BadRequestException(`Aguarde: "${this.tarefa.nome}" ainda está em execução.`);
    this.executar(nome, fn).catch(() => undefined);
    return { iniciado: true, tarefa: nome };
  }

  contagens() { return this.db.ler('Contar dados marcados', Q.CONTAR_MARCADOS).then((r) => r[0]); }

  async recalcular(p: (s: string) => void = () => undefined) {
    p('Recalculando ESCUTA (usuário por usuário, com bloqueio)...');
    await this.db.autoCommit('Recalcular — ESCUTA a partir de OUVIU', Q.RECALCULO.escuta);
    p('Recalculando EstatisticaDiaria (artista por artista, com bloqueio)...');
    await this.db.autoCommit('Recalcular — estatísticas a partir de OUVIU', Q.RECALCULO.estatisticas);
    await this.db.autoCommit('Recalcular — estatísticas sem artista', Q.RECALCULO.estatisticasOrfas);
  }

  async musicasCompletas(): Promise<MusicaBase[]> {
    return this.db.ler('Músicas completas', Q.MUSICAS_COMPLETAS);
  }

  private gerarEventos(usuarios: { id: string; maior: boolean }[], musicas: MusicaBase[], porUsuario: [number, number], origem: string, total?: number) {
    const porTag = new Map<string, MusicaBase[]>();
    for (const m of musicas) for (const t of m.tags) { if (!porTag.has(t)) porTag.set(t, []); porTag.get(t)!.push(m); }
    const tagsBoas = [...porTag.entries()].filter(([, ms]) => ms.length >= 2).map(([t]) => t);
    const minimo = Math.max(30, config.minimoSegundos);
    const perfis = usuarios
      .map((u) => {
        const permitidas = u.maior ? musicas : musicas.filter((m) => !m.explicito);
        const favoritas = tagsBoas.length ? [sortear(tagsBoas), sortear(tagsBoas)] : [];
        const preferidas = permitidas.filter((m) => m.tags.some((t) => favoritas.includes(t)));
        return { id: u.id, permitidas, preferidas };
      })
      .filter((x) => x.permitidas.length);
    if (!perfis.length) return [];

    let cotas: number[];
    if (total !== undefined) {
      const base = Math.floor(total / perfis.length);
      const resto = total - base * perfis.length;
      cotas = perfis.map((_, i) => base + (i < resto ? 1 : 0));
      const variacao = Math.min(20, Math.max(0, base - 1));
      for (let i = 0; i + 1 < cotas.length; i += 2) {
        const d = Math.floor(Math.random() * (variacao + 1));
        cotas[i] += d; cotas[i + 1] -= d;
      }
    } else {
      cotas = perfis.map(() => porUsuario[0] + Math.floor(Math.random() * (porUsuario[1] - porUsuario[0] + 1)));
    }

    const eventos: any[] = [];
    perfis.forEach((u, k) => {
      for (let i = 0; i < cotas[k]; i++) {
        const m = u.preferidas.length && Math.random() < 0.75 ? sortear(u.preferidas) : sortear(u.permitidas);
        const maximo = Math.max(minimo, m.duracao);
        const segundos = minimo + Math.floor(Math.random() * Math.max(1, maximo - minimo));
        eventos.push({ id: randomUUID(), u: u.id, m: m.id, em: emRecente(30), s: Math.min(segundos, maximo) });
      }
    });
    return eventos;
  }

  private async gravarEventos(eventos: any[], origem: string, p: (s: string) => void) {
    const lote = 5000;
    for (let i = 0; i < eventos.length; i += lote) {
      await this.db.escrever(`Gravar OUVIU em lote (${origem})`, Q.CRIAR_OUVIU_EM_LOTE, { eventos: eventos.slice(i, i + lote), origem });
      p(`Gravando reproduções: ${Math.min(i + lote, eventos.length).toLocaleString('pt-BR')} de ${eventos.length.toLocaleString('pt-BR')}`);
    }
  }

  async gerarHistoricoDemo(p: (s: string) => void = () => undefined) {
    const musicas = await this.musicasCompletas();
    if (musicas.length < 3) return { gerado: false, motivo: 'São necessárias pelo menos 3 músicas completas (não prévias) no catálogo.' };
    const usuarios = await this.db.ler('Usuários de demonstração',
      `MATCH (u:Usuario) WHERE u.demo = true OR u.email IN ['ouvinte@ekko.com', 'jovem@ekko.com']
       RETURN u.id AS id, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior`);
    await this.db.autoCommit('Limpar histórico demo anterior', Q.REMOVER_OUVIU_POR_ORIGEM, { origem: 'demo' });
    const eventos = this.gerarEventos(usuarios, musicas, [25, 70], 'demo');
    await this.gravarEventos(eventos, 'demo', p);
    await this.recalcular(p);
    log.log(`Histórico de demonstração: ${eventos.length} reproduções para ${usuarios.length} usuários.`);
    return { gerado: true, usuarios: usuarios.length, reproducoes: eventos.length };
  }

  async gerarCarga(nUsuarios: number, nEventos: number, p: (s: string) => void) {
    const musicas = await this.musicasCompletas();
    if (musicas.length < 3) throw new BadRequestException('Importe pelo menos 3 músicas completas antes de gerar a carga.');
    const senhaHash = await bcrypt.hash('Carga@2026', config.bcryptCusto);
    const base = Date.now().toString(36);
    const usuarios = Array.from({ length: nUsuarios }, (_, i) => {
      const idade = 14 + Math.floor(Math.random() * 50);
      const nasc = new Date(Date.now() - idade * 365.25 * 24 * 3600 * 1000).toISOString().slice(0, 10);
      return { id: randomUUID(), nome: `Carga ${i + 1}`, email: `carga-${base}-${i + 1}@ekko.local`, nascimento: nasc, marcas: { carga: true, cargaLote: base }, maior: idade >= 18 };
    });
    for (let i = 0; i < usuarios.length; i += 500) {
      await this.db.escrever('Criar usuários da carga', Q.CRIAR_USUARIOS_EM_LOTE, { usuarios: usuarios.slice(i, i + 500).map(({ maior, ...x }) => x), senhaHash });
      p(`Usuários criados: ${Math.min(i + 500, usuarios.length)} de ${usuarios.length}`);
    }
    const eventos = this.gerarEventos(usuarios, musicas, [0, 0], 'carga', nEventos);
    if (eventos.length !== nEventos) throw new BadRequestException(`Não foi possível gerar ${nEventos} reproduções com o catálogo atual.`);
    await this.gravarEventos(eventos, 'carga', p);
    await this.recalcular(p);
    p('Conferindo os totais gravados no Neo4j...');
    const [c] = await this.db.ler('Conferir carga gravada', Q.CONFERIR_CARGA, { lote: base });
    const conferido = {
      lote: base,
      usuarios: { solicitados: nUsuarios, gravados: c?.usuarios ?? 0 },
      reproducoes: { solicitadas: nEventos, gravadas: c?.reproducoes ?? 0 },
      escutaSomada: c?.escutaSomada ?? 0,
    };
    const ok = conferido.usuarios.gravados === nUsuarios && conferido.reproducoes.gravadas === nEventos && conferido.escutaSomada === nEventos;
    const resumo = `Neo4j: ${conferido.usuarios.gravados} de ${nUsuarios} usuários e ${conferido.reproducoes.gravadas} de ${nEventos} reproduções gravados; soma de ESCUTA = ${conferido.escutaSomada}.`;
    log.log(`Carga ${base}: ${resumo}`);
    if (!ok) throw new Error(`Totais divergentes. ${resumo}`);
    return { ...conferido, ok, resumo };
  }

  async removerMarcados(marca: 'demo' | 'carga', p: (s: string) => void) {
    p('Removendo reproduções...');
    await this.db.autoCommit(`Remover OUVIU (${marca})`, Q.REMOVER_OUVIU_POR_ORIGEM, { origem: marca });
    p('Removendo usuários...');
    await this.db.autoCommit(`Remover usuários (${marca})`, Q.REMOVER_USUARIOS_MARCADOS, { marca });
    await this.recalcular(p);
    return { removido: marca };
  }

  int = int;
}
