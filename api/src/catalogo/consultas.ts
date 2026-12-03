import { MAIOR_DE_IDADE, visivel } from '../neo4j/neo4j.service';

export const cartao = (m = 'm') => `${m} {.id, .titulo, .duracaoSeg, .explicito, .capaUrl, .previa, .fonte,
  artistas: [(${m})-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, papel: r.papel, ordem: r.ordem}],
  album: [(al:Album)-[:CONTEM]->(${m}) | al {.id, .titulo, .capaUrl}][0]}`;

export const DO_USUARIO = `MATCH (u:Usuario {id: $usuarioId}) WITH u, ${MAIOR_DE_IDADE} AS maior`;

export const Q5_DETALHE_MUSICA = `
MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
WITH u, m, ${MAIOR_DE_IDADE} AS maior
WHERE ${visivel()}
RETURN m {.*} AS musica,
  [(al:Album)-[c:CONTEM]->(m) | al {.id, .titulo, .ano, .capaUrl, faixa: c.faixa}][0] AS album,
  [(m)-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, .pais, .imagemUrl, papel: r.papel, ordem: r.ordem}] AS artistas,
  [(m)-[:PRODUZIDA_POR]->(p:Produtor) | p {.id, .nome}] AS produtores,
  [(m)-[:TEM_TAG]->(t:Tag) | t.nome] AS tags,
  EXISTS { (u)-[:CURTIU]->(m) } AS curtida,
  [(u)-[e:ESCUTA]->(m) | e.total][0] AS minhasReproducoes,
  COUNT { (m)<-[:ESCUTA]-(:Usuario) } AS ouvintes`;

export const BUSCA_TEXTUAL = `
${DO_USUARIO}
CALL db.index.fulltext.queryNodes('catalogo_busca', $termo, {limit: 80}) YIELD node, score
WITH maior, node, score
WHERE NOT node:Musica OR ${visivel('node')}
WITH collect(CASE WHEN node:Musica THEN ${cartao('node')} END)[0..$limite] AS musicas,
     collect(CASE WHEN node:Artista THEN node {.id, .nome, .imagemUrl, .pais} END)[0..12] AS artistas,
     collect(CASE WHEN node:Album THEN node {.id, .titulo, .ano, .capaUrl,
        artistas: [(node)-[:LANCADO_POR]->(a:Artista) | a.nome]} END)[0..12] AS albuns
RETURN musicas, artistas, albuns`;

export const GENEROS = `
MATCH (t:Tag)
WITH t, COUNT { (t)<-[:TEM_TAG]-(:Musica) } AS musicas
WHERE musicas > 0 OR $todas
RETURN t.nome AS nome, musicas,
  [(t)<-[:TEM_TAG]-(m:Musica) WHERE m.capaUrl IS NOT NULL | m.capaUrl][0] AS capaUrl
ORDER BY musicas DESC, nome`;

export const MUSICAS_DA_TAG = `
${DO_USUARIO}
MATCH (t:Tag {nome: $tag})<-[:TEM_TAG]-(m:Musica)
WHERE ${visivel()}
OPTIONAL MATCH (m)<-[e:ESCUTA]-()
WITH m, coalesce(sum(e.total), 0) AS reproducoes
RETURN ${cartao()} AS musica, reproducoes
ORDER BY reproducoes DESC, m.titulo
LIMIT $limite`;

export const NOVIDADES = `
${DO_USUARIO}
MATCH (m:Musica)
WHERE ${visivel()}
RETURN ${cartao()} AS musica
ORDER BY m.criadoEm DESC
LIMIT $limite`;

export const EM_ALTA = `
${DO_USUARIO}
MATCH ()-[o:OUVIU]->(m:Musica)
WHERE o.em >= datetime({timezone: 'America/Manaus'}) - duration({days: 7}) AND ${visivel()}
WITH m, count(o) AS reproducoes
RETURN ${cartao()} AS musica, reproducoes
ORDER BY reproducoes DESC
LIMIT $limite`;

