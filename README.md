<div align="center">

<img src="web/public/logo.svg" alt="EKKO Music" width="96" height="96">

# EKKO Music

**Plataforma de streaming de música com recomendações calculadas por banco de dados de grafos.**

Projeto acadêmico da disciplina **Sistemas de Banco de Dados II** · Universidade Federal do Amazonas

<br>

![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS_11-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js_22-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Neo4j](https://img.shields.io/badge/Neo4j_5.26-4581C3?style=for-the-badge&logo=neo4j&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Nginx](https://img.shields.io/badge/Nginx-009639?style=for-the-badge&logo=nginx&logoColor=white)

![Status](https://img.shields.io/badge/status-prova_de_conceito-FF5A0A?style=flat-square)
![Banco](https://img.shields.io/badge/NoSQL-grafos-FF5A0A?style=flat-square)
![Idioma](https://img.shields.io/badge/idioma-pt--BR-000000?style=flat-square)

[Sobre](#-sobre-o-projeto) ·
[Funcionalidades](#-funcionalidades) ·
[Arquitetura](#-arquitetura) ·
[Modelo de dados](#-modelo-de-dados) ·
[Como executar](#-como-executar) ·
[Equipe](#-equipe)

</div>

---

## Sumário

- [Sobre o projeto](#-sobre-o-projeto)
- [Funcionalidades](#-funcionalidades)
- [Tecnologias](#-tecnologias)
- [Arquitetura](#-arquitetura)
- [Modelo de dados](#-modelo-de-dados)
- [Consultas críticas](#-consultas-críticas)
- [Requisitos atendidos](#-requisitos-atendidos)
- [Como executar](#-como-executar)
- [Contas de acesso](#-contas-de-acesso)
- [Músicas e fontes de áudio](#-músicas-e-fontes-de-áudio)
- [Testes](#-testes)
- [Estrutura do repositório](#-estrutura-do-repositório)
- [Limitações conhecidas](#-limitações-conhecidas)
- [Equipe](#-equipe)
- [Informações acadêmicas](#-informações-acadêmicas)

---

## 🎧 Sobre o projeto

O **EKKO Music** é um sistema web de streaming de áudio. O usuário busca, ouve e organiza músicas, monta playlists em grupo e recebe recomendações calculadas a partir do comportamento de escuta de outros usuários. O administrador mantém o catálogo e acompanha as estatísticas de reprodução por artista.

O ponto central do projeto é a camada de dados. O domínio de um streaming é uma **rede de conexões** (quem ouviu o quê, quem interpreta cada faixa, quem colabora em cada playlist), e por isso a persistência foi feita em um **banco de dados NoSQL orientado a grafos (Neo4j)**.

> **Por que grafos?** Em um banco relacional, responder *"quem ouviu esta música também ouviu quais outras?"* exige cruzar a tabela de reproduções com ela mesma, e o custo cresce com o volume total de dados. No Neo4j os relacionamentos ficam gravados como ligações físicas entre os nós: a consulta parte da música e percorre apenas a vizinhança dela.

---

## ✨ Funcionalidades

<table>
<tr>
<td width="50%" valign="top">

**Ouvinte**

- Cadastro e autenticação
- Página inicial personalizada
- Busca por músicas, artistas e álbuns (tolerante a acentos e erros de digitação)
- Páginas de artista, álbum e música, com ficha técnica e letra
- Músicas curtidas e artistas seguidos
- Histórico de reprodução e músicas mais ouvidas
- Playlists próprias e colaborativas
- Recomendações explicadas e visualização do próprio grafo de escuta
- Painel “Tocando agora” com mini-clipe em loop e prévia da letra

</td>
<td width="50%" valign="top">

**Administrador**

- Painel com indicadores lidos diretamente do Neo4j
- Gerenciamento de usuários, músicas, artistas, álbuns, produtores e tags
- Metadados flexíveis por música, sem migração de esquema
- Envio de mini-clipe (vídeo curto em loop) por música
- Classificação de conteúdo explícito
- Importação de músicas (Audius, Deezer, pasta local e upload)
- Estatísticas de reprodução por artista e por dia
- Laboratório Cypher com plano de execução (`PROFILE`)
- Geração de carga sintética para testes de desempenho

</td>
</tr>
</table>

**Player**: tocar e pausar, avançar e voltar faixas, volume, barra de progresso, modo aleatório, repetir faixa ou fila, fila editável e visualizador de frequências em tempo real. A reprodução continua durante a navegação entre páginas.

**Regras de negócio aplicadas no banco e na API**

| Regra | Como é garantida |
|---|---|
| Uma reprodução só conta a partir de 30 segundos ouvidos (10 s no modo de apresentação) | O player soma apenas o tempo efetivamente tocado; a API descarta eventos abaixo do mínimo |
| O reenvio de um evento não gera contagem dupla | Identificador do evento + restrição de unicidade `ouviu_id` |
| Uma música não se repete na mesma playlist, mesmo sob concorrência | Bloqueio da playlist na transação + restrição `contemfaixachave` |
| Conteúdo explícito fica oculto para menores de 18 anos | Idade calculada no próprio Cypher a partir da data de nascimento |
| Só o dono e os colaboradores alteram uma playlist | Permissão expressa pelos relacionamentos `CRIOU` e `COLABORA_EM` |
| Toda música tem ao menos um artista e duração maior que zero | Verificação dentro da mesma transação de gravação |

---

## 🛠 Tecnologias

| Camada | Tecnologias |
|---|---|
| **Front-end** | React 19, TypeScript 5, Vite 7, React Router 7, Lucide Icons, d3-force |
| **Player** | HTML5 `<audio>` e Web Audio API |
| **Back-end** | Node.js 22, NestJS 11, class-validator |
| **Banco de dados** | Neo4j 5.26 LTS Community, linguagem Cypher, `neo4j-driver` 5 |
| **Segurança** | JWT (expiração de 1 h), bcrypt (custo 10), controle de acesso por perfil, Helmet |
| **Infraestrutura** | Docker, Docker Compose, Nginx (HTTP e HTTPS local) |
| **Testes** | Script de validação ponta a ponta, k6 |

---

## 🏗 Arquitetura

O sistema segue o padrão **monólito modular**: uma única API dividida em módulos de domínio, todos acessando o mesmo banco por um módulo de dados centralizado.

```mermaid
flowchart TB
    U([Usuário / Administrador]) -->|navegador| WEB

    subgraph docker["Docker Compose"]
        WEB["<b>ekko-web</b><br/>Nginx + React (SPA)<br/>:8080 · :8443"]
        API["<b>ekko-api</b><br/>NestJS · monólito modular<br/>:3000"]
        DB[("<b>ekko-neo4j</b><br/>Neo4j 5.26<br/>:7474 · :7687")]
    end

    AUDIO[["Armazenamento de áudio<br/>pasta local · Audius · Deezer"]]

    WEB -->|REST / JSON| API
    API -->|Bolt · Cypher| DB
    API -->|lê o arquivo| AUDIO
```

| Módulo | Responsabilidade |
|---|---|
| **Usuários** | Cadastro, login, perfil e gerenciamento de contas |
| **Catálogo** | Músicas, artistas, álbuns, produtores, tags, metadados e busca |
| **Reprodução** | Registro de reproduções, histórico e estatísticas |
| **Playlists** | Playlists, colaboradores e controle de permissões |
| **Recomendação** | Recomendações por travessia do grafo |
| **Neo4j** | Driver, sessões, transações e registro das consultas executadas |

Os arquivos de áudio ficam **fora do banco**. O nó `Musica` guarda apenas a referência (`audioUrl`).

---

## 🕸 Modelo de dados

```mermaid
graph LR
    Usuario((Usuario)) -->|OUVIU| Musica((Musica))
    Usuario -->|ESCUTA| Musica
    Usuario -->|CRIOU| Playlist((Playlist))
    Usuario -->|COLABORA_EM| Playlist
    Playlist -->|CONTEM_FAIXA| Musica
    Musica -->|INTERPRETADA_POR| Artista((Artista))
    Musica -->|PRODUZIDA_POR| Produtor((Produtor))
    Musica -->|TEM_TAG| Tag((Tag))
    Album((Album)) -->|CONTEM| Musica
    Album -->|LANCADO_POR| Artista
    Artista -->|TEM_ESTATISTICA| Estat((EstatisticaDiaria))
```

| Nó | Propriedades principais |
|---|---|
| `Usuario` | id, nome, email, senhaHash, dataNascimento, perfil |
| `Musica` | id, titulo, duracaoSeg, explicito, idioma, audioUrl, letra e campos variáveis |
| `Artista` · `Album` · `Produtor` · `Tag` | Dados de catálogo, compartilhados entre músicas |
| `Playlist` | id, nome, colaborativa, criadaEm, atualizadaEm |
| `EstatisticaDiaria` | chave (artista:data), data, reproducoes |

| Relacionamento | Uso |
|---|---|
| `OUVIU` | Uma reprodução válida (data, segundos ouvidos) |
| `ESCUTA` | Contador consolidado por par usuário-música |
| `CRIOU` / `COLABORA_EM` | Dono e colaboradores de uma playlist |
| `CONTEM_FAIXA` | Faixa na playlist, com posição e autor da inclusão |
| `INTERPRETADA_POR` · `PRODUZIDA_POR` · `TEM_TAG` | Metadados da música |
| `CONTEM` · `LANCADO_POR` | Álbum e seus artistas |
| `TEM_ESTATISTICA` | Contador diário de reproduções do artista |

**Índices e restrições:** 12 restrições de unicidade (nós e relacionamentos), 2 índices de intervalo e 1 índice de texto completo. Todos são criados automaticamente na inicialização e estão em [`neo4j/01-esquema.cypher`](neo4j/01-esquema.cypher).

Extensões ao modelo original: `CURTIU` (Usuario → Musica) e `SEGUE` (Usuario → Artista).

---

## 🔎 Consultas críticas

O modelo foi derivado das cinco consultas mais frequentes do sistema. Todas partem de um nó localizado por índice e percorrem apenas os relacionamentos necessários.

| | Consulta | Caminho no grafo | Entrada |
|---|---|---|---|
| **Q1** | Últimas 50 músicas ouvidas pelo usuário | `Usuario → OUVIU → Musica` | `NodeUniqueIndexSeek` |
| **Q2** | Quem ouviu a música X também ouviu | `Musica ← ESCUTA ← Usuario → ESCUTA → Musica` | `NodeUniqueIndexSeek` |
| **Q3** | Permissão e inclusão na playlist sem repetir | `Usuario → CRIOU \| COLABORA_EM → Playlist → CONTEM_FAIXA → Musica` | `NodeUniqueIndexSeek` |
| **Q4** | Reproduções por artista por dia (30 dias) | `EstatisticaDiaria ← TEM_ESTATISTICA ← Artista` | `NodeIndexSeekByRange` |
| **Q5** | Todos os dados de uma música | `Musica → CONTEM · INTERPRETADA_POR · PRODUZIDA_POR · TEM_TAG` | `NodeUniqueIndexSeek` |

<details>
<summary><b>Exemplo: consulta Q2 (recomendação), versão simplificada</b></summary>

```cypher
MATCH (u:Usuario {id: $usuarioId}), (x:Musica {id: $musicaId})
WITH u, x, duration.between(u.dataNascimento, date()).years >= 18 AS maior
MATCH (x)<-[:ESCUTA]-(outro:Usuario)-[e:ESCUTA]->(rec:Musica)
WHERE outro <> u AND rec <> x
  AND NOT EXISTS { (u)-[:ESCUTA]->(rec) }
  AND (maior OR coalesce(rec.explicito, false) = false)
WITH rec, count(DISTINCT outro) AS ouvintesEmComum, sum(e.total) AS forca
RETURN rec, ouvintesEmComum, forca
ORDER BY ouvintesEmComum DESC, forca DESC
LIMIT 12
```

</details>

As consultas completas estão em [`neo4j/02-consultas-criticas.cypher`](neo4j/02-consultas-criticas.cypher) e podem ser executadas com plano de execução em **Administração → Laboratório Cypher**.

---

## ✅ Requisitos atendidos

Correspondência entre os requisitos definidos para a disciplina e a implementação. Os trechos abaixo são as consultas Cypher executadas pela API; o texto completo de cada uma está no arquivo `consultas.ts` do módulo indicado.

### Requisitos de origem

| Código | Requisito | Onde é atendido |
|---|---|---|
| **RF01-P** | Registrar um grande volume de reproduções e mapear a rede de conexões para recomendações | Registro de reprodução em uma única transação (`OUVIU`, `ESCUTA`, `EstatisticaDiaria`) e recomendações por travessia do grafo (Q2) |
| **RF02-P** | Playlists colaborativas, nas quais vários usuários adicionam ou removem faixas | Relacionamentos `CRIOU` e `COLABORA_EM`; inclusão pela consulta Q3 |
| **RF03-P** | Metadados flexíveis: letras, múltiplos artistas, produtores e tags dinâmicas | Propriedades livres no nó `Musica`; nós `Artista`, `Produtor` e `Tag` ligados por relacionamentos |

<details>
<summary><b>RF01-P · Registro de reprodução</b> — <code>api/src/reproducao/consultas.ts</code></summary>

```cypher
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
RETURN e.total AS totalDoPar, count(s) AS artistasAtualizados
```

Cada reprodução válida cria um relacionamento `OUVIU`, incrementa o contador `ESCUTA` do par usuário-música e o contador diário de cada artista da faixa.

</details>

<details>
<summary><b>RF02-P · Colaboração na playlist</b> — <code>api/src/playlists/consultas.ts</code></summary>

```cypher
MATCH (dono:Usuario {id: $usuarioId})-[:CRIOU]->(p:Playlist {id: $playlistId})
MATCH (c:Usuario {email: $email})
WHERE c <> dono
MERGE (c)-[r:COLABORA_EM]->(p) ON CREATE SET r.desde = datetime({timezone: 'America/Manaus'})
SET p.colaborativa = true, p.atualizadaEm = datetime({timezone: 'America/Manaus'})
RETURN c {.id, .nome, .email} AS colaborador
```

Somente o dono (relacionamento `CRIOU`) convida. O convidado recebe o relacionamento `COLABORA_EM` e passa a poder adicionar e remover faixas.

</details>

<details>
<summary><b>RF03-P · Metadados flexíveis</b> — <code>api/src/catalogo/consultas.ts</code></summary>

```cypher
MATCH (m:Musica {id: $musicaId})
SET m += $metadados
RETURN m {.*} AS musica
```

Campos novos (por exemplo `bpm`, `tom`, `versao`) são gravados apenas no nó da música, sem alterar as demais e sem migração. Artistas, produtores e tags são lidos na consulta Q5:

```cypher
RETURN m {.*} AS musica,
  [(m)-[r:INTERPRETADA_POR]->(a:Artista) | a {.id, .nome, papel: r.papel, ordem: r.ordem}] AS artistas,
  [(m)-[:PRODUZIDA_POR]->(p:Produtor) | p {.id, .nome}] AS produtores,
  [(m)-[:TEM_TAG]->(t:Tag) | t.nome] AS tags
```

</details>

### Requisitos funcionais

| Código | Requisito | Na aplicação | No banco |
|---|---|---|---|
| **RF01** | Cadastro e login | Telas *Entrar* e *Criar conta* | Nó `Usuario`; busca pelo índice `usuario_email` |
| **RF02** | Gerenciar usuários | *Administração → Usuários* | `CREATE`, `SET` e `DETACH DELETE` em `Usuario` |
| **RF03** | Gerenciar artistas | *Administração → Artistas* | Nó `Artista` |
| **RF04** | Gerenciar álbuns | *Administração → Álbuns* | Nó `Album` + `LANCADO_POR` |
| **RF05** | Gerenciar músicas | *Administração → Músicas* | Nó `Musica` + `INTERPRETADA_POR`, `PRODUZIDA_POR`, `TEM_TAG`, `CONTEM` |
| **RF06** | Criar, editar e excluir playlists | Barra lateral e página da playlist | Nó `Playlist` + `CRIOU` |
| **RF07** | Reproduzir músicas | Player | Referência `audioUrl` no nó `Musica` |
| **RF08** | Histórico de reprodução | *Histórico* | Consulta Q1 |
| **RF09** | Registrar reproduções | Automático ao final da escuta | `OUVIU` + `ESCUTA` + `EstatisticaDiaria` |
| **RF10** | Convidar colaboradores | Botão *Convidar* na playlist | `COLABORA_EM` |
| **RF11** | Metadados variáveis | Editor de música → *Metadados flexíveis* | `SET m += $metadados` |
| **RF12** | Recomendações | *Início*, *Descobrir* e página da música | Consulta Q2 |
| **RF13** | Estatísticas por artista | *Administração → Estatísticas* | Consulta Q4 |
| **RF14** | Busca textual | *Buscar* | Índice de texto completo `catalogo_busca` |

<details>
<summary><b>RF01 · Login</b> — <code>api/src/usuarios/consultas.ts</code></summary>

```cypher
MATCH (u:Usuario {email: $email})
SET u.ultimaAtividadeEm = datetime({timezone: 'America/Manaus'})
RETURN u.id AS id, u.nome AS nome, u.perfil AS perfil, u.senhaHash AS senhaHash
```

A senha é comparada pela API com o hash bcrypt; o banco não armazena a senha original.

</details>

<details>
<summary><b>RF02 · Exclusão de usuário</b> — <code>api/src/usuarios/consultas.ts</code></summary>

```cypher
MATCH (u:Usuario {id: $id})
OPTIONAL MATCH (u)-[:CRIOU]->(p:Playlist)
DETACH DELETE p
WITH DISTINCT u
DETACH DELETE u
RETURN count(*) AS removidos
```

</details>

<details>
<summary><b>RF05 · Vínculo da música com seus artistas</b> — <code>api/src/catalogo/consultas.ts</code></summary>

```cypher
MATCH (m:Musica {id: $id})
UNWIND $artistas AS x
MATCH (a:Artista {id: x.id})
MERGE (m)-[r:INTERPRETADA_POR]->(a)
  ON CREATE SET r.papel = x.papel, r.ordem = toInteger(x.ordem)
RETURN count(DISTINCT a) AS n
```

O `MERGE` impede que o mesmo artista seja ligado duas vezes à mesma música. Antes de gravar, a API confere se todos os artistas, produtores e o álbum informados existem; se algum não existir, a transação inteira é desfeita e os dados anteriores ficam como estavam.

</details>

<details>
<summary><b>RF06 · Criação de playlist</b> — <code>api/src/playlists/consultas.ts</code></summary>

```cypher
MATCH (u:Usuario {id: $usuarioId})
CREATE (p:Playlist {id: $id, nome: $nome, descricao: $descricao, colaborativa: $colaborativa,
                    criadaEm: datetime({timezone: 'America/Manaus'}), atualizadaEm: datetime({timezone: 'America/Manaus'})})
CREATE (u)-[:CRIOU {em: datetime({timezone: 'America/Manaus'})}]->(p)
RETURN p.id AS id
```

</details>

<details>
<summary><b>RF08 · Histórico (Q1)</b> — <code>api/src/reproducao/consultas.ts</code></summary>

```cypher
MATCH (u:Usuario {id: $usuarioId})-[o:OUVIU]->(m:Musica)
WITH u, o, m, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
WHERE (maior OR coalesce(m.explicito, false) = false)
RETURN m {...} AS musica, toString(o.em) AS em, o.segundos AS segundos
ORDER BY o.em DESC
LIMIT $limite
```

`m {...}` representa a projeção com título, capa, artistas e álbum da faixa.

</details>

<details>
<summary><b>RF12 · Recomendação (Q2)</b> — <code>api/src/recomendacao/consultas.ts</code></summary>

```cypher
MATCH (u:Usuario {id: $usuarioId}), (x:Musica {id: $musicaId})
WITH u, x, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
MATCH (x)<-[:ESCUTA]-(outro:Usuario)-[e:ESCUTA]->(rec:Musica)
WHERE outro <> u AND rec <> x
  AND NOT EXISTS { (u)-[:ESCUTA]->(rec) }
  AND (maior OR coalesce(rec.explicito, false) = false)
WITH rec, count(DISTINCT outro) AS ouvintesEmComum, sum(e.total) AS forca
RETURN rec {...} AS musica, ouvintesEmComum, forca
ORDER BY ouvintesEmComum DESC, forca DESC
LIMIT $limite
```

</details>

<details>
<summary><b>RF13 · Estatísticas por artista (Q4)</b> — <code>api/src/reproducao/consultas.ts</code></summary>

```cypher
MATCH (s:EstatisticaDiaria)
USING INDEX s:EstatisticaDiaria(data)
WHERE s.data >= date({timezone: 'America/Manaus'}) - duration({days: $dias - 1})
MATCH (a:Artista)-[:TEM_ESTATISTICA]->(s)
WHERE $artistaId IS NULL OR a.id = $artistaId
RETURN a.id AS artistaId, a.nome AS artista, toString(s.data) AS data, s.reproducoes AS reproducoes
ORDER BY data, artista
```

</details>

<details>
<summary><b>RF14 · Busca textual</b> — <code>api/src/catalogo/consultas.ts</code></summary>

```cypher
CALL db.index.fulltext.queryNodes('catalogo_busca', $termo, {limit: 80}) YIELD node, score
```

O índice `catalogo_busca` cobre `Musica.titulo`, `Artista.nome` e `Album.titulo`, com o analisador `standard-folding` (ignora acentos).

</details>

### Regras de negócio

| Código | Regra | Onde é garantida |
|---|---|---|
| **RN01** | A reprodução só é contabilizada a partir de 30 segundos ouvidos (10 s no modo de apresentação) | Player (soma só o tempo tocado) e API (descarta eventos abaixo do mínimo); restrição `ouviu_id` para reenvios |
| **RN02** | A mesma música não aparece duas vezes na playlist | Consulta Q3 (bloqueio da playlist) e restrição `contemfaixachave` |
| **RN03** | Conteúdo explícito oculto para menores de 18 anos | Filtro por idade em todas as consultas que listam músicas; bloqueio do áudio e do registro de reprodução |
| **RN04** | Só dono e colaboradores adicionam e removem músicas da playlist; só o dono reordena e gerencia colaboradores | Relacionamentos `CRIOU` e `COLABORA_EM` verificados na Q3 e nas rotas de playlist |
| **RN05** | Toda música tem ao menos um artista e duração maior que zero | Verificação na mesma transação de gravação |

<details>
<summary><b>RN01 · Tempo mínimo e idempotência</b> — <code>api/src/reproducao/</code></summary>

```ts
const minimo = config.minimoSegundos;
if (dto.segundos < minimo) return { status: 'descartado', motivo: `Ouvida por ${dto.segundos}s (mínimo ${minimo}s).` };
```

```cypher
MATCH ()-[o:OUVIU {id: $eventoId}]->() RETURN o.id AS id
```

Eventos abaixo do tempo mínimo (30 s; 10 s no modo de apresentação) são descartados, inclusive nas prévias. Avançar a barra não soma tempo ouvido. Um evento reenviado com o mesmo `eventoId` não é contado de novo.

</details>

<details>
<summary><b>RN02 e RN04 · Inclusão na playlist (Q3)</b> — <code>api/src/playlists/consultas.ts</code></summary>

```cypher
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
RETURN r.posicao AS posicao
```

A gravação de `atualizadaEm` antes da verificação bloqueia a playlist até o fim da transação e serializa inclusões simultâneas. A restrição de unicidade `contemfaixachave` impede a duplicata mesmo sob concorrência.

</details>

<details>
<summary><b>RN03 · Filtro de conteúdo explícito</b></summary>

```cypher
WITH u, m, duration.between(u.dataNascimento, date({timezone: 'America/Manaus'})).years >= 18 AS maior
WHERE (maior OR coalesce(m.explicito, false) = false)
```

A idade é calculada no próprio banco a partir de `dataNascimento`. O mesmo filtro está nas consultas de histórico, recomendação, busca, playlists, álbuns, artistas e detalhes da música.

</details>

<details>
<summary><b>RN05 · Artista e duração obrigatórios</b> — <code>api/src/catalogo/</code></summary>

```cypher
MATCH (m:Musica {id: $id})
RETURN COUNT { (m)-[:INTERPRETADA_POR]->(:Artista) } AS artistas, m.duracaoSeg AS duracao
```

```ts
if (!v || v.artistas < 1 || !(v.duracao > 0)) throw new BadRequestException('A música precisa de artista e duração maior que zero.');
```

A verificação ocorre dentro da transação de gravação; se falhar, nenhuma alteração é confirmada.

</details>

### Requisitos não funcionais

| Código | Requisito | Como é atendido | Verificação |
|---|---|---|---|
| **RNF01** | Catálogo e histórico em até 2 s; recomendação em até 3 s (p95) | Consultas iniciam por índice; contadores pré-agregados | `testes\carga.bat` (k6) e Laboratório Cypher |
| **RNF02** | 1.000 usuários e 100.000 reproduções sem reestruturar o modelo | Modelo inalterado sob carga; gerador de massa de dados | *Administração → Dados de teste* |
| **RNF03** | Disponibilidade de 99% e prioridade ao registro de reproduções | Endpoint `/api/health`; reenvio idempotente de eventos | Medição contínua em produção |
| **RNF04** | Segurança | JWT com expiração de 1 h, bcrypt custo 10, perfis ADMIN e USUARIO, respostas 401/403, HTTPS | `testes\validar.bat` |
| **RNF05** | Integridade sob concorrência | 12 restrições de unicidade; `DETACH DELETE` | 20 inclusões simultâneas: 1 aceita, 19 recusadas |
| **RNF06** | Compatibilidade com Chrome, Firefox e Edge | Interface sem dependência de navegador específico | Roteiro manual |
| **RNF07** | Recomendações de 2 a 3 saltos com custo proporcional à vizinhança | Travessias a partir de nó indexado | `PROFILE` no Laboratório Cypher |
| **RNF08** | Novos campos e tags sem migração | `SET m += $metadados`; tags criadas com `MERGE` | Editor de música e consulta Q5 |

<details>
<summary><b>RNF05 · Restrições de unicidade</b> — <code>neo4j/01-esquema.cypher</code></summary>

```cypher
CREATE CONSTRAINT ouviu_id IF NOT EXISTS FOR ()-[r:OUVIU]-() REQUIRE r.id IS UNIQUE;
CREATE CONSTRAINT escuta_chave IF NOT EXISTS FOR ()-[r:ESCUTA]-() REQUIRE r.chave IS UNIQUE;
CREATE CONSTRAINT contemfaixachave IF NOT EXISTS FOR ()-[r:CONTEM_FAIXA]-() REQUIRE r.chave IS UNIQUE;
```

</details>

<details>
<summary><b>RNF08 · Tags dinâmicas</b> — <code>api/src/catalogo/consultas.ts</code></summary>

```cypher
MATCH (m:Musica {id: $id})
UNWIND $tags AS nome
MERGE (t:Tag {nome: nome})
MERGE (m)-[:TEM_TAG]->(t)
RETURN count(*) AS n
```

Uma tag nova é apenas um nó novo, criado no momento do uso.

</details>

---

## 🚀 Como executar

### Pré-requisitos

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows com WSL 2, macOS ou Linux)
- Conexão com a internet na primeira execução

### Instalação

```bash
git clone https://github.com/pJhevison/EKKO-MUSIC---BANCO-DE-DADOS.git
cd EKKO-MUSIC---BANCO-DE-DADOS
```

**Windows (PowerShell)**

```powershell
.\iniciar.bat
```

**Linux, macOS ou WSL**

```bash
./iniciar.sh
```

**Modo de apresentação (reprodução conta a partir de 10 s)**

```powershell
.\iniciar.bat apresentacao
```

Para voltar ao modo oficial (30 s), rode de novo sem o argumento: `.\iniciar.bat`. No Linux, macOS ou WSL: `./iniciar.sh apresentacao` e `./iniciar.sh`. O modo ativo aparece no terminal e em `http://localhost:8080/api/config`; nenhum dado é apagado na troca.

A primeira execução baixa as imagens e instala as dependências (de 3 a 8 minutos). Ao final, o terminal exibe os endereços e o navegador é aberto automaticamente. O catálogo de músicas é importado em segundo plano logo após a inicialização.

### Endereços

| Serviço | Endereço |
|---|---|
| Aplicação | http://localhost:8080 |
| Aplicação (HTTPS, certificado local) | https://localhost:8443 |
| API | http://localhost:8080/api/health |
| Neo4j Browser | http://localhost:7474 |

### Comandos úteis

| Ação | Comando |
|---|---|
| Parar o sistema (mantém os dados) | `.\parar.bat` |
| Acompanhar os registros da API | `docker compose logs -f api` |
| Apagar todos os dados e recomeçar | `docker compose down -v` |

> Os dados ficam em volumes do Docker. Parar ou reiniciar o sistema não apaga nada.

---

## 🔐 Contas de acesso

| Perfil | E-mail | Senha |
|---|---|---|
| Administrador | `admin@ekko.com` | `Ekko@2026` |
| Ouvinte (25 anos) | `ouvinte@ekko.com` | `Ekko@2026` |
| Ouvinte (15 anos) | `jovem@ekko.com` | `Ekko@2026` |
| Neo4j Browser | `neo4j` | `ekkomusic2026` |

Cada aba do navegador mantém a própria sessão, o que permite usar dois perfis lado a lado.

---

## 🎵 Músicas e fontes de áudio

| Fonte | Conteúdo |
|---|---|
| **Audius** | Faixas completas publicadas pelos próprios artistas independentes, via API pública |
| **Deezer** | Metadados, capas e prévias oficiais de 30 segundos de artistas brasileiros |
| **Pasta `musicas-locais/`** | Arquivos de áudio fornecidos pela equipe (MP3, M4A, OGG, FLAC e WAV) |

Os arquivos colocados em `musicas-locais/` são importados automaticamente na inicialização: título, artista, álbum, gênero, capa e letra são lidos das tags do arquivo. Essa pasta não é versionada.

As prévias de 30 segundos são identificadas na interface e entram no histórico e nas estatísticas quando atingem o tempo mínimo de reprodução.

**Mini-clipes.** No painel “Tocando agora”, cada música ganha um visual em movimento. Se o administrador enviou um vídeo curto (MP4 ou WEBM, até 20 MB) em **Administração → Músicas → Editar**, ele toca em loop, sem som, acompanhando o player. Sem vídeo, a capa é animada no ritmo da música. O vídeo fica no volume de mídia e o nó `Musica` recebe a propriedade `canvas`, sem migração de esquema. Use apenas vídeos próprios ou com licença livre; os vídeos do Spotify (Canvas) não têm API pública e não são usados.

---

## 🧪 Testes

| Teste | Comando | O que verifica |
|---|---|---|
| Validação ponta a ponta | `testes\validar.bat` | Autenticação, permissões, índices, regras de negócio, concorrência na playlist (20 inclusões simultâneas) e planos de execução das consultas críticas, contra o banco real |
| Base de teste | `testes\gerar-carga.bat` | Cria exatamente 1.000 usuários e 100.000 reproduções e confere os totais gravados no Neo4j |
| Carga | `testes\carga.bat` | Tempo de resposta (p95) com 50 usuários virtuais por 10 minutos, usando k6: histórico e detalhe da música até 2 s, recomendação até 3 s |
| Vazão de registro | `testes\vazao.bat` | Reproduções registradas por segundo com 50 envios simultâneos e conferência no Neo4j (OUVIU, ESCUTA e estatísticas por artista) |

Ordem recomendada: `testes\gerar-carga.bat`, depois `testes\carga.bat` e por fim `testes\vazao.bat`. Para testar o recálculo dos contadores durante os registros, no PowerShell: `$env:RECALCULAR=1; .\testes\vazao.bat` (depois, `Remove-Item Env:RECALCULAR`). A base de teste também pode ser gerada em **Administração → Dados de teste**.

---

## 📁 Estrutura do repositório

```
ekko-music/
├── api/                      API REST (NestJS)
│   ├── src/
│   │   ├── usuarios/         cadastro, login e contas
│   │   ├── catalogo/         músicas, artistas, álbuns e busca
│   │   ├── reproducao/       reproduções, histórico e estatísticas
│   │   ├── playlists/        playlists e colaboradores
│   │   ├── recomendacao/     recomendações por grafo
│   │   ├── importacao/       fontes de áudio e upload
│   │   ├── admin/            painel, laboratório e dados de teste
│   │   ├── banco/            esquema e carga inicial
│   │   └── neo4j/            acesso ao banco
│   └── testes/
├── web/                      interface (React + Vite + Nginx)
├── neo4j/                    scripts Cypher
├── testes/                   validação e carga
├── musicas-locais/           arquivos de áudio locais
├── docker-compose.yml
├── iniciar.bat · iniciar.sh · parar.bat
└── README.md
```

---

## 🚧 Limitações conhecidas

- Faixas completas de artistas comerciais não estão disponíveis em fontes gratuitas e legais; esses artistas aparecem com prévias de 30 segundos.
- O Neo4j roda em instância única. Replicação e cluster fazem parte da proposta de produção, não da prova de conceito.
- O HTTPS local usa certificado autoassinado; o navegador exibe um aviso na primeira visita.

---

## 👥 Equipe

| Integrante | Contribuição |
|---|---|
| **Pedro Jhevison Menezes de Souza** | Desenvolvimento da plataforma: back-end, front-end, player de música e integração com o Neo4j |
| **Ebler Araújo Pessoa** | Arquitetura do sistema e modelagem do banco de dados |
| **Marcos de Oliveira da Silva** | Concepção da ideia, requisitos e documentação |
| **Nádia Maria Leão Xavier** | Experiência do usuário (UX/UI) e documentação |

---

## 🎓 Informações acadêmicas

| | |
|---|---|
| **Instituição** | Universidade Federal do Amazonas (UFAM) |
| **Unidade** | Instituto de Ciências Exatas e Tecnologia (ICET), Itacoatiara |
| **Curso** | Sistemas de Informação |
| **Disciplina** | Sistemas de Banco de Dados II |
| **Professor** | Prof. Dr. Edson Silva |
| **Período** | 2º semestre de 2026 |

<div align="center">

<br>

Projeto desenvolvido para fins acadêmicos.

</div>
