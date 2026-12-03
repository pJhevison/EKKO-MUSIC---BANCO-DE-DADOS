import { MAIOR_DE_IDADE, visivel } from '../neo4j/neo4j.service';
import { cartao } from '../catalogo/consultas';

const AGORA = "datetime({timezone: 'America/Manaus'})";
const HOJE = "date({timezone: 'America/Manaus'})";

export const INICIAR_REGISTRO = `
MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
SET u.ultimaAtividadeEm = ${AGORA}
RETURN m.duracaoSeg AS duracao, coalesce(m.previa, false) AS previa,
       coalesce(m.explicito, false) AS explicito, ${MAIOR_DE_IDADE} AS maior`;

export const EVENTO_JA_REGISTRADO = `MATCH ()-[o:OUVIU {id: $eventoId}]->() RETURN o.id AS id`;

export const REGISTRAR_REPRODUCAO = `
MATCH (u:Usuario {id: $usuarioId}), (m:Musica {id: $musicaId})
CREATE (u)-[:OUVIU {id: $eventoId, em: ${AGORA}, segundos: toInteger($segundos)}]->(m)
MERGE (u)-[e:ESCUTA {chave: $chave}]->(m)
  ON CREATE SET e.total = 0, e.primeira = ${AGORA}
SET e.total = e.total + 1, e.ultima = ${AGORA}
WITH m, e
MATCH (m)-[:INTERPRETADA_POR]->(a:Artista)
WITH DISTINCT e, a
ORDER BY a.id
MERGE (s:EstatisticaDiaria {chave: a.id + ':' + toString(${HOJE})})
  ON CREATE SET s.data = ${HOJE}, s.reproducoes = 0
SET s._bloqueio = true
MERGE (a)-[:TEM_ESTATISTICA]->(s)
SET s.reproducoes = s.reproducoes + 1
REMOVE s._bloqueio
RETURN e.total AS totalDoPar, count(s) AS artistasAtualizados`;

export const Q1_HISTORICO = `
MATCH (u:Usuario {id: $usuarioId})-[o:OUVIU]->(m:Musica)
WITH u, o, m, ${MAIOR_DE_IDADE} AS maior
WHERE ${visivel()}
RETURN ${cartao()} AS musica, toString(o.em) AS em, o.segundos AS segundos, o.origem AS origem
ORDER BY o.em DESC
LIMIT $limite`;

export const MAIS_OUVIDAS_DO_USUARIO = `
MATCH (u:Usuario {id: $usuarioId})-[e:ESCUTA]->(m:Musica)
WITH u, e, m, ${MAIOR_DE_IDADE} AS maior
WHERE ${visivel()}
RETURN ${cartao()} AS musica, e.total AS total, toString(e.ultima) AS ultima
ORDER BY e.total DESC, e.ultima DESC
LIMIT $limite`;

export const Q4_ESTATISTICAS_ARTISTAS = `
MATCH (s:EstatisticaDiaria)
USING INDEX s:EstatisticaDiaria(data)
WHERE s.data >= ${HOJE} - duration({days: $dias - 1})
MATCH (a:Artista)-[:TEM_ESTATISTICA]->(s)
WHERE $artistaId IS NULL OR a.id = $artistaId
RETURN a.id AS artistaId, a.nome AS artista, toString(s.data) AS data, s.reproducoes AS reproducoes
ORDER BY data, artista`;

export const CONTAGENS = `
CALL { MATCH (n:Usuario) RETURN count(n) AS usuarios }
CALL { MATCH (n:Musica) RETURN count(n) AS musicas }
CALL { MATCH (n:Artista) RETURN count(n) AS artistas }
CALL { MATCH (n:Album) RETURN count(n) AS albuns }
CALL { MATCH (n:Playlist) RETURN count(n) AS playlists }
CALL { MATCH (n:Produtor) RETURN count(n) AS produtores }
CALL { MATCH (n:Tag) RETURN count(n) AS tags }
CALL { MATCH (n:EstatisticaDiaria) RETURN count(n) AS estatisticas }
CALL { MATCH ()-[r:OUVIU]->() RETURN count(r) AS reproducoes }
CALL { MATCH ()-[r:ESCUTA]->() RETURN count(r) AS paresEscuta }
CALL { MATCH ()-[r:CONTEM_FAIXA]->() RETURN count(r) AS faixasEmPlaylists }
CALL { MATCH ()-[r:COLABORA_EM]->() RETURN count(r) AS colaboracoes }
CALL { MATCH ()-[r]->() RETURN count(r) AS relacionamentos }
CALL { MATCH (n) RETURN count(n) AS nos }
RETURN usuarios, musicas, artistas, albuns, playlists, produtores, tags, estatisticas,
       reproducoes, paresEscuta, faixasEmPlaylists, colaboracoes, relacionamentos, nos`;

export const REPRODUCOES_POR_DIA = `
MATCH ()-[o:OUVIU]->()
WHERE o.em >= ${AGORA} - duration({days: 30})
RETURN toString(date(o.em)) AS data, count(o) AS reproducoes, sum(o.segundos) AS segundos
ORDER BY data`;

export const TOP_ARTISTAS_30 = `
MATCH (s:EstatisticaDiaria)
USING INDEX s:EstatisticaDiaria(data)
WHERE s.data >= ${HOJE} - duration({days: 29})
MATCH (a:Artista)-[:TEM_ESTATISTICA]->(s)
RETURN a.id AS id, a.nome AS nome, a.imagemUrl AS imagemUrl, sum(s.reproducoes) AS reproducoes
ORDER BY reproducoes DESC LIMIT 10`;

export const TOP_MUSICAS_30 = `
MATCH ()-[o:OUVIU]->(m:Musica)
WHERE o.em >= ${AGORA} - duration({days: 30})
WITH m, count(o) AS reproducoes
RETURN ${cartao()} AS musica, reproducoes
ORDER BY reproducoes DESC LIMIT 10`;

export const PERFIS_E_FONTES = `
CALL { MATCH (u:Usuario) RETURN collect({perfil: u.perfil, maior: ${MAIOR_DE_IDADE}}) AS us }
CALL { MATCH (m:Musica) WITH coalesce(m.fonte, 'manual') AS fonte, count(*) AS n RETURN collect({fonte: fonte, total: n}) AS fontes }
CALL { MATCH (m:Musica) RETURN count(CASE WHEN m.explicito THEN 1 END) AS explicitas, count(CASE WHEN m.previa THEN 1 END) AS previas }
RETURN size([x IN us WHERE x.perfil = 'ADMIN']) AS admins,
       size([x IN us WHERE x.perfil = 'USUARIO']) AS ouvintes,
       size([x IN us WHERE NOT x.maior]) AS menores,
       fontes, explicitas, previas`;