export const ARTISTAS_POPULARES = `
MATCH (a:Artista)
WITH a, COUNT { MATCH (a)<-[:INTERPRETADA_POR]-(m:Musica)<-[:ESCUTA]-(u:Usuario) WITH DISTINCT m, u RETURN u } AS ouvintes,
     COUNT { MATCH (a)<-[:INTERPRETADA_POR]-(m:Musica) WITH DISTINCT m RETURN m } AS musicas
WHERE musicas > 0
RETURN a {.id, .nome, .imagemUrl, .pais} AS artista, ouvintes, musicas
ORDER BY ouvintes DESC, musicas DESC, a.nome
LIMIT $limite`;

export const ARTISTA = `
${DO_USUARIO}
MATCH (a:Artista {id: $artistaId})
OPTIONAL MATCH (a)<-[:INTERPRETADA_POR]-(m:Musica)
WHERE ${visivel()}
WITH DISTINCT u, a, m
OPTIONAL MATCH (m)<-[e:ESCUTA]-()
WITH u, a, m, coalesce(sum(e.total), 0) AS reproducoes
WITH u, a, ${cartao()} AS c, reproducoes
ORDER BY reproducoes DESC, c.titulo
WITH u, a, collect(c {.*, reproducoes: reproducoes}) AS musicas
RETURN a {.*} AS artista, musicas,
  [(al:Album)-[:LANCADO_POR]->(a) | al {.id, .titulo, .ano, .capaUrl}] AS albuns,
  COUNT { MATCH (a)<-[:INTERPRETADA_POR]-(m:Musica)<-[:ESCUTA]-(x:Usuario) WITH DISTINCT m, x RETURN x } AS ouvintes,
  COUNT { (a)<-[:SEGUE]-(:Usuario) } AS seguidores,
  EXISTS { (u)-[:SEGUE]->(a) } AS seguindo,
  [(a)-[:TEM_ESTATISTICA]->(s:EstatisticaDiaria) WHERE s.data >= date({timezone: 'America/Manaus'}) - duration({days: 29}) | s.reproducoes] AS ultimos30`;

export const ARTISTAS_RELACIONADOS = `
MATCH (a:Artista {id: $artistaId})<-[:INTERPRETADA_POR]-(:Musica)<-[:ESCUTA]-(u:Usuario)-[:ESCUTA]->(:Musica)-[:INTERPRETADA_POR]->(b:Artista)
WHERE b <> a
WITH b, count(DISTINCT u) AS ouvintesEmComum
RETURN b {.id, .nome, .imagemUrl} AS artista, ouvintesEmComum
ORDER BY ouvintesEmComum DESC
LIMIT 8`;

export const ALBUM = `
${DO_USUARIO}
MATCH (al:Album {id: $albumId})
OPTIONAL MATCH (al)-[c:CONTEM]->(m:Musica)
WITH maior, al, m, c, ${cartao()} AS cart
ORDER BY c.faixa
WITH al, collect(CASE WHEN m IS NOT NULL AND ${visivel()} THEN cart {.*, faixa: c.faixa} END) AS faixas,
     count(CASE WHEN m IS NOT NULL AND NOT ${visivel()} THEN 1 END) AS ocultas
RETURN al {.*} AS album, faixas, ocultas,
  [(al)-[:LANCADO_POR]->(a:Artista) | a {.id, .nome, .imagemUrl}] AS artistas`;

export const CURTIR = `
MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
WITH u, m, ${MAIOR_DE_IDADE} AS maior
WHERE ${visivel()}
MERGE (u)-[c:CURTIU]->(m) ON CREATE SET c.em = datetime({timezone: 'America/Manaus'})
RETURN true AS ok`;
export const DESCURTIR = `MATCH (:Usuario {id: $usuarioId})-[c:CURTIU]->(:Musica {id: $musicaId}) DELETE c RETURN true AS ok`;
export const CURTIDAS = `
${DO_USUARIO}
MATCH (u)-[c:CURTIU]->(m:Musica)
WHERE ${visivel()}
RETURN ${cartao()} AS musica, toString(c.em) AS em
ORDER BY c.em DESC`;
export const IDS_CURTIDOS = `MATCH (:Usuario {id: $usuarioId})-[:CURTIU]->(m:Musica) RETURN collect(m.id) AS ids`;

