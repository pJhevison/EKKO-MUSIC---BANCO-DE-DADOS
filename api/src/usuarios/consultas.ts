import { MAIOR_DE_IDADE } from '../neo4j/neo4j.service';

const CAMPOS = `u {.id, .nome, .email, .perfil, .criadoEm, .ultimaAtividadeEm, .demo, .carga,
  dataNascimento: toString(u.dataNascimento),
  idade: duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years,
  maior: ${MAIOR_DE_IDADE}}`;

export const CADASTRAR_USUARIO = `
CREATE (u:Usuario {
  id: $id, nome: $nome, email: $email, senhaHash: $senhaHash,
  dataNascimento: date($dataNascimento), perfil: $perfil,
  criadoEm: datetime({timezone: 'America/Manaus'}), ultimaAtividadeEm: datetime({timezone: 'America/Manaus'})
})
RETURN ${CAMPOS} AS usuario`;

export const BUSCAR_PARA_LOGIN = `
MATCH (u:Usuario {email: $email})
SET u.ultimaAtividadeEm = datetime({timezone: 'America/Manaus'})
RETURN u.id AS id, u.nome AS nome, u.perfil AS perfil, u.senhaHash AS senhaHash`;

export const OBTER_USUARIO = `
MATCH (u:Usuario {id: $id})
OPTIONAL MATCH (u)-[o:OUVIU]->()
WITH u, count(o) AS reproducoes, coalesce(sum(o.segundos), 0) AS segundos
RETURN ${CAMPOS} AS usuario, reproducoes, segundos,
  COUNT { (u)-[:CRIOU]->(:Playlist) } AS playlists,
  COUNT { (u)-[:CURTIU]->(:Musica) } AS curtidas,
  COUNT { (u)-[:SEGUE]->(:Artista) } AS seguindo`;

export const OBTER_SENHA = `MATCH (u:Usuario {id: $id}) RETURN u.senhaHash AS senhaHash`;

export const ATUALIZAR_PERFIL_PROPRIO = `
MATCH (u:Usuario {id: $id})
SET u.nome = $nome, u.email = $email
RETURN ${CAMPOS} AS usuario`;

export const ALTERAR_SENHA = `MATCH (u:Usuario {id: $id}) SET u.senhaHash = $senhaHash RETURN u.id AS id`;

export const LISTAR_USUARIOS = `
MATCH (u:Usuario)
WHERE ($busca = '' OR toLower(u.nome) CONTAINS toLower($busca) OR toLower(u.email) CONTAINS toLower($busca))
  AND ($incluirCarga OR coalesce(u.carga, false) = false)
RETURN ${CAMPOS} AS usuario,
  COUNT { (u)-[:OUVIU]->() } AS reproducoes,
  COUNT { (u)-[:CRIOU]->() } AS playlists
ORDER BY u.perfil, u.nome
SKIP $pular LIMIT $limite`;

export const CONTAR_USUARIOS = `
MATCH (u:Usuario)
WHERE ($busca = '' OR toLower(u.nome) CONTAINS toLower($busca) OR toLower(u.email) CONTAINS toLower($busca))
  AND ($incluirCarga OR coalesce(u.carga, false) = false)
RETURN count(u) AS total`;

export const ATUALIZAR_USUARIO_ADMIN = `
MATCH (u:Usuario {id: $id})
SET u.nome = $nome, u.email = $email, u.dataNascimento = date($dataNascimento), u.perfil = $perfil
RETURN ${CAMPOS} AS usuario`;

export const EXCLUIR_USUARIO = `
MATCH (u:Usuario {id: $id})
OPTIONAL MATCH (u)-[:CRIOU]->(p:Playlist)
DETACH DELETE p
WITH DISTINCT u
DETACH DELETE u
RETURN count(*) AS removidos`;
