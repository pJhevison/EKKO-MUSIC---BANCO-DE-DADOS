import { Injectable, Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { Neo4jService } from '../neo4j/neo4j.service';
import { config } from '../config';
import { ESQUEMA } from './esquema';
import { UsuariosModule, UsuariosService } from '../usuarios/usuarios';
import { ImportacaoModule } from '../importacao/importacao';
import { ImportacaoService } from '../importacao/importacao.service';
import { AdminModule } from '../admin/admin';
import { DadosService } from '../admin/dados.service';
import { novoId } from '../comum/util';

const SENHA_PADRAO = 'Ekko@2026';
const anosAtras = (anos: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - anos); return d.toISOString().slice(0, 10); };

export const CONTAS_INICIAIS = [
  { nome: 'Administrador EKKO', email: 'admin@ekko.com', perfil: 'ADMIN' as const, dataNascimento: '1990-01-15', extra: {} },
  { nome: 'Ouvinte Demonstração', email: 'ouvinte@ekko.com', perfil: 'USUARIO' as const, dataNascimento: '2001-06-20', extra: {} },
  { nome: 'Jovem Demonstração (15 anos)', email: 'jovem@ekko.com', perfil: 'USUARIO' as const, dataNascimento: anosAtras(15), extra: {} },
];
const NOMES_DEMO = ['Lara', 'Davi', 'Bia', 'Caio', 'Iara', 'Rafa', 'Nina', 'Theo', 'Malu', 'Enzo', 'Lívia', 'Gael',
  'Duda', 'Benício', 'Sofia', 'Heitor', 'Ayla', 'Joaquim', 'Cecília', 'Ravi', 'Helena', 'Miguel', 'Alice', 'Arthur'];

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly log = new Logger('Inicialização');
  pronto = false;

  constructor(
    private readonly db: Neo4jService, private readonly usuarios: UsuariosService,
    private readonly importacao: ImportacaoService, private readonly dados: DadosService,
  ) {}

  async onApplicationBootstrap() {
    await this.db.aguardarConexao();
    for (const item of ESQUEMA) await this.db.autoCommit(`Esquema: ${item.nome}`, item.cypher);
    this.log.log(`Esquema verificado: ${ESQUEMA.length} restrições/índices (Quadro 16).`);
    await this.contas();
    this.pronto = true;
    this.segundoPlano().catch((e) => this.log.error(`Carga em segundo plano: ${e.message}`));
  }

  private async existe(email: string) {
    return (await this.db.ler('Conta existe?', 'MATCH (u:Usuario {email: $email}) RETURN u.id AS id', { email }))[0]?.id as string | undefined;
  }

  private async contas() {
    for (const c of CONTAS_INICIAIS) {
      if (!(await this.existe(c.email))) {
        await this.usuarios.cadastrar({ ...c, senha: SENHA_PADRAO }, c.extra);
        this.log.log(`Conta criada: ${c.email}`);
      }
    }
    if (!config.criarDadosDemo) return;
    const faltando = NOMES_DEMO.map((nome, i) => ({ nome, email: `demo${String(i + 1).padStart(2, '0')}@ekko.local`, i }));
    const hash = await this.usuarios.hash(SENHA_PADRAO);
    const novos = [];
    for (const f of faltando) if (!(await this.existe(f.email))) novos.push(f);
    if (novos.length) {
      await this.db.escrever('Criar ouvintes de demonstração', `
        UNWIND $lista AS x
        CREATE (u:Usuario {id: x.id, nome: x.nome, email: x.email, senhaHash: $hash, dataNascimento: date(x.nasc),
          perfil: 'USUARIO', demo: true, criadoEm: datetime({timezone: 'America/Manaus'})})
        RETURN count(u) AS n`, {
        hash,
        lista: novos.map((f) => ({ id: novoId(), nome: `${f.nome} (demo)`, email: f.email, nasc: anosAtras(f.i % 9 === 4 ? 16 : 19 + (f.i * 3) % 30) })),
      });
      this.log.log(`${novos.length} ouvintes de demonstração criados (marcados com demo = true).`);
    }
  }

  private async segundoPlano() {
    await this.importacao.importarPasta();

    const [ext] = await this.db.ler('Catálogo externo existe?', "MATCH (m:Musica) WHERE m.fonte IN ['audius', 'deezer'] RETURN count(m) AS n");
    if (config.importarCatalogoExterno && ext.n === 0) {
      this.log.log('Primeira execução: importando músicas reais (Audius e Deezer). Isso leva de 1 a 3 minutos...');
      await this.importacao.importarCatalogoInicial();
    }

    if (config.criarDadosDemo) {
      const [h] = await this.db.ler('Histórico demo existe?', "MATCH ()-[o:OUVIU {origem: 'demo'}]->() RETURN count(o) AS n");
      if (h.n === 0) {
        const r = await this.dados.gerarHistoricoDemo();
        if (!r.gerado) this.log.warn(`Histórico de demonstração não gerado: ${r.motivo}`);
        await this.playlistsDemo();
      }
    }
    const [c] = await this.db.ler('Resumo do catálogo', 'MATCH (m:Musica) RETURN count(m) AS musicas, count(CASE WHEN m.previa THEN 1 END) AS previas');
    this.log.log(`Catálogo pronto: ${c.musicas} músicas (${c.musicas - c.previas} completas, ${c.previas} prévias).`);
    if (c.musicas === 0) this.log.warn('Nenhuma música no catálogo. Verifique a conexão com a internet ou coloque arquivos em musicas-locais/.');
  }

  private async playlistsDemo() {
    await this.db.escrever('Criar playlist colaborativa de demonstração', `
      MATCH (dono:Usuario {email: 'ouvinte@ekko.com'}), (col:Usuario {email: 'jovem@ekko.com'})
      WHERE NOT EXISTS { (dono)-[:CRIOU]->(:Playlist {nome: 'Playlist do Grupo'}) }
      CREATE (p:Playlist {id: $id, nome: 'Playlist do Grupo', descricao: 'Playlist colaborativa de demonstração',
        colaborativa: true, criadaEm: datetime({timezone: 'America/Manaus'}), atualizadaEm: datetime({timezone: 'America/Manaus'})})
      CREATE (dono)-[:CRIOU {em: datetime({timezone: 'America/Manaus'})}]->(p)
      CREATE (col)-[:COLABORA_EM {desde: datetime({timezone: 'America/Manaus'})}]->(p)
      WITH p, dono
      MATCH (dono)-[e:ESCUTA]->(m:Musica)
      WITH p, dono, m ORDER BY e.total DESC LIMIT 8
      WITH p, dono, collect(m) AS ms
      UNWIND range(0, size(ms) - 1) AS i
      WITH p, dono, ms[i] AS m, i
      CREATE (p)-[:CONTEM_FAIXA {chave: p.id + ':' + m.id, posicao: i + 1,
        adicionadaEm: datetime({timezone: 'America/Manaus'}), adicionadaPor: dono.id}]->(m)
      RETURN count(*) AS faixas`, { id: novoId() });
  }
}

@Module({ imports: [UsuariosModule, ImportacaoModule, AdminModule], providers: [SeedService], exports: [SeedService] })
export class SeedModule {}