export const SEGUIR = `
MATCH (u:Usuario {id: $usuarioId}), (a:Artista {id: $artistaId})
MERGE (u)-[s:SEGUE]->(a) ON CREATE SET s.desde = datetime({timezone: 'America/Manaus'})
RETURN true AS ok`;
export const DEIXAR_DE_SEGUIR = `MATCH (:Usuario {id: $usuarioId})-[s:SEGUE]->(:Artista {id: $artistaId}) DELETE s RETURN true AS ok`;
export const SEGUINDO = `
MATCH (:Usuario {id: $usuarioId})-[s:SEGUE]->(a:Artista)
RETURN a {.id, .nome, .imagemUrl, .pais} AS artista
ORDER BY s.desde DESC`;

export const AUDIO_DA_MUSICA = `
MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
RETURN m.audioUrl AS audioUrl, m.fonte AS fonte, m.fonteId AS fonteId,
  coalesce(m.explicito, false) AS explicito, ${MAIOR_DE_IDADE} AS maior`;

export const CANVAS_DA_MUSICA = `
MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
RETURN m.canvas AS canvas, coalesce(m.explicito, false) AS explicito, ${MAIOR_DE_IDADE} AS maior`;

export const DEFINIR_CANVAS = `
MATCH (m:Musica {id: $musicaId})
WITH m, m.canvas AS anterior
SET m.canvas = $arquivo, m.atualizadoEm = datetime({timezone: 'America/Manaus'})
RETURN anterior`;

export const REMOVER_CANVAS = `
MATCH (m:Musica {id: $musicaId})
WITH m, m.canvas AS anterior
REMOVE m.canvas
SET m.atualizadoEm = datetime({timezone: 'America/Manaus'})
RETURN anterior`;

export const LISTAR_MUSICAS_ADMIN = `
MATCH (m:Musica)
WHERE $busca = '' OR toLower(m.titulo) CONTAINS toLower($busca)
   OR EXISTS { (m)-[:INTERPRETADA_POR]->(a:Artista) WHERE toLower(a.nome) CONTAINS toLower($busca) }
WITH m ORDER BY m.criadoEm DESC SKIP $pular LIMIT $limite
WITH m, ${cartao()} AS c
RETURN c {.*, idioma: m.idioma, temLetra: m.letra IS NOT NULL,
  tags: [(m)-[:TEM_TAG]->(t:Tag) | t.nome],
  produtores: [(m)-[:PRODUZIDA_POR]->(p:Produtor) | p.nome],
  reproducoes: COUNT { (m)<-[:OUVIU]-() }} AS musica`;

export const CONTAR_MUSICAS_ADMIN = `
MATCH (m:Musica)
WHERE $busca = '' OR toLower(m.titulo) CONTAINS toLower($busca)
   OR EXISTS { (m)-[:INTERPRETADA_POR]->(a:Artista) WHERE toLower(a.nome) CONTAINS toLower($busca) }
RETURN count(m) AS total`;

export const MUSICA_ADMIN = `
MATCH (m:Musica {id: $musicaId})
RETURN m {.*} AS musica,
  [(al:Album)-[c:CONTEM]->(m) | {id: al.id, titulo: al.titulo, faixa: c.faixa}][0] AS album,
  [(m)-[r:INTERPRETADA_POR]->(a:Artista) | {id: a.id, nome: a.nome, papel: r.papel, ordem: r.ordem}] AS artistas,
  [(m)-[:PRODUZIDA_POR]->(p:Produtor) | {id: p.id, nome: p.nome}] AS produtores,
  [(m)-[:TEM_TAG]->(t:Tag) | t.nome] AS tags`;

export const TRAVAR_ARTISTAS = `
MATCH (a:Artista) WHERE a.id IN $ids
WITH a ORDER BY a.id
SET a._bloqueio = true
REMOVE a._bloqueio
RETURN count(DISTINCT a) AS n`;

export const TRAVAR_PRODUTORES = `
MATCH (p:Produtor) WHERE p.id IN $ids
WITH p ORDER BY p.id
SET p._bloqueio = true
REMOVE p._bloqueio
RETURN count(DISTINCT p) AS n`;

export const TRAVAR_ALBUM = `
MATCH (al:Album {id: $albumId})
SET al._bloqueio = true
REMOVE al._bloqueio
RETURN al.id AS id`;

