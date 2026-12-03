MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
SET u.ultimaAtividadeEm = datetime({timezone: 'America/Manaus'})
RETURN m.duracaoSeg AS duracao, coalesce(m.previa, false) AS previa,
       coalesce(m.explicito, false) AS explicito, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior;

MATCH ()-[o:OUVIU {id: $eventoId}]->() RETURN o.id AS id;

MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
CREATE (u)-[:OUVIU {id: $eventoId, em: datetime({timezone: 'America/Manaus'}), segundos: toInteger($segundos)}]->(m)
MERGE (u)-[e:ESCUTA {chave: $chave}]->(m)
  ON CREATE SET e.total = 0, e.primeira = datetime({timezone: 'America/Manaus'})
SET e.total = e.total + 1, e.ultima = datetime({timezone: 'America/Manaus'})
WITH m, e
MATCH (m)-[:INTERPRETADA_POR]->(a:Artista)
MERGE (s:EstatisticaDiaria {chave: a.id + ':' + toString(date({timezone: 'America/Manaus'}))})
  ON CREATE SET s.data = date({timezone: 'America/Manaus'}), s.reproducoes = 0
SET s._bloqueio = true
MERGE (a)-[:TEM_ESTATISTICA]->(s)
SET s.reproducoes = s.reproducoes + 1
REMOVE s._bloqueio
RETURN e.total AS totalDoPar, count(s) AS artistasAtualizados;

MERGE (m:Musica {id: $id})
ON CREATE SET m.criadoEm = datetime({timezone: 'America/Manaus'})
SET m += $propriedades, m.duracaoSeg = toInteger($duracaoSeg), m.atualizadoEm = datetime({timezone: 'America/Manaus'})
RETURN m.id AS id;

MATCH (m:Musica {id: $id})
OPTIONAL MATCH (m)-[r:INTERPRETADA_POR|PRODUZIDA_POR|TEM_TAG]->()
DELETE r
WITH DISTINCT m
OPTIONAL MATCH (:Album)-[c:CONTEM]->(m)
DELETE c
RETURN count(*) AS ok;

MATCH (m:Musica {id: $id})
UNWIND $artistas AS x
MATCH (a:Artista {id: x.id})
CREATE (m)-[:INTERPRETADA_POR {papel: x.papel, ordem: toInteger(x.ordem)}]->(a)
RETURN count(*) AS n;

MATCH (m:Musica {id: $id})
UNWIND $produtores AS pid
MATCH (p:Produtor {id: pid})
CREATE (m)-[:PRODUZIDA_POR]->(p)
RETURN count(*) AS n;

MATCH (m:Musica {id: $id})
UNWIND $tags AS nome
MERGE (t:Tag {nome: nome})
MERGE (m)-[:TEM_TAG]->(t)
RETURN count(*) AS n;

MATCH (m:Musica {id: $id}), (al:Album {id: $albumId})
CREATE (al)-[:CONTEM {faixa: toInteger($faixa)}]->(m)
RETURN count(*) AS n;

MATCH (m:Musica {id: $id})
RETURN COUNT { (m)-[:INTERPRETADA_POR]->(:Artista) } AS artistas, m.duracaoSeg AS duracao;

MATCH (m:Musica {id: $musicaId})
SET m += $metadados
RETURN m {.*} AS musica;

MATCH (m:Musica {id: $musicaId}) DETACH DELETE m RETURN count(*) AS removidas;

MATCH (u:Usuario {id: $usuarioId})
CREATE (p:Playlist {id: $id, nome: $nome, descricao: $descricao, colaborativa: $colaborativa,
                    criadaEm: datetime({timezone: 'America/Manaus'}), atualizadaEm: datetime({timezone: 'America/Manaus'})})
CREATE (u)-[:CRIOU {em: datetime({timezone: 'America/Manaus'})}]->(p)
RETURN p.id AS id;

MATCH (dono:Usuario {id: $usuarioId})-[:CRIOU]->(p:Playlist {id: $playlistId})
MATCH (c:Usuario {email: $email})
WHERE c <> dono
MERGE (c)-[r:COLABORA_EM]->(p) ON CREATE SET r.desde = datetime({timezone: 'America/Manaus'})
SET p.colaborativa = true, p.atualizadaEm = datetime({timezone: 'America/Manaus'})
RETURN c {.id, .nome, .email} AS colaborador;

