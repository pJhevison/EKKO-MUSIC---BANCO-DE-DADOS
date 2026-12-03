import { MAIOR_DE_IDADE, visivel } from '../neo4j/neo4j.service';
import { cartao } from '../catalogo/consultas';

export const Q2_TAMBEM_OUVIRAM = `
MATCH (u:Usuario {id: $usuarioId}), (x:Musica {id: $musicaId})
WITH u, x, ${MAIOR_DE_IDADE} AS maior
WHERE ${visivel('x')}
MATCH (x)<-[:ESCUTA]-(outro:Usuario)-[e:ESCUTA]->(rec:Musica)
WHERE outro <> u AND rec <> x
  AND NOT EXISTS { (u)-[:ESCUTA]->(rec) }
  AND ${visivel('rec')}
WITH rec, count(DISTINCT outro) AS ouvintesEmComum, sum(e.total) AS forca
RETURN ${cartao('rec')} AS musica, ouvintesEmComum, forca
ORDER BY ouvintesEmComum DESC, forca DESC
LIMIT $limite`;

export const ULTIMA_OUVIDA = `
MATCH (u:Usuario {id: $usuarioId})-[e:ESCUTA]->(m:Musica)
WITH u, e, m, ${MAIOR_DE_IDADE} AS maior
WHERE ${visivel()}
RETURN m.id AS id, m.titulo AS titulo
ORDER BY e.ultima DESC
LIMIT 1`;

export const PARA_VOCE = `
MATCH (u:Usuario {id: $usuarioId})
WITH u, ${MAIOR_DE_IDADE} AS maior
MATCH (u)-[s:ESCUTA]->(semente:Musica)
WITH u, maior, semente, s ORDER BY s.total DESC, s.ultima DESC LIMIT 10
MATCH (semente)<-[:ESCUTA]-(outro:Usuario)-[e:ESCUTA]->(rec:Musica)
WHERE outro <> u AND NOT EXISTS { (u)-[:ESCUTA]->(rec) } AND ${visivel('rec')}
WITH rec, count(DISTINCT outro) AS ouvintesEmComum, sum(e.total) AS forca, collect(DISTINCT CASE WHEN ${visivel('semente')} THEN semente.titulo END)[0..2] AS porque
RETURN ${cartao('rec')} AS musica, ouvintesEmComum, forca, porque
ORDER BY ouvintesEmComum DESC, forca DESC
LIMIT $limite`;

export const POR_GENERO = `
MATCH (u:Usuario {id: $usuarioId})
WITH u, ${MAIOR_DE_IDADE} AS maior
MATCH (u)-[:CURTIU|ESCUTA]->(:Musica)-[:TEM_TAG]->(t:Tag)<-[:TEM_TAG]-(rec:Musica)
WHERE NOT EXISTS { (u)-[:ESCUTA]->(rec) } AND NOT EXISTS { (u)-[:CURTIU]->(rec) } AND ${visivel('rec')}
WITH rec, count(*) AS afinidade, collect(DISTINCT t.nome)[0..2] AS tags
RETURN ${cartao('rec')} AS musica, afinidade, tags
ORDER BY afinidade DESC, musica.titulo
LIMIT $limite`;

export const DE_ARTISTAS_SEGUIDOS = `
MATCH (u:Usuario {id: $usuarioId})
WITH u, ${MAIOR_DE_IDADE} AS maior
MATCH (u)-[:SEGUE]->(a:Artista)<-[:INTERPRETADA_POR]-(rec:Musica)
WHERE NOT EXISTS { (u)-[:ESCUTA]->(rec) } AND ${visivel('rec')}
RETURN ${cartao('rec')} AS musica, a.nome AS artista
LIMIT $limite`;

export const CONSTELACAO_MUSICAS = `
MATCH (u:Usuario {id: $usuarioId})-[e:ESCUTA]->(m:Musica)
WITH u, e, m, ${MAIOR_DE_IDADE} AS maior
WHERE ${visivel()}
WITH m, e ORDER BY e.total DESC LIMIT 14
RETURN m.id AS id, m.titulo AS titulo, e.total AS total,
  coalesce(m.capaUrl, [(al:Album)-[:CONTEM]->(m) | al.capaUrl][0]) AS capa,
  [(m)-[:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome}] AS artistas,
  [(m)-[:TEM_TAG]->(t:Tag) | t.nome] AS tags`;

export const CONSTELACAO_PLAYLISTS = `
MATCH (u:Usuario {id: $usuarioId})-[:CRIOU|COLABORA_EM]->(p:Playlist)
RETURN p.id AS id, p.nome AS nome, [(p)-[:CONTEM_FAIXA]->(m:Musica) WHERE m.id IN $ids | m.id] AS musicas
LIMIT 6`;

export const CONSTELACAO_VIZINHOS = `
MATCH (u:Usuario {id: $usuarioId})-[:ESCUTA]->(m:Musica)<-[:ESCUTA]-(o:Usuario)
WHERE m.id IN $ids AND o <> u
WITH o, collect(DISTINCT m.id) AS comuns
ORDER BY size(comuns) DESC LIMIT 6
RETURN o.id AS id, comuns`;

export const CONSTELACAO_RECOMENDADAS = `
UNWIND $vizinhos AS vid
MATCH (o:Usuario {id: vid})-[:ESCUTA]->(rec:Musica)
WHERE rec.id IN $recs
RETURN vid AS vizinho, collect(rec.id) AS recs`;
