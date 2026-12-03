import { MAIOR_DE_IDADE, visivel } from '../neo4j/neo4j.service';
import { cartao } from '../catalogo/consultas';

const AGORA = "datetime({timezone: 'America/Manaus'})";

export const MINHAS_PLAYLISTS = `
MATCH (u:Usuario {id: $usuarioId})-[r:CRIOU|COLABORA_EM]->(p:Playlist)
WITH u, r, p, ${MAIOR_DE_IDADE} AS maior
RETURN p {.id, .nome, .descricao, .colaborativa, criadaEm: toString(p.criadaEm), atualizadaEm: toString(p.atualizadaEm)} AS playlist,
  CASE type(r) WHEN 'CRIOU' THEN 'dono' ELSE 'colaborador' END AS papel,
  COUNT { (p)-[:CONTEM_FAIXA]->(:Musica) } AS faixas,
  COUNT { (:Usuario)-[:COLABORA_EM]->(p) } AS colaboradores,
  [(p)-[:CONTEM_FAIXA]->(m:Musica) WHERE ${visivel()} | coalesce(m.capaUrl, [(al:Album)-[:CONTEM]->(m) | al.capaUrl][0])][0..4] AS capas,
  [(d:Usuario)-[:CRIOU]->(p) | d.nome][0] AS dono
ORDER BY p.atualizadaEm DESC`;

export const CRIAR_PLAYLIST = `
MATCH (u:Usuario {id: $usuarioId})
CREATE (p:Playlist {id: $id, nome: $nome, descricao: $descricao, colaborativa: $colaborativa,
                    criadaEm: ${AGORA}, atualizadaEm: ${AGORA}})
CREATE (u)-[:CRIOU {em: ${AGORA}}]->(p)
RETURN p.id AS id`;

export const PAPEL_NA_PLAYLIST = `
MATCH (u:Usuario {id: $usuarioId}), (p:Playlist {id: $playlistId})
RETURN CASE WHEN EXISTS { (u)-[:CRIOU]->(p) } THEN 'dono'
            WHEN EXISTS { (u)-[:COLABORA_EM]->(p) } THEN 'colaborador' END AS papel,
       u.perfil AS perfil`;

export const DETALHE_PLAYLIST = `
MATCH (u:Usuario {id: $usuarioId}), (p:Playlist {id: $playlistId})
WITH u, p, ${MAIOR_DE_IDADE} AS maior,
  CASE WHEN EXISTS { (u)-[:CRIOU]->(p) } THEN 'dono'
       WHEN EXISTS { (u)-[:COLABORA_EM]->(p) } THEN 'colaborador' END AS papel
WHERE papel IS NOT NULL OR u.perfil = 'ADMIN'
OPTIONAL MATCH (p)-[c:CONTEM_FAIXA]->(m:Musica)
WITH p, papel, maior, c, m, ${cartao()} AS cart,
  COLLECT { MATCH (q:Usuario {id: c.adicionadaPor}) RETURN q.nome } AS quem
ORDER BY c.posicao
WITH p, papel,
  collect(CASE WHEN m IS NOT NULL AND ${visivel()} THEN {musica: cart, posicao: c.posicao,
    adicionadaEm: toString(c.adicionadaEm), adicionadaPor: quem[0]} END) AS faixas,
  count(CASE WHEN m IS NOT NULL AND NOT ${visivel()} THEN 1 END) AS ocultas
RETURN p {.id, .nome, .descricao, .colaborativa, criadaEm: toString(p.criadaEm), atualizadaEm: toString(p.atualizadaEm)} AS playlist,
  papel, faixas, ocultas,
  [(d:Usuario)-[:CRIOU]->(p) | d {.id, .nome}][0] AS dono,
  [(col:Usuario)-[r:COLABORA_EM]->(p) | col {.id, .nome, .email, desde: toString(r.desde)}] AS colaboradores`;

