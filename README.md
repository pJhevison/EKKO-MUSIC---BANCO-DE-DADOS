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

</td>
<td width="50%" valign="top">

**Administrador**

- Painel com indicadores lidos diretamente do Neo4j
- Gerenciamento de usuários, músicas, artistas, álbuns, produtores e tags
- Metadados flexíveis por música, sem migração de esquema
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
| Uma reprodução só conta a partir de 30 segundos ouvidos | O player soma apenas o tempo efetivamente tocado; a API descarta eventos abaixo do mínimo |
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

## 🚀 Como executar

### Pré-requisitos

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows com WSL 2, macOS ou Linux)
- Conexão com a internet na primeira execução

### Instalação

```bash
git clone https://github.com/<usuario>/ekko-music.git
cd ekko-music
```

**Windows (PowerShell)**

```powershell
.\iniciar.bat
```

**Linux, macOS ou WSL**

```bash
./iniciar.sh
```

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

As prévias de 30 segundos são identificadas na interface e não entram no histórico nem nas estatísticas.

---

## 🧪 Testes

| Teste | Comando | O que verifica |
|---|---|---|
| Validação ponta a ponta | `testes\validar.bat` | Autenticação, permissões, índices, regras de negócio, concorrência na playlist (20 inclusões simultâneas) e planos de execução das consultas críticas, contra o banco real |
| Carga | `testes\carga.bat` | Tempo de resposta (p95) com 50 usuários virtuais, usando k6 |

Para o teste de carga, gere antes a massa de dados em **Administração → Dados de teste** (1.000 usuários e 100.000 reproduções).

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
