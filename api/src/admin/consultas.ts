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
  escuta: `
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
} IN TRANSACTIONS OF 50 ROWS`,
  estatisticas: `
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
} IN TRANSACTIONS OF 20 ROWS`,
  estatisticasOrfas: `
MATCH (s:EstatisticaDiaria)
WHERE NOT EXISTS { (:Artista)-[:TEM_ESTATISTICA]->(s) }
CALL { WITH s DETACH DELETE s } IN TRANSACTIONS OF 5000 ROWS`,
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

export const CONFERIR_CARGA = `
MATCH (u:Usuario {cargaLote: $lote})
CALL {
  WITH u
  OPTIONAL MATCH (u)-[e:ESCUTA]->(:Musica)
  RETURN coalesce(sum(e.total), 0) AS escuta
}
WITH u, escuta, COUNT { (u)-[o:OUVIU]->(:Musica) WHERE o.origem = 'carga' } AS ouviu
RETURN count(u) AS usuarios, sum(ouviu) AS reproducoes, sum(escuta) AS escutaSomada`;

export const PARAMETROS_DE_EXEMPLO = `
CALL { OPTIONAL MATCH (u:Usuario {email: 'ouvinte@ekko.com'}) RETURN u.id AS usuarioId }
CALL { OPTIONAL MATCH (m:Musica)<-[e:ESCUTA]-() WITH m, sum(e.total) AS t ORDER BY t DESC LIMIT 1 RETURN m.id AS musicaPopular }
CALL { OPTIONAL MATCH (:Usuario {email: 'ouvinte@ekko.com'})-[:CRIOU]->(p:Playlist) RETURN p.id AS playlistId LIMIT 1 }
CALL { WITH playlistId OPTIONAL MATCH (m:Musica) WHERE coalesce(m.explicito, false) = false
       AND NOT EXISTS { (:Playlist {id: playlistId})-[:CONTEM_FAIXA]->(m) } RETURN m.id AS musicaFora LIMIT 1 }
RETURN usuarioId, musicaPopular, playlistId, musicaFora`;
