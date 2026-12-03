import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Neo4jService } from '../neo4j/neo4j.service';
import { CatalogoService } from '../catalogo/catalogo.service';
import { normalizarTexto } from '../comum/util';
import { config } from '../config';
import { Audius, Deezer, FaixaExterna, espera } from './fontes';

const log = new Logger('Importação');
const hash = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 16);
export const EXTENSOES_AUDIO = ['.mp3', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.wav', '.flac'];

export const ARTISTAS_DEEZER: Record<string, string[]> = {
  Sertanejo: ['Marília Mendonça', 'Henrique & Juliano', 'Jorge & Mateus', 'Ana Castela', 'Gusttavo Lima'],
  'Forró': ['Wesley Safadão', 'Xand Avião', 'Mastruz com Leite', 'Falamansa'],
  Piseiro: ['João Gomes', 'Vitor Fernandes', 'Tarcísio do Acordeon', 'Zé Vaqueiro'],
  MPB: ['Caetano Veloso', 'Marisa Monte', 'Djavan', 'Gilberto Gil', 'Elis Regina'],
  Pagode: ['Thiaguinho', 'Péricles', 'Menos é Mais', 'Sorriso Maroto'],
  Samba: ['Zeca Pagodinho', 'Alcione', 'Beth Carvalho', 'Cartola'],
  Funk: ['Anitta', 'Ludmilla', 'MC Kevinho', 'Pedro Sampaio'],
  Rap: ['Racionais MC\'s', 'Emicida', 'Criolo', 'Matuê'],
  Gospel: ['Aline Barros', 'Fernandinho', 'Gabriela Rocha', 'Isadora Pompeo'],
  'Rock Nacional': ['Legião Urbana', 'Titãs', 'Skank', 'Os Paralamas do Sucesso'],
  'Pop Nacional': ['Luísa Sonza', 'Pabllo Vittar', 'IZA', 'Jão'],
};

export const BUSCAS_AUDIUS: { termo: string; genero: string }[] = [
  { termo: 'forró', genero: 'Forró' }, { termo: 'piseiro', genero: 'Piseiro' }, { termo: 'sertanejo', genero: 'Sertanejo' },
  { termo: 'pagode', genero: 'Pagode' }, { termo: 'samba', genero: 'Samba' }, { termo: 'mpb', genero: 'MPB' },
  { termo: 'funk brasileiro', genero: 'Funk' }, { termo: 'rap nacional', genero: 'Rap' }, { termo: 'gospel brasil', genero: 'Gospel' },
  { termo: 'rock nacional', genero: 'Rock Nacional' }, { termo: 'pop brasileiro', genero: 'Pop Nacional' }, { termo: 'bossa nova', genero: 'MPB' },
  { termo: 'brasil', genero: '' }, { termo: 'português', genero: '' },
];

export interface StatusImportacao {
  executando: boolean; etapa: string; importadas: number; ignoradas: number; erros: string[];
  iniciadoEm?: string; concluidoEm?: string;
}

@Injectable()
export class ImportacaoService {
  status: StatusImportacao = { executando: false, etapa: 'Aguardando', importadas: 0, ignoradas: 0, erros: [] };

  constructor(private readonly db: Neo4jService, private readonly catalogo: CatalogoService) {}

  async existe(id: string) {
    return (await this.db.ler('Música já importada?', 'MATCH (m:Musica {id: $id}) RETURN m.id AS id', { id })).length > 0;
  }

  async idsExistentes(ids: string[]) {
    const r = await this.db.ler('Músicas já importadas', 'MATCH (m:Musica) WHERE m.id IN $ids RETURN collect(m.id) AS ids', { ids });
    return new Set<string>(r[0]?.ids ?? []);
  }

  idDe(f: { fonte: string; fonteId: string }) { return `${f.fonte}-${f.fonteId}`; }

  async buscarExterno(termo: string, fonte: 'audius' | 'deezer' | 'todas' = 'todas') {
    const tarefas: Promise<FaixaExterna[]>[] = [];
    const erros: string[] = [];
    if (fonte !== 'deezer') tarefas.push(Audius.buscar(termo, 20).catch((e) => { erros.push(`Audius: ${e.message}`); return []; }));
    if (fonte !== 'audius') tarefas.push(Deezer.buscar(termo, 20).catch((e) => { erros.push(`Deezer: ${e.message}`); return []; }));
    const faixas = (await Promise.all(tarefas)).flat();
    const existentes = await this.idsExistentes(faixas.map((f) => this.idDe(f)));
    return { faixas: faixas.map((f) => ({ ...f, id: this.idDe(f), jaImportada: existentes.has(this.idDe(f)) })), erros };
  }

  async importarExterna(fonte: 'audius' | 'deezer', fonteId: string, genero?: string, importadaPor?: string): Promise<{ id: string; nova: boolean }> {
    const id = `${fonte}-${fonteId}`;
    if (await this.existe(id)) return { id, nova: false };

    if (fonte === 'audius') {
      const f = await Audius.faixa(fonteId);
      await this.db.transacao(async (tx) => {
        const artistaId = await this.catalogo.obterOuCriarArtista(tx, f.artista, { imagemUrl: f.artistaImagem, audiusId: f.artistaId }, `audius-${f.artistaId}`);
        const tags = [f.genero, genero, 'Independente'].filter(Boolean) as string[];
        await this.catalogo.salvarMusica({
          id, titulo: f.titulo, duracaoSeg: f.duracaoSeg, artistas: [{ id: artistaId, papel: 'principal', ordem: 1 }],
          explicito: f.explicito, capaUrl: f.capaUrl, audioUrl: `audius:${fonteId}`, tags,
          extras: {
            fonte: 'audius', fonteId, previa: false, linkOriginal: f.link ?? null,
            licenca: 'Streaming gratuito disponibilizado pelo próprio artista no Audius (API pública). Créditos ao artista.',
            ...(importadaPor ? { importadaPor } : {}),
          },
        }, tx);
      });
      return { id, nova: true };
    }

    const t = await Deezer.detalhes(fonteId);
    if (!t?.preview) throw new BadRequestException('A Deezer não disponibiliza prévia para esta faixa.');
    const contrib: any[] = (t.contributors?.length ? t.contributors : [t.artist]).filter((c: any) => c?.name);
    await this.db.transacao(async (tx) => {
      const artistas: { id: string; papel: 'principal' | 'participacao'; ordem: number }[] = [];
      for (const [i, c] of contrib.entries()) {
        const aid = await this.catalogo.obterOuCriarArtista(tx, c.name, { imagemUrl: c.picture_xl ?? c.picture_big ?? null, deezerId: String(c.id), pais: null }, `deezer-ar-${c.id}`);
        if (!artistas.find((a) => a.id === aid)) artistas.push({ id: aid, papel: i === 0 ? 'principal' : 'participacao', ordem: artistas.length + 1 });
      }
      let albumId: string | null = null;
      if (t.album?.id) {
        const ano = t.release_date ? Number(String(t.release_date).slice(0, 4)) : (t.album.release_date ? Number(String(t.album.release_date).slice(0, 4)) : null);
        albumId = await this.catalogo.obterOuCriarAlbum(tx, `deezer-al-${t.album.id}`, t.album.title, ano || null, t.album.cover_xl ?? t.album.cover_big ?? null, [artistas[0].id]);
      }
      const extras: Record<string, any> = {
        fonte: 'deezer', fonteId, previa: true, linkOriginal: t.link ?? `https://www.deezer.com/track/${fonteId}`,
        licenca: 'Prévia oficial de 30 s fornecida pela API pública da Deezer. Faixa completa disponível na Deezer.',
        ...(importadaPor ? { importadaPor } : {}),
      };
      if (Number(t.bpm) > 0) extras.bpm = Math.round(Number(t.bpm));
      if (t.release_date) extras.dataLancamento = String(t.release_date);
      if (t.isrc) extras.isrc = String(t.isrc);
      await this.catalogo.salvarMusica({
        id, titulo: t.title, duracaoSeg: Number(t.duration) || 30, artistas, explicito: !!t.explicit_lyrics,
        capaUrl: t.album?.cover_xl ?? t.album?.cover_big ?? null, audioUrl: `deezer:${fonteId}`,
        albumId, faixa: t.track_position ?? 1, tags: genero ? [genero] : [], extras,
      }, tx);
    });
    return { id, nova: true };
  }

  private separarArtistas(texto: string): string[] {
    return texto.split(/\s*(?:;|,|\bfeat\.?\s|\bft\.?\s|\bpart\.?\s|\bparticipação especial de\s|\bparticipação de\s)\s*/i).map((s) => s.trim()).filter(Boolean);
  }

  async importarArquivo(arquivoAbs: string, referencia: string, sobrescrever: { titulo?: string; artista?: string; album?: string; genero?: string; explicito?: boolean; letra?: string } = {}) {
    const mm: typeof import('music-metadata') = await (new Function('m', 'return import(m)') as (m: string) => Promise<any>)('music-metadata');
    const meta = await mm.parseFile(arquivoAbs, { duration: true, skipCovers: false });
    const c: any = meta.common;
    const duracao = Math.round(meta.format.duration ?? 0);
    if (!(duracao > 0)) throw new BadRequestException(`Não foi possível ler a duração de ${path.basename(arquivoAbs)}.`);

    const nomeArquivo = path.basename(arquivoAbs, path.extname(arquivoAbs));
    const [artistaDoNome, tituloDoNome] = nomeArquivo.includes(' - ') ? nomeArquivo.split(' - ', 2) : [null, nomeArquivo];
    const titulo = (sobrescrever.titulo || c.title || tituloDoNome || nomeArquivo).trim();
    let nomes: string[] = sobrescrever.artista ? this.separarArtistas(sobrescrever.artista)
      : (c.artists?.length > 1 ? c.artists : this.separarArtistas(c.artist || c.albumartist || artistaDoNome || ''));
    const participacao = /\((?:feat\.?|ft\.?|part\.?|participação(?: especial)?(?: de)?)\s+([^)]+)\)/i.exec(titulo);
    if (participacao) nomes.push(...this.separarArtistas(participacao[1].replace(/\s+e\s+/g, ', ')));
    nomes = [...new Map(nomes.map((n) => [normalizarTexto(n), n.trim()])).values()].filter(Boolean);
    if (!nomes.length) nomes = ['Artista não identificado'];

    const id = `local-${hash(referencia)}`;
    let capaUrl: string | null = null;
    const foto = c.picture?.[0];
    if (foto?.data?.length) {
      const ext = /png/i.test(foto.format) ? 'png' : 'jpg';
      fs.mkdirSync(path.join(config.pastaMidia, 'capas'), { recursive: true });
      fs.writeFileSync(path.join(config.pastaMidia, 'capas', `${id}.${ext}`), foto.data);
      capaUrl = `/api/midia/capas/${id}.${ext}`;
    }
    const letra = sobrescrever.letra ?? (Array.isArray(c.lyrics) ? c.lyrics.map((l: any) => (typeof l === 'string' ? l : l?.text ?? '')).join('\n').trim() : null);
    const generos = [sobrescrever.genero, ...(c.genre ?? [])].filter(Boolean).flatMap((g: string) => g.split(/[;/]/)).map((g) => g.trim()).filter(Boolean);

    await this.db.transacao(async (tx) => {
      const artistas: { id: string; papel: 'principal' | 'participacao'; ordem: number }[] = [];
      for (const [i, nome] of nomes.entries()) {
        const aid = await this.catalogo.obterOuCriarArtista(tx, nome);
        if (!artistas.find((a) => a.id === aid)) artistas.push({ id: aid, papel: (i === 0 ? 'principal' : 'participacao') as 'principal' | 'participacao', ordem: artistas.length + 1 });
      }
      const nomeAlbum = sobrescrever.album || c.album;
      let albumId: string | null = null;
      if (nomeAlbum) albumId = await this.catalogo.obterOuCriarAlbum(tx, `local-al-${hash(normalizarTexto(nomeAlbum) + '|' + artistas[0].id)}`, nomeAlbum, c.year ?? null, capaUrl, [artistas[0].id]);
      const extras: Record<string, any> = {
        fonte: 'local', fonteId: referencia, previa: false,
        licenca: 'Arquivo fornecido pela equipe para uso exclusivamente didático (art. 46, VI, Lei 9.610/98).',
        formato: meta.format.container ?? path.extname(arquivoAbs).slice(1),
      };
      if (c.bpm) extras.bpm = Math.round(Number(c.bpm));
      if (c.key) extras.tom = String(c.key);
      if (c.isrc?.[0]) extras.isrc = String(c.isrc[0]);
      if (c.year) extras.ano = Number(c.year);
      await this.catalogo.salvarMusica({
        id, titulo, duracaoSeg: duracao, artistas, explicito: !!sobrescrever.explicito, capaUrl, audioUrl: referencia,
        albumId, faixa: c.track?.no ?? 1, letra: letra || null, tags: generos, extras,
      }, tx);
    });
    return { id, titulo, artistas: nomes };
  }

  private listarArquivos(dir: string): string[] {
    if (!fs.existsSync(dir)) return [];
    const saida: string[] = [];
    for (const nome of fs.readdirSync(dir)) {
      if (nome.startsWith('.')) continue;
      const p = path.join(dir, nome);
      const st = fs.statSync(p);
      if (st.isDirectory()) saida.push(...this.listarArquivos(p));
      else if (EXTENSOES_AUDIO.includes(path.extname(nome).toLowerCase())) saida.push(p);
    }
    return saida;
  }

  async importarPasta(forcar = false) {
    const arquivos = this.listarArquivos(config.pastaMusicasLocais);
    const resultado = { encontrados: arquivos.length, importados: 0, ignorados: 0, erros: [] as string[] };
    for (const abs of arquivos) {
      const rel = path.relative(config.pastaMusicasLocais, abs).split(path.sep).join('/');
      const referencia = `local:pasta/${rel}`;
      if (!forcar && (await this.existe(`local-${hash(referencia)}`))) { resultado.ignorados++; continue; }
      try { await this.importarArquivo(abs, referencia); resultado.importados++; }
      catch (e: any) { resultado.erros.push(`${rel}: ${e.message}`); }
    }
    if (arquivos.length) log.log(`Pasta musicas-locais: ${resultado.importados} importadas, ${resultado.ignorados} já existentes, ${resultado.erros.length} erros.`);
    return resultado;
  }

  async importarCatalogoInicial() {
    const s = this.status;
    Object.assign(s, { executando: true, importadas: 0, ignoradas: 0, erros: [], iniciadoEm: new Date().toISOString(), concluidoEm: undefined });
    try {
      s.etapa = 'Audius: faixas completas de artistas independentes';
      for (const b of BUSCAS_AUDIUS) {
        try {
          const faixas = (await Audius.buscar(b.termo, 12)).filter((f) => f.duracaoSeg >= 60 && f.duracaoSeg <= 600).slice(0, 5);
          for (const f of faixas) {
            try {
              const texto = normalizarTexto(`${f.titulo} ${f.genero ?? ''}`);
              const genero = b.genero && texto.includes(normalizarTexto(b.termo.split(' ')[0])) ? b.genero : undefined;
              const r = await this.importarExterna('audius', f.fonteId, genero);
              r.nova ? s.importadas++ : s.ignoradas++;
            } catch (e: any) { s.erros.push(`Audius ${f.titulo}: ${e.message}`); }
          }
        } catch (e: any) { s.erros.push(`Audius "${b.termo}": ${e.message}`); }
      }
      s.etapa = 'Deezer: artistas brasileiros (prévias de 30 s)';
      for (const [genero, artistas] of Object.entries(ARTISTAS_DEEZER)) {
        for (const nome of artistas) {
          try {
            const faixas = await Deezer.topDoArtista(nome, 2);
            for (const f of faixas) {
              try { const r = await this.importarExterna('deezer', f.fonteId, genero); r.nova ? s.importadas++ : s.ignoradas++; }
              catch (e: any) { s.erros.push(`Deezer ${f.titulo}: ${e.message}`); }
              await espera(150);
            }
          } catch (e: any) { s.erros.push(`Deezer ${nome}: ${e.message}`); }
        }
      }
      s.etapa = 'Concluída';
    } finally {
      s.executando = false;
      s.concluidoEm = new Date().toISOString();
      log.log(`Catálogo externo: ${s.importadas} faixas importadas, ${s.ignoradas} já existentes, ${s.erros.length} erros.`);
      if (s.erros.length) log.warn(`Primeiros erros: ${s.erros.slice(0, 3).join(' | ')}`);
    }
  }
}