export const Q3_ADICIONAR_FAIXA = `
MATCH (u:Usuario {id: $usuarioId}), (p:Playlist {id: $playlistId}), (m:Musica {id: $musicaId})
WITH u, p, m, ${MAIOR_DE_IDADE} AS maior
WHERE (EXISTS { (u)-[:CRIOU]->(p) } OR EXISTS { (u)-[:COLABORA_EM]->(p) })
  AND ${visivel()}
SET p.atualizadaEm = ${AGORA}
WITH u, p, m
WHERE NOT EXISTS { (p)-[:CONTEM_FAIXA]->(m) }
CALL {
  WITH p
  OPTIONAL MATCH (p)-[c:CONTEM_FAIXA]->()
  RETURN coalesce(max(c.posicao), 0) AS ultima
}
CREATE (p)-[r:CONTEM_FAIXA {chave: p.id + ':' + m.id, posicao: ultima + 1,
                            adicionadaEm: ${AGORA}, adicionadaPor: u.id}]->(m)
RETURN r.posicao AS posicao`;

export const DIAGNOSTICO_Q3 = `
MATCH (u:Usuario {id: $usuarioId})
OPTIONAL MATCH (p:Playlist {id: $playlistId})
OPTIONAL MATCH (m:Musica {id: $musicaId})
RETURN p IS NOT NULL AS playlistExiste, m IS NOT NULL AS musicaExiste,
  (p IS NOT NULL AND (EXISTS { (u)-[:CRIOU]->(p) } OR EXISTS { (u)-[:COLABORA_EM]->(p) })) AS temPermissao,
  (m IS NOT NULL AND (${MAIOR_DE_IDADE} OR coalesce(m.explicito, false) = false)) AS visivel,
  (p IS NOT NULL AND m IS NOT NULL AND EXISTS { (p)-[:CONTEM_FAIXA]->(m) }) AS jaContem`;

export const REMOVER_FAIXA = `
MATCH (p:Playlist {id: $playlistId})
SET p.atualizadaEm = ${AGORA}
WITH p
MATCH (p)-[c:CONTEM_FAIXA]->(:Musica {id: $musicaId})
DELETE c
RETURN count(*) AS removidas`;

export const REORDENAR_FAIXAS = `
MATCH (p:Playlist {id: $playlistId})
SET p.atualizadaEm = ${AGORA}
WITH p
UNWIND range(0, size($musicaIds) - 1) AS i
MATCH (p)-[c:CONTEM_FAIXA]->(:Musica {id: $musicaIds[i]})
SET c.posicao = i + 1
RETURN count(c) AS reordenadas`;

export const ATUALIZAR_PLAYLIST = `
MATCH (:Usuario {id: $usuarioId})-[:CRIOU]->(p:Playlist {id: $playlistId})
SET p.nome = $nome, p.descricao = $descricao, p.colaborativa = $colaborativa, p.atualizadaEm = ${AGORA}
WITH p
OPTIONAL MATCH (:Usuario)-[r:COLABORA_EM]->(p)
WHERE NOT $colaborativa
DELETE r
RETURN DISTINCT p.id AS id`;

export const EXCLUIR_PLAYLIST = `
MATCH (:Usuario {id: $usuarioId})-[:CRIOU]->(p:Playlist {id: $playlistId})
DETACH DELETE p
RETURN count(*) AS removidas`;

export const CONVIDAR_COLABORADOR = `
MATCH (dono:Usuario {id: $usuarioId})-[:CRIOU]->(p:Playlist {id: $playlistId})
MATCH (c:Usuario {email: $email})
WHERE c <> dono
MERGE (c)-[r:COLABORA_EM]->(p) ON CREATE SET r.desde = ${AGORA}
SET p.colaborativa = true, p.atualizadaEm = ${AGORA}
RETURN c {.id, .nome, .email} AS colaborador`;

export const USUARIO_POR_EMAIL = `MATCH (c:Usuario {email: $email}) RETURN c.id AS id`;

export const REMOVER_COLABORADOR = `
MATCH (c:Usuario {id: $colaboradorId})-[r:COLABORA_EM]->(p:Playlist {id: $playlistId})
DELETE r
SET p.atualizadaEm = ${AGORA}
RETURN count(*) AS removidos`;
