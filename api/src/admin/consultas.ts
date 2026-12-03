export const CRIAR_USUARIOS_EM_LOTE = `
UNWIND $usuarios AS x
CREATE (u:Usuario {id: x.id, nome: x.nome, email: x.email, senhaHash: $senhaHash,
  dataNascimento: date(x.nascimento), perfil: 'USUARIO',
  criadoEm: datetime({timezone: 'America/Manaus'}), ultimaAtividadeEm: datetime({timezone: 'America/Manaus'})})
SET u += x.marcas
RETURN count(u) AS criados`;

export const MUSICAS_COMPLETAS = `
MATCH (m:Musica)
WHERE coalesce(m.previa, false) = false AND m.duracaoSeg >= 30
RETURN m.id AS id, m.duracaoSeg AS duracao, coalesce(m.explicito, false) AS explicito,
  [(m)-[:TEM_TAG]->(t:Tag) | t.nome] AS tags`;

export const CRIAR_OUVIU_EM_LOTE = `
UNWIND $eventos AS e
MATCH (u:Usuario {id: e.u}), (m:Musica {id: e.m})
CREATE (u)-[:OUVIU {id: e.id, em: datetime(e.em), segundos: toInteger(e.s), origem: $origem}]->(m)
RETURN count(*) AS criados`;

export const RECALCULO = {
  apagarEscuta: `MATCH ()-[e:ESCUTA]->() CALL { WITH e DELETE e } IN TRANSACTIONS OF 10000 ROWS`,
  recriarEscuta: `
MATCH (u:Usuario)-[o:OUVIU]->(m:Musica)
WITH u, m, count(o) AS total, min(o.em) AS primeira, max(o.em) AS ultima
CALL { WITH u, m, total, primeira, ultima
  CREATE (u)-[:ESCUTA {chave: u.id + ':' + m.id, total: total, primeira: primeira, ultima: ultima}]->(m)
} IN TRANSACTIONS OF 5000 ROWS`,
  apagarEstatisticas: `MATCH (s:EstatisticaDiaria) CALL { WITH s DETACH DELETE s } IN TRANSACTIONS OF 5000 ROWS`,
  recriarEstatisticas: `
MATCH (:Usuario)-[o:OUVIU]->(m:Musica)-[:INTERPRETADA_POR]->(a:Artista)
WITH a, date(o.em) AS dia, count(*) AS n
CALL { WITH a, dia, n
  MERGE (s:EstatisticaDiaria {chave: a.id + ':' + toString(dia)})
  SET s.data = dia, s.reproducoes = n
  MERGE (a)-[:TEM_ESTATISTICA]->(s)
} IN TRANSACTIONS OF 2000 ROWS`,
};

export const REMOVER_USUARIOS_MARCADOS = `
MATCH (u:Usuario) WHERE u[$marca] = true
CALL { WITH u
  OPTIONAL MATCH (u)-[:CRIOU]->(p:Playlist)
  DETACH DELETE p
  WITH DISTINCT u
  DETACH DELETE u
} IN TRANSACTIONS OF 200 ROWS`;

export const REMOVER_OUVIU_POR_ORIGEM = `
MATCH ()-[o:OUVIU {origem: $origem}]->()
CALL { WITH o DELETE o } IN TRANSACTIONS OF 10000 ROWS`;

export const CONTAR_MARCADOS = `
CALL { MATCH (u:Usuario) WHERE u.demo = true RETURN count(u) AS usuariosDemo }
CALL { MATCH (u:Usuario) WHERE u.carga = true RETURN count(u) AS usuariosCarga }
CALL { MATCH ()-[o:OUVIU]->() WHERE o.origem = 'demo' RETURN count(o) AS ouviuDemo }
CALL { MATCH ()-[o:OUVIU]->() WHERE o.origem = 'carga' RETURN count(o) AS ouviuCarga }
RETURN usuariosDemo, usuariosCarga, ouviuDemo, ouviuCarga`;

export const PARAMETROS_DE_EXEMPLO = `
CALL { OPTIONAL MATCH (u:Usuario {email: 'ouvinte@ekko.com'}) RETURN u.id AS usuarioId }
CALL { OPTIONAL MATCH (m:Musica)<-[e:ESCUTA]-() WITH m, sum(e.total) AS t ORDER BY t DESC LIMIT 1 RETURN m.id AS musicaPopular }
CALL { OPTIONAL MATCH (:Usuario {email: 'ouvinte@ekko.com'})-[:CRIOU]->(p:Playlist) RETURN p.id AS playlistId LIMIT 1 }
CALL { WITH playlistId OPTIONAL MATCH (m:Musica) WHERE coalesce(m.explicito, false) = false
       AND NOT EXISTS { (:Playlist {id: playlistId})-[:CONTEM_FAIXA]->(m) } RETURN m.id AS musicaFora LIMIT 1 }
RETURN usuarioId, musicaPopular, playlistId, musicaFora`;
