:params {usuarioId: 'COLE-O-ID-DO-USUARIO', musicaId: 'COLE-O-ID-DA-MUSICA', playlistId: 'COLE-O-ID-DA-PLAYLIST', limite: 50, dias: 30, artistaId: null}

MATCH (u:Usuario {id: $usuarioId})-[o:OUVIU]->(m:Musica)
WITH u, o, m, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
WHERE (maior OR coalesce(m.explicito, false) = false)
RETURN m {.id, .titulo, .duracaoSeg, .explicito, .capaUrl, .previa, .fonte,
  artistas: [(m)-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, papel: r.papel, ordem: r.ordem}],
  album: [(al:Album)-[:CONTEM]->(m) | al {.id, .titulo, .capaUrl}][0]} AS musica, toString(o.em) AS em, o.segundos AS segundos, o.origem AS origem
ORDER BY o.em DESC
LIMIT $limite;

MATCH (u:Usuario {id: $usuarioId}), (x:Musica {id: $musicaId})
WITH u, x, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
WHERE (maior OR coalesce(x.explicito, false) = false)
MATCH (x)<-[:ESCUTA]-(outro:Usuario)-[e:ESCUTA]->(rec:Musica)
WHERE outro <> u AND rec <> x
  AND NOT EXISTS { (u)-[:ESCUTA]->(rec) }
  AND (maior OR coalesce(rec.explicito, false) = false)
WITH rec, count(DISTINCT outro) AS ouvintesEmComum, sum(e.total) AS forca
RETURN rec {.id, .titulo, .duracaoSeg, .explicito, .capaUrl, .previa, .fonte,
  artistas: [(rec)-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, papel: r.papel, ordem: r.ordem}],
  album: [(al:Album)-[:CONTEM]->(rec) | al {.id, .titulo, .capaUrl}][0]} AS musica, ouvintesEmComum, forca
ORDER BY ouvintesEmComum DESC, forca DESC
LIMIT 12;

MATCH (u:Usuario {id: $usuarioId}), (p:Playlist {id: $playlistId}), (m:Musica {id: $musicaId})
WITH u, p, m, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
WHERE (EXISTS { (u)-[:CRIOU]->(p) } OR EXISTS { (u)-[:COLABORA_EM]->(p) })
  AND (maior OR coalesce(m.explicito, false) = false)
SET p.atualizadaEm = datetime({timezone: 'America/Manaus'})
WITH u, p, m
WHERE NOT EXISTS { (p)-[:CONTEM_FAIXA]->(m) }
CALL {
  WITH p
  OPTIONAL MATCH (p)-[c:CONTEM_FAIXA]->()
  RETURN coalesce(max(c.posicao), 0) AS ultima
}
CREATE (p)-[r:CONTEM_FAIXA {chave: p.id + ':' + m.id, posicao: ultima + 1,
                            adicionadaEm: datetime({timezone: 'America/Manaus'}), adicionadaPor: u.id}]->(m)
RETURN r.posicao AS posicao;

MATCH (s:EstatisticaDiaria)
USING INDEX s:EstatisticaDiaria(data)
WHERE s.data >= date({timezone: 'America/Manaus'}) - duration({days: $dias - 1})
MATCH (a:Artista)-[:TEM_ESTATISTICA]->(s)
WHERE $artistaId IS NULL OR a.id = $artistaId
RETURN a.id AS artistaId, a.nome AS artista, toString(s.data) AS data, s.reproducoes AS reproducoes
ORDER BY data, artista;

MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
WITH u, m, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
WHERE (maior OR coalesce(m.explicito, false) = false)
RETURN m {.*} AS musica,
  [(al:Album)-[c:CONTEM]->(m) | al {.id, .titulo, .ano, .capaUrl, faixa: c.faixa}][0] AS album,
  [(m)-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, .pais, .imagemUrl, papel: r.papel, ordem: r.ordem}] AS artistas,
  [(m)-[:PRODUZIDA_POR]->(p:Produtor) | p {.id, .nome}] AS produtores,
  [(m)-[:TEM_TAG]->(t:Tag) | t.nome] AS tags,
  EXISTS { (u)-[:CURTIU]->(m) } AS curtida,
  [(u)-[e:ESCUTA]->(m) | e.total][0] AS minhasReproducoes,
  COUNT { (m)<-[:ESCUTA]-(:Usuario) } AS ouvintes;