export const GRAVAR_MUSICA = `
MERGE (m:Musica {id: $id})
ON CREATE SET m.criadoEm = datetime({timezone: 'America/Manaus'})
SET m += $propriedades, m.duracaoSeg = toInteger($duracaoSeg), m.atualizadoEm = datetime({timezone: 'America/Manaus'})
RETURN m.id AS id`;

export const LIMPAR_RELACOES_MUSICA = `
MATCH (m:Musica {id: $id})
OPTIONAL MATCH (m)-[r:INTERPRETADA_POR|PRODUZIDA_POR|TEM_TAG]->()
DELETE r
WITH DISTINCT m
OPTIONAL MATCH (:Album)-[c:CONTEM]->(m)
DELETE c
RETURN count(*) AS ok`;

export const LIGAR_ARTISTAS = `
MATCH (m:Musica {id: $id})
UNWIND $artistas AS x
MATCH (a:Artista {id: x.id})
MERGE (m)-[r:INTERPRETADA_POR]->(a)
  ON CREATE SET r.papel = x.papel, r.ordem = toInteger(x.ordem)
RETURN count(DISTINCT a) AS n`;

export const LIGAR_PRODUTORES = `
MATCH (m:Musica {id: $id})
UNWIND $produtores AS pid
MATCH (p:Produtor {id: pid})
MERGE (m)-[:PRODUZIDA_POR]->(p)
RETURN count(DISTINCT p) AS n`;

export const LIGAR_TAGS = `
MATCH (m:Musica {id: $id})
UNWIND $tags AS nome
MERGE (t:Tag {nome: nome})
MERGE (m)-[:TEM_TAG]->(t)
RETURN count(*) AS n`;

export const LIGAR_ALBUM = `
MATCH (m:Musica {id: $id}), (al:Album {id: $albumId})
CREATE (al)-[:CONTEM {faixa: toInteger($faixa)}]->(m)
RETURN count(*) AS n`;

export const VERIFICAR_ARTISTA_E_DURACAO = `
MATCH (m:Musica {id: $id})
RETURN size(COLLECT { MATCH (m)-[:INTERPRETADA_POR]->(a:Artista) RETURN DISTINCT a.id }) AS artistas, m.duracaoSeg AS duracao`;

export const DEFINIR_METADADOS = `
MATCH (m:Musica {id: $musicaId})
SET m += $metadados
RETURN m {.*} AS musica`;

export const EXCLUIR_MUSICA = `MATCH (m:Musica {id: $musicaId}) WITH m, m.canvas AS canvas DETACH DELETE m RETURN count(*) AS removidas, collect(canvas)[0] AS canvas`;

export const LISTAR_ARTISTAS_ADMIN = `
MATCH (a:Artista)
WHERE $busca = '' OR toLower(a.nome) CONTAINS toLower($busca)
RETURN a {.*, musicas: COUNT { (a)<-[:INTERPRETADA_POR]-(:Musica) }, albuns: COUNT { (a)<-[:LANCADO_POR]-(:Album) }} AS artista
ORDER BY a.nome
SKIP $pular LIMIT $limite`;
export const CONTAR_ARTISTAS = `MATCH (a:Artista) WHERE $busca = '' OR toLower(a.nome) CONTAINS toLower($busca) RETURN count(a) AS total`;

export const CRIAR_ARTISTA = `
CREATE (a:Artista {id: $id, nome: $nome, pais: $pais, chaveNome: $chaveNome, criadoEm: datetime({timezone: 'America/Manaus'})})
SET a += $extras
RETURN a {.*} AS artista`;
export const ATUALIZAR_ARTISTA = `
MATCH (a:Artista {id: $id})
SET a.nome = $nome, a.pais = $pais, a.chaveNome = $chaveNome, a += $extras
RETURN a {.*} AS artista`;
export const TRAVAR_ARTISTA_E_DEPENDENTES = `
MATCH (a:Artista {id: $id})
SET a._bloqueio = true
WITH a
CALL {
  WITH a
  OPTIONAL MATCH (a)<-[:INTERPRETADA_POR]-(m:Musica)
  WITH DISTINCT m ORDER BY m.id
  SET m._bloqueio = true
  RETURN count(m) AS musicas
}
CALL {
  WITH a
  OPTIONAL MATCH (a)<-[:LANCADO_POR]-(al:Album)
  WITH DISTINCT al ORDER BY al.id
  SET al._bloqueio = true
  RETURN count(al) AS albuns
}
RETURN a.id AS id, musicas, albuns`;