MATCH (p:Playlist {id: $playlistId})
SET p.atualizadaEm = datetime({timezone: 'America/Manaus'})
WITH p
MATCH (p)-[c:CONTEM_FAIXA]->(:Musica {id: $musicaId})
DELETE c
RETURN count(*) AS removidas;

MATCH (:Usuario {id: $usuarioId})-[:CRIOU]->(p:Playlist {id: $playlistId})
DETACH DELETE p
RETURN count(*) AS removidas;

MATCH (u:Usuario {id: $usuarioId})
WITH u, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
MATCH (u)-[s:ESCUTA]->(semente:Musica)
WITH u, maior, semente, s ORDER BY s.total DESC, s.ultima DESC LIMIT 10
MATCH (semente)<-[:ESCUTA]-(outro:Usuario)-[e:ESCUTA]->(rec:Musica)
WHERE outro <> u AND NOT EXISTS { (u)-[:ESCUTA]->(rec) } AND (maior OR coalesce(rec.explicito, false) = false)
WITH rec, count(DISTINCT outro) AS ouvintesEmComum, sum(e.total) AS forca, collect(DISTINCT semente.titulo)[0..2] AS porque
RETURN rec {.id, .titulo, .duracaoSeg, .explicito, .capaUrl, .previa, .fonte,
  artistas: [(rec)-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, papel: r.papel, ordem: r.ordem}],
  album: [(al:Album)-[:CONTEM]->(rec) | al {.id, .titulo, .capaUrl}][0]} AS musica, ouvintesEmComum, forca, porque
ORDER BY ouvintesEmComum DESC, forca DESC
LIMIT $limite;

MATCH (u:Usuario {id: $usuarioId}) WITH u, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
CALL db.index.fulltext.queryNodes('catalogo_busca', $termo, {limit: 80}) YIELD node, score
WITH maior, node, score
WHERE NOT node:Musica OR (maior OR coalesce(node.explicito, false) = false)
WITH collect(CASE WHEN node:Musica THEN node {.id, .titulo, .duracaoSeg, .explicito, .capaUrl, .previa, .fonte,
  artistas: [(node)-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, papel: r.papel, ordem: r.ordem}],
  album: [(al:Album)-[:CONTEM]->(node) | al {.id, .titulo, .capaUrl}][0]} END)[0..$limite] AS musicas,
     collect(CASE WHEN node:Artista THEN node {.id, .nome, .imagemUrl, .pais} END)[0..12] AS artistas,
     collect(CASE WHEN node:Album THEN node {.id, .titulo, .ano, .capaUrl,
        artistas: [(node)-[:LANCADO_POR]->(a:Artista) | a.nome]} END)[0..12] AS albuns
RETURN musicas, artistas, albuns;

MATCH (a:Artista {id: $artistaId})<-[:INTERPRETADA_POR]-(:Musica)<-[:ESCUTA]-(u:Usuario)-[:ESCUTA]->(:Musica)-[:INTERPRETADA_POR]->(b:Artista)
WHERE b <> a
WITH b, count(DISTINCT u) AS ouvintesEmComum
RETURN b {.id, .nome, .imagemUrl} AS artista, ouvintesEmComum
ORDER BY ouvintesEmComum DESC
LIMIT 8;

MATCH ()-[e:ESCUTA]->() CALL { WITH e DELETE e } IN TRANSACTIONS OF 10000 ROWS;

MATCH (u:Usuario)-[o:OUVIU]->(m:Musica)
WITH u, m, count(o) AS total, min(o.em) AS primeira, max(o.em) AS ultima
CALL { WITH u, m, total, primeira, ultima
  CREATE (u)-[:ESCUTA {chave: u.id + ':' + m.id, total: total, primeira: primeira, ultima: ultima}]->(m)
} IN TRANSACTIONS OF 5000 ROWS;

MATCH (s:EstatisticaDiaria) CALL { WITH s DETACH DELETE s } IN TRANSACTIONS OF 5000 ROWS;

MATCH (:Usuario)-[o:OUVIU]->(m:Musica)-[:INTERPRETADA_POR]->(a:Artista)
WITH a, date(o.em) AS dia, count(*) AS n
CALL { WITH a, dia, n
  MERGE (s:EstatisticaDiaria {chave: a.id + ':' + toString(dia)})
  SET s.data = dia, s.reproducoes = n
  MERGE (a)-[:TEM_ESTATISTICA]->(s)
} IN TRANSACTIONS OF 2000 ROWS;
