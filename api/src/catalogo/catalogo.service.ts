import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Neo4jService, Tx, int } from '../neo4j/neo4j.service';
import { exigir, normalizarTexto, novoId } from '../comum/util';
import * as Q from './consultas';

export interface ArtistaNaMusica { id: string; papel?: 'principal' | 'participacao'; ordem?: number; }
export interface DadosMusica {
  id?: string;
  titulo: string;
  duracaoSeg: number;
  artistas: ArtistaNaMusica[];
  explicito?: boolean;
  idioma?: string | null;
  audioUrl?: string | null;
  letra?: string | null;
  capaUrl?: string | null;
  albumId?: string | null;
  faixa?: number | null;
  produtores?: string[];
  tags?: string[];
  extras?: Record<string, string | number | boolean | string[] | null>;
}

export const PROPRIEDADES_RESERVADAS = new Set([
  'id', 'titulo', 'duracaoSeg', 'explicito', 'idioma', 'audioUrl', 'letra', 'criadoEm', 'atualizadoEm',
  'capaUrl', 'fonte', 'fonteId', 'previa', 'licenca', 'linkOriginal', 'origem', 'importadaPor',
]);

export function consultaLucene(texto: string): string | null {
  const termos = normalizarTexto(texto)
    .replace(/[+\-&|!(){}\[\]^"~*?:\\/]/g, ' ')
    .split(/\s+/).filter(Boolean).slice(0, 8);
  if (!termos.length) return null;
  return termos.map((t) => (t.length >= 4 ? `(${t}* OR ${t}~1)` : `${t}*`)).join(' AND ');
}

@Injectable()
export class CatalogoService {
  constructor(private readonly db: Neo4jService) {}

  async salvarMusica(dados: DadosMusica, txExistente?: Tx): Promise<string> {
    if (!dados.titulo?.trim()) throw new BadRequestException('Informe o título da música.');
    if (!(Number(dados.duracaoSeg) > 0)) throw new BadRequestException('A duração deve ser maior que zero.');
    if (!dados.artistas?.length) throw new BadRequestException('A música precisa de pelo menos um artista.');
    const id = dados.id ?? novoId();

    const trabalho = async (tx: Tx) => {
      const ids = [...new Set(dados.artistas.map((a) => a.id))];
      const [c] = await tx.run('Conferir artistas', Q.CONTAR_ARTISTAS_EXISTENTES, { ids });
      if (c.n !== ids.length) throw new BadRequestException('Um ou mais artistas informados não existem.');

      const propriedades: Record<string, unknown> = {
        titulo: dados.titulo.trim(),
        explicito: !!dados.explicito,
        idioma: dados.idioma || null,
        letra: dados.letra?.trim() || null,
        capaUrl: dados.capaUrl || null,
        ...(dados.audioUrl !== undefined ? { audioUrl: dados.audioUrl } : {}),
        ...(dados.extras ?? {}),
      };
      for (const [k, v] of Object.entries(propriedades)) if (typeof v === 'number' && Number.isInteger(v)) propriedades[k] = int(v);
      await tx.run('Gravar música', Q.GRAVAR_MUSICA, { id, propriedades, duracaoSeg: int(dados.duracaoSeg) });
      await tx.run('Limpar ligações da música', Q.LIMPAR_RELACOES_MUSICA, { id });
      await tx.run('Ligar artistas (INTERPRETADA_POR)', Q.LIGAR_ARTISTAS, {
        id,
        artistas: dados.artistas.map((a, i) => ({ id: a.id, papel: a.papel ?? (i === 0 ? 'principal' : 'participacao'), ordem: int(a.ordem ?? i + 1) })),
      });
      if (dados.produtores?.length) await tx.run('Ligar produtores (PRODUZIDA_POR)', Q.LIGAR_PRODUTORES, { id, produtores: dados.produtores });
      const tags = [...new Set((dados.tags ?? []).map((t) => t.trim()).filter(Boolean))];
      if (tags.length) await tx.run('Ligar tags (TEM_TAG)', Q.LIGAR_TAGS, { id, tags });
      if (dados.albumId) await tx.run('Ligar álbum (CONTEM)', Q.LIGAR_ALBUM, { id, albumId: dados.albumId, faixa: int(dados.faixa ?? 1) });

      const [v] = await tx.run('Verificar artista e duração da música', Q.VERIFICAR_ARTISTA_E_DURACAO, { id });
      if (!v || v.artistas < 1 || !(v.duracao > 0)) throw new BadRequestException('A música precisa de artista e duração maior que zero.');
      return id;
    };
    return txExistente ? trabalho(txExistente) : this.db.transacao(trabalho);
  }

  async obterOuCriarArtista(tx: Tx, nome: string, extras: Record<string, unknown> = {}, idPreferido?: string): Promise<string> {
    const chaveNome = normalizarTexto(nome);
    const [existente] = await tx.run('Localizar artista por nome', 'MATCH (a:Artista) WHERE a.chaveNome = $chaveNome RETURN a.id AS id, a.imagemUrl AS imagemUrl LIMIT 1', { chaveNome });
    if (existente) {
      const faltando: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(extras)) if (v !== null && v !== undefined) faltando[k] = v;
      if (existente.imagemUrl) delete faltando.imagemUrl;
      if (Object.keys(faltando).length) await tx.run('Completar artista', 'MATCH (a:Artista {id: $id}) SET a += $extras', { id: existente.id, extras: faltando });
      return existente.id;
    }
    const id = idPreferido ?? novoId();
    const limpos: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(extras)) if (v !== null && v !== undefined) limpos[k] = v;
    await tx.run('Criar artista', Q.CRIAR_ARTISTA, { id, nome: nome.trim(), pais: (limpos.pais as string) ?? null, chaveNome, extras: limpos });
    return id;
  }

  async obterOuCriarAlbum(tx: Tx, id: string, titulo: string, ano: number | null, capaUrl: string | null, artistaIds: string[]) {
    await tx.run('Gravar álbum', Q.GRAVAR_ALBUM, { id, titulo, ano: ano ? int(ano) : null, capaUrl, artistas: artistaIds });
    return id;
  }

  async definirMetadados(musicaId: string, metadados: Record<string, unknown>) {
    const limpos: Record<string, unknown> = {};
    for (const [chave, valor] of Object.entries(metadados)) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(chave)) throw new BadRequestException(`Nome de campo inválido: "${chave}". Use letras, números e _ (sem espaços).`);
      if (PROPRIEDADES_RESERVADAS.has(chave)) throw new BadRequestException(`"${chave}" é um campo fixo da música; altere-o no formulário principal.`);
      const ok = valor === null || ['string', 'number', 'boolean'].includes(typeof valor) || (Array.isArray(valor) && valor.every((x) => typeof x === 'string'));
      if (!ok) throw new BadRequestException(`Valor inválido para "${chave}". Use texto, número, verdadeiro/falso ou lista de textos.`);
      limpos[chave] = typeof valor === 'number' && Number.isInteger(valor) ? int(valor) : valor;
    }
    const [r] = await this.db.escrever('Definir metadados flexíveis', Q.DEFINIR_METADADOS, { musicaId, metadados: limpos });
    return exigir(r, 'Música não encontrada.').musica;
  }

  async excluirArtista(id: string) {
    const [r] = await this.db.ler('Verificar músicas do artista antes de excluir', Q.MUSICAS_SO_DO_ARTISTA, { id });
    if (r?.total > 0) {
      throw new ConflictException(`Este artista é o único intérprete de ${r.total} música(s) (ex.: ${r.titulos.join(', ')}). Exclua ou reatribua essas músicas antes.`);
    }
    await this.db.escrever('Excluir artista', Q.EXCLUIR_ARTISTA, { id });
  }
}
