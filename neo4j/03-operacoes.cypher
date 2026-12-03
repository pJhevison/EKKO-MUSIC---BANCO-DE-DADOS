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
WITH DISTINCT e, a
ORDER BY a.id
MERGE (s:EstatisticaDiaria {chave: a.id + ':' + toString(date({timezone: 'America/Manaus'}))})
  ON CREATE SET s.data = date({timezone: 'America/Manaus'}), s.reproducoes = 0
SET s._bloqueio = true
MERGE (a)-[:TEM_ESTATISTICA]->(s)
SET s.reproducoes = s.reproducoes + 1
REMOVE s._bloqueio
RETURN e.total AS totalDoPar, count(s) AS artistasAtualizados;

MATCH (a:Artista) WHERE a.id IN $ids
WITH a ORDER BY a.id
SET a._bloqueio = true
REMOVE a._bloqueio
RETURN count(DISTINCT a) AS n;

MATCH (p:Produtor) WHERE p.id IN $ids
WITH p ORDER BY p.id
SET p._bloqueio = true
REMOVE p._bloqueio
RETURN count(DISTINCT p) AS n;

MATCH (al:Album {id: $albumId})
SET al._bloqueio = true
REMOVE al._bloqueio
RETURN al.id AS id;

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
MERGE (m)-[r:INTERPRETADA_POR]->(a)
  ON CREATE SET r.papel = x.papel, r.ordem = toInteger(x.ordem)
RETURN count(DISTINCT a) AS n;

MATCH (m:Musica {id: $id})
UNWIND $produtores AS pid
MATCH (p:Produtor {id: pid})
MERGE (m)-[:PRODUZIDA_POR]->(p)
RETURN count(DISTINCT p) AS n;

MATCH (m:Musica {id: $id})
UNWIND $tags AS nome
MERGE (t:Tag {nome: nome})
MERGE (m)-[:TEM_TAG]->(t)
RETURN count(*) AS n;

MATCH (m:Musica {id: $id}), (al:Album {id: $albumId})
CREATE (al)-[:CONTEM {faixa: toInteger($faixa)}]->(m)
RETURN count(*) AS n;

MATCH (m:Musica {id: $id})
RETURN size(COLLECT { MATCH (m)-[:INTERPRETADA_POR]->(a:Artista) RETURN DISTINCT a.id }) AS artistas, m.duracaoSeg AS duracao;

MATCH (m:Musica {id: $musicaId})
SET m += $metadados
RETURN m {.*} AS musica;

MATCH (m:Musica {id: $musicaId}) WITH m, m.canvas AS canvas DETACH DELETE m RETURN count(*) AS removidas, collect(canvas)[0] AS canvas;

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
RETURN al {.*} AS album, count(a) AS artistas;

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
RETURN a.id AS id, musicas, albuns;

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
RETURN musicas[0..5] AS titulosMusicas, size(musicas) AS totalMusicas, albuns[0..5] AS titulosAlbuns, size(albuns) AS totalAlbuns;

MATCH (a:Artista {id: $id})
OPTIONAL MATCH (a)<-[:INTERPRETADA_POR|LANCADO_POR]-(x)
REMOVE x._bloqueio
WITH DISTINCT a
DETACH DELETE a
RETURN count(*) AS removidos;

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
WITH rec, count(DISTINCT outro) AS ouvintesEmComum, sum(e.total) AS forca, collect(DISTINCT CASE WHEN (maior OR coalesce(semente.explicito, false) = false) THEN semente.titulo END)[0..2] AS porque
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

MATCH (u:Usuario)
CALL {
  WITH u
  SET u._recalculo = true
  WITH u
  CALL {
    WITH u
    MATCH (u)-[o:OUVIU]->(m:Musica)
    WITH u, m, count(DISTINCT o) AS total, min(o.em) AS primeira, max(o.em) AS ultima
    MERGE (u)-[e:ESCUTA {chave: u.id + ':' + m.id}]->(m)
    SET e.total = total, e.primeira = primeira, e.ultima = ultima
    RETURN count(*) AS gravados
  }
  CALL {
    WITH u
    MATCH (u)-[e:ESCUTA]->(m:Musica)
    WHERE NOT EXISTS { (u)-[:OUVIU]->(m) }
    DELETE e
    RETURN count(*) AS removidos
  }
  REMOVE u._recalculo
} IN TRANSACTIONS OF 50 ROWS;

MATCH (a:Artista)
CALL {
  WITH a
  CALL {
    WITH a
    MATCH (a)<-[:INTERPRETADA_POR]-(:Musica)<-[o:OUVIU]-(:Usuario)
    RETURN DISTINCT date(o.em) AS dia
    UNION
    WITH a
    MATCH (a)-[:TEM_ESTATISTICA]->(s:EstatisticaDiaria)
    RETURN s.data AS dia
  }
  WITH a, dia
  ORDER BY dia
  MERGE (s:EstatisticaDiaria {chave: a.id + ':' + toString(dia)})
    ON CREATE SET s.data = dia, s.reproducoes = 0
  SET s._bloqueio = true
  MERGE (a)-[:TEM_ESTATISTICA]->(s)
  WITH a, collect(s) AS travadas
  CALL {
    WITH a
    MATCH (a)<-[:INTERPRETADA_POR]-(:Musica)<-[o:OUVIU]-(:Usuario)
    WITH DISTINCT o
    WITH date(o.em) AS dia, count(o) AS n
    RETURN collect({dia: dia, n: n}) AS contagens
  }
  UNWIND travadas AS s
  WITH s, coalesce([c IN contagens WHERE c.dia = s.data | c.n][0], 0) AS n
  SET s.reproducoes = n
  REMOVE s._bloqueio
  WITH s, n
  WHERE n = 0 AND s.data < date({timezone: 'America/Manaus'})
  DETACH DELETE s
} IN TRANSACTIONS OF 20 ROWS;

MATCH (s:EstatisticaDiaria)
WHERE NOT EXISTS { (:Artista)-[:TEM_ESTATISTICA]->(s) }
CALL { WITH s DETACH DELETE s } IN TRANSACTIONS OF 5000 ROWS;
