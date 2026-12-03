CREATE CONSTRAINT usuario_id IF NOT EXISTS FOR (u:Usuario) REQUIRE u.id IS UNIQUE;

CREATE CONSTRAINT usuario_email IF NOT EXISTS FOR (u:Usuario) REQUIRE u.email IS UNIQUE;

CREATE CONSTRAINT musica_id IF NOT EXISTS FOR (m:Musica) REQUIRE m.id IS UNIQUE;

CREATE CONSTRAINT artista_id IF NOT EXISTS FOR (a:Artista) REQUIRE a.id IS UNIQUE;

CREATE CONSTRAINT album_id IF NOT EXISTS FOR (a:Album) REQUIRE a.id IS UNIQUE;

CREATE CONSTRAINT produtor_id IF NOT EXISTS FOR (p:Produtor) REQUIRE p.id IS UNIQUE;

CREATE CONSTRAINT playlist_id IF NOT EXISTS FOR (p:Playlist) REQUIRE p.id IS UNIQUE;

CREATE CONSTRAINT tag_nome IF NOT EXISTS FOR (t:Tag) REQUIRE t.nome IS UNIQUE;

CREATE CONSTRAINT estatistica_chave IF NOT EXISTS FOR (s:EstatisticaDiaria) REQUIRE s.chave IS UNIQUE;

CREATE INDEX estatistica_data IF NOT EXISTS FOR (s:EstatisticaDiaria) ON (s.data);

CREATE CONSTRAINT ouviu_id IF NOT EXISTS FOR ()-[r:OUVIU]-() REQUIRE r.id IS UNIQUE;

CREATE CONSTRAINT escuta_chave IF NOT EXISTS FOR ()-[r:ESCUTA]-() REQUIRE r.chave IS UNIQUE;

CREATE CONSTRAINT contemfaixachave IF NOT EXISTS FOR ()-[r:CONTEM_FAIXA]-() REQUIRE r.chave IS UNIQUE;

CREATE INDEX ouviu_em IF NOT EXISTS FOR ()-[r:OUVIU]-() ON (r.em);

CREATE FULLTEXT INDEX catalogo_busca IF NOT EXISTS FOR (n:Musica|Artista|Album) ON EACH [n.titulo, n.nome] OPTIONS {indexConfig: {`fulltext.analyzer`: 'standard-folding'}};

SHOW CONSTRAINTS;
SHOW INDEXES;