export const DEPENDENTES_SO_DO_ARTISTA = `
MATCH (a:Artista {id: $id})
CALL {
  WITH a
  OPTIONAL MATCH (a)<-[:INTERPRETADA_POR]-(m:Musica)
  WITH DISTINCT a, m
  WHERE m IS NOT NULL AND NOT EXISTS { (m)-[:INTERPRETADA_POR]->(o:Artista) WHERE o <> a }
  RETURN collect(m.titulo) AS musicas
}
CALL {
  WITH a
  OPTIONAL MATCH (a)<-[:LANCADO_POR]-(al:Album)
  WITH DISTINCT a, al
  WHERE al IS NOT NULL AND NOT EXISTS { (al)-[:LANCADO_POR]->(o:Artista) WHERE o <> a }
  RETURN collect(al.titulo) AS albuns
}
RETURN musicas[0..5] AS titulosMusicas, size(musicas) AS totalMusicas, albuns[0..5] AS titulosAlbuns, size(albuns) AS totalAlbuns`;

export const EXCLUIR_ARTISTA = `
MATCH (a:Artista {id: $id})
OPTIONAL MATCH (a)<-[:INTERPRETADA_POR|LANCADO_POR]-(x)
REMOVE x._bloqueio
WITH DISTINCT a
DETACH DELETE a
RETURN count(*) AS removidos`;

export const LISTAR_ALBUNS_ADMIN = `
MATCH (al:Album)
WHERE $busca = '' OR toLower(al.titulo) CONTAINS toLower($busca)
RETURN al {.*, artistas: [(al)-[:LANCADO_POR]->(a:Artista) | {id: a.id, nome: a.nome}],
  faixas: COUNT { (al)-[:CONTEM]->(:Musica) }} AS album
ORDER BY al.titulo
SKIP $pular LIMIT $limite`;
export const CONTAR_ALBUNS = `MATCH (al:Album) WHERE $busca = '' OR toLower(al.titulo) CONTAINS toLower($busca) RETURN count(al) AS total`;
export const GRAVAR_ALBUM = `
MERGE (al:Album {id: $id})
ON CREATE SET al.criadoEm = datetime({timezone: 'America/Manaus'})
SET al.titulo = $titulo, al.ano = toInteger($ano), al.capaUrl = $capaUrl
WITH al
OPTIONAL MATCH (al)-[r:LANCADO_POR]->()
DELETE r
WITH DISTINCT al
UNWIND $artistas AS aid
MATCH (a:Artista {id: aid})
MERGE (al)-[:LANCADO_POR]->(a)
RETURN al {.*} AS album, count(a) AS artistas`;
export const EXCLUIR_ALBUM = `MATCH (al:Album {id: $id}) DETACH DELETE al RETURN count(*) AS removidos`;

export const LISTAR_PRODUTORES = `
MATCH (p:Produtor)
RETURN p {.*, musicas: COUNT { (p)<-[:PRODUZIDA_POR]-(:Musica) }} AS produtor
ORDER BY p.nome`;
export const CRIAR_PRODUTOR = `CREATE (p:Produtor {id: $id, nome: $nome}) RETURN p {.*} AS produtor`;
export const ATUALIZAR_PRODUTOR = `MATCH (p:Produtor {id: $id}) SET p.nome = $nome RETURN p {.*} AS produtor`;
export const EXCLUIR_PRODUTOR = `MATCH (p:Produtor {id: $id}) DETACH DELETE p RETURN count(*) AS removidos`;

export const CRIAR_TAG = `MERGE (t:Tag {nome: $nome}) RETURN t.nome AS nome`;
export const RENOMEAR_TAG = `MATCH (t:Tag {nome: $nome}) SET t.nome = $novoNome RETURN t.nome AS nome`;
export const EXCLUIR_TAG = `MATCH (t:Tag {nome: $nome}) DETACH DELETE t RETURN count(*) AS removidas`;
