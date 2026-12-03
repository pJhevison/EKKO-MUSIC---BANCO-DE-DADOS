import { randomUUID } from 'node:crypto';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000/api';
const resultados = [];
const ok = (req, nome, passou, detalhe = '') => { resultados.push({ req, nome, passou, detalhe }); console.log(`${passou ? '  OK  ' : ' FALHA'}  [${req}] ${nome}${detalhe ? ` — ${detalhe}` : ''}`); };
const pulados = [];
const pular = (req, nome, motivo) => { pulados.push({ req, nome, motivo }); console.log(`  PULADO [${req}] ${nome} — ${motivo}`); };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
async function aguardarTarefa(token, limiteMs = 600000) {
  const inicio = Date.now();
  while (Date.now() - inicio < limiteMs) {
    const r = await chamar('/admin/dados', { token });
    if (r.dados?.tarefa && !r.dados.tarefa.executando) return r.dados.tarefa;
    await esperar(500);
  }
  throw new Error('Tarefa em segundo plano não terminou no tempo limite.');
}
const totalArtistaHoje = async (token, artistaId) => ((await chamar(`/admin/estatisticas?dias=1&artistaId=${artistaId}`, { token })).dados ?? []).reduce((s, x) => s + x.reproducoes, 0);

async function chamar(caminho, { token, metodo, corpo } = {}) {
  const inicio = performance.now();
  const r = await fetch(BASE + caminho, {
    method: metodo ?? (corpo ? 'POST' : 'GET'),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const ms = performance.now() - inicio;
  let dados = null;
  if (r.status !== 204) { const t = await r.text(); try { dados = t ? JSON.parse(t) : null; } catch { dados = t; } }
  return { status: r.status, dados, ms };
}
const login = async (email) => (await chamar('/auth/login', { corpo: { email, senha: 'Ekko@2026' } })).dados?.token;
const percentil = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };

async function principal() {
  console.log(`\nValidação do EKKO Music em ${BASE}\n`);
  const limpeza = { musicas: [], artistas: [], playlists: [], usuarios: [], albuns: [] };
  let admin;
  try {
    const h = await chamar('/health');
    ok('RNF03', 'Endpoint /health responde 200 com o Neo4j conectado', h.status === 200 && h.dados?.neo4j === 'ok', `${h.status}`);
    ok('RNF04', 'Requisição sem token retorna 401', (await chamar('/eu')).status === 401);

    admin = await login('admin@ekko.com');
    const ouvinte = await login('ouvinte@ekko.com');
    const jovem = await login('jovem@ekko.com');
    ok('RF01', 'Login das contas iniciais (admin, ouvinte, jovem)', !!admin && !!ouvinte && !!jovem);
    if (!admin || !ouvinte || !jovem) throw new Error('Contas iniciais indisponíveis.');
    ok('RNF04', 'Perfil USUARIO acessando rota de administrador retorna 403', (await chamar('/admin/painel', { token: ouvinte })).status === 403);
    const errada = await chamar('/auth/login', { corpo: { email: 'admin@ekko.com', senha: 'senha-errada' } });
    ok('RF01', 'Senha incorreta é recusada (401)', errada.status === 401);

    const email = `teste-${Date.now()}@ekko.local`;
    const cad = await chamar('/auth/cadastro', { corpo: { nome: '[TESTE] Usuário', email, senha: 'teste123', dataNascimento: '2000-01-01' } });
    ok('RF01', 'Cadastro de novo usuário', cad.status === 201 && !!cad.dados?.token, `${cad.status}`);
    if (cad.dados?.usuario?.id) limpeza.usuarios.push(cad.dados.usuario.id);
    const testeToken = cad.dados?.token, testeId = cad.dados?.usuario?.id;
    const dup = await chamar('/auth/cadastro', { corpo: { nome: 'Dup', email, senha: 'teste123', dataNascimento: '2000-01-01' } });
    ok('RNF05', 'E-mail duplicado é recusado pela restrição usuario_email (409)', dup.status === 409, `${dup.status}`);

    const lab = await chamar('/admin/lab', { token: admin });
    const nomes = new Set([...(lab.dados?.indicesNoBanco ?? []).map((i) => i.name), ...(lab.dados?.restricoesNoBanco ?? []).map((i) => i.name)]);
    const esperados = ['usuario_id', 'usuario_email', 'musica_id', 'artista_id', 'album_id', 'produtor_id', 'playlist_id', 'tag_nome', 'estatistica_chave', 'estatistica_data', 'ouviu_id', 'ouviu_em', 'escuta_chave', 'contemfaixachave', 'catalogo_busca'];
    const faltando = esperados.filter((n) => !nomes.has(n));
    ok('4.4', `Os ${esperados.length} índices e restrições do Quadro 16 existem no banco`, faltando.length === 0, faltando.length ? `faltando: ${faltando.join(', ')}` : '');

    const art = await chamar('/admin/artistas', { token: admin, corpo: { nome: `[TESTE] Artista ${Date.now()}`, pais: 'Brasil' } });
    ok('RF03', 'Administrador cadastra artista', art.status === 201, `${art.status}`);
    const artistaId = art.dados?.id; if (artistaId) limpeza.artistas.push(artistaId);
    const semArtista = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] sem artista', duracaoSeg: 100, artistas: [] } });
    ok('RN05', 'Música sem artista é recusada', semArtista.status === 400, `${semArtista.status}`);
    const semDuracao = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] duração zero', duracaoSeg: 0, artistas: [{ id: artistaId }] } });
    ok('RN05', 'Música com duração zero é recusada', semDuracao.status === 400, `${semDuracao.status}`);
    const m1 = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] Faixa livre', duracaoSeg: 200, artistas: [{ id: artistaId }], tags: ['[TESTE] Gênero'], explicito: false, audioUrl: 'https://exemplo.invalid/audio.mp3' } });
    const m2 = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] Faixa explícita', duracaoSeg: 180, artistas: [{ id: artistaId }], explicito: true, audioUrl: 'https://exemplo.invalid/audio2.mp3' } });
    const m3 = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] Outra faixa', duracaoSeg: 150, artistas: [{ id: artistaId }], explicito: false } });
    ok('RF05', 'Administrador cadastra músicas com artista, tag e classificação', [m1, m2, m3].every((x) => x.status === 201));
    const livre = m1.dados?.id, explicita = m2.dados?.id, outra = m3.dados?.id;
    limpeza.musicas.push(livre, explicita, outra);

    const meta = await chamar(`/admin/musicas/${livre}/metadados`, { token: admin, metodo: 'PUT', corpo: { metadados: { bpm: 128, versao: 'acústica', gravacao: 'ao vivo' } } });
    const q5 = await chamar(`/musicas/${livre}`, { token: ouvinte });
    ok('RNF08', 'Campo novo gravado sem migração e lido pela Q5', meta.status === 200 && q5.dados?.musica?.bpm === 128 && q5.dados?.musica?.versao === 'acústica');
    ok('RF11', 'Q5 devolve artistas e tags da música em uma consulta', q5.dados?.artistas?.length === 1 && q5.dados?.tags?.includes('[TESTE] Gênero'));

    const cfg = await chamar('/config');
    const minimo = cfg.dados?.minimoSegundos;
    ok('RN01', `Tempo mínimo ativo informado pela API (modo ${cfg.dados?.modo})`, Number.isInteger(minimo) && minimo > 0, `${minimo} s`);
    const enviarVideo = async (musicaId, nome, bytes) => {
      const form = new FormData(); form.append('arquivo', new Blob([bytes]), nome);
      const r = await fetch(`${BASE}/admin/musicas/${musicaId}/canvas`, { method: 'POST', headers: { Authorization: `Bearer ${admin}` }, body: form });
      return { status: r.status, dados: await r.json().catch(() => null) };
    };
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(52)]);
    const vidLivre = await enviarVideo(livre, 'clipe.mp4', mp4);
    const vidFalso = await enviarVideo(livre, 'clipe.mp4', Buffer.from('isto nao e um video'));
    const verLivre = await fetch(`${BASE}/musicas/${livre}/canvas?t=${ouvinte}`);
    await enviarVideo(explicita, 'clipe.mp4', mp4);
    const verExplicitaJovem = await fetch(`${BASE}/musicas/${explicita}/canvas?t=${jovem}`);
    const q5Canvas = (await chamar(`/musicas/${livre}`, { token: ouvinte })).dados?.musica?.canvas;
    ok('Mini-clipe', 'Admin envia mini-clipe; ouvinte recebe o vídeo; arquivo inválido é recusado; menor não vê o da faixa explícita',
      vidLivre.status === 201 && vidFalso.status === 400 && verLivre.status === 200 && verLivre.headers.get('content-type')?.startsWith('video/mp4') && q5Canvas === vidLivre.dados?.canvas && verExplicitaJovem.status === 403,
      `envio ${vidLivre.status}, inválido ${vidFalso.status}, leitura ${verLivre.status}, menor ${verExplicitaJovem.status}`);
    const remCanvas = await chamar(`/admin/musicas/${explicita}/canvas`, { token: admin, metodo: 'DELETE' });
    const semCanvas = await fetch(`${BASE}/musicas/${explicita}/canvas?t=${ouvinte}`);
    ok('Mini-clipe', 'Remover o mini-clipe apaga a ligação e o vídeo deixa de ser servido', remCanvas.status === 204 && semCanvas.status === 404, `${remCanvas.status}/${semCanvas.status}`);

    const ev = randomUUID();
    const curto = await chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: randomUUID(), musicaId: livre, segundos: minimo - 1 } });
    ok('RN01', `Reprodução de ${minimo - 1} s é descartada (204)`, curto.status === 204, `${curto.status}`);
    const valido = await chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: ev, musicaId: livre, segundos: minimo } });
    ok('RN01', `Reprodução de exatamente ${minimo} s é registrada (201)`, valido.status === 201, `${valido.status}`);
    const reenvio = await chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: ev, musicaId: livre, segundos: minimo } });
    ok('RNF03', 'Reenvio com o mesmo eventoId não conta de novo (200 duplicado)', reenvio.status === 200 && reenvio.dados?.status === 'duplicado', `${reenvio.status}`);
    const paralelos = await Promise.all(Array.from({ length: 5 }, () => chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: ev, musicaId: livre, segundos: minimo } })));
    ok('RNF05', '5 reenvios simultâneos do mesmo evento: nenhum é contado', paralelos.every((p) => p.status === 200));
    const hist = await chamar('/eu/historico', { token: ouvinte });
    const vezes = (hist.dados ?? []).filter((x) => x.musica.id === livre).length;
    ok('RF08', 'Q1: a música aparece uma única vez no histórico', vezes === 1, `${vezes} ocorrência(s)`);
    const q4 = await chamar(`/admin/estatisticas?dias=1&artistaId=${artistaId}`, { token: admin });
    const hoje = (q4.dados ?? []).reduce((s, x) => s + x.reproducoes, 0);
    ok('RF13', 'Q4: EstatisticaDiaria do artista contou exatamente 1 reprodução', hoje === 1, `${hoje}`);
    let esperadoA = hoje;

    const novidades = (await chamar('/musicas/novidades?limite=100', { token: testeToken })).dados ?? [];
    const previa = novidades.find((m) => m.previa && !m.explicito && m.duracaoSeg >= minimo);
    if (!previa) pular('RN01', 'Prévia que atinge o tempo mínimo conta como reprodução', 'nenhuma prévia no catálogo (importação da Deezer indisponível)');
    else {
      const pCurta = await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: previa.id, segundos: minimo - 1 } });
      const pValida = await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: previa.id, segundos: minimo } });
      const pLonga = await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: previa.id, segundos: 120 } });
      ok('RN01', `Prévia: ${minimo - 1} s descartada, ${minimo} s registrada, 120 s (maior que a prévia) recusada`, pCurta.status === 204 && pValida.status === 201 && pLonga.status === 204, `${pCurta.status}/${pValida.status}/${pLonga.status}`);
    }

    const artB = await chamar('/admin/artistas', { token: admin, corpo: { nome: `[TESTE] Artista B ${Date.now()}`, pais: 'Brasil' } });
    const artistaB = artB.dados?.id; if (artistaB) limpeza.artistas.push(artistaB);
    const dupla = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] Artista repetido', duracaoSeg: 120, artistas: [{ id: artistaId }, { id: artistaId }], audioUrl: 'https://exemplo.invalid/d.mp3' } });
    if (dupla.dados?.id) limpeza.musicas.push(dupla.dados.id);
    const duplaQ5 = await chamar(`/musicas/${dupla.dados?.id}`, { token: ouvinte });
    ok('Contagem', 'O mesmo artista informado duas vezes gera um único vínculo INTERPRETADA_POR', dupla.status === 201 && duplaQ5.dados?.artistas?.length === 1, `${dupla.status}, ${duplaQ5.dados?.artistas?.length} vínculo(s)`);
    const antesA1 = await totalArtistaHoje(admin, artistaId);
    await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: dupla.dados?.id, segundos: minimo } });
    const depoisA1 = await totalArtistaHoje(admin, artistaId);
    ok('Contagem', 'Uma reprodução dessa faixa soma 1 (e não 2) ao artista', depoisA1 - antesA1 === 1, `+${depoisA1 - antesA1}`);
    esperadoA = depoisA1;

    const dueto = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] Dueto', duracaoSeg: 140, artistas: [{ id: artistaId }, { id: artistaB }], audioUrl: 'https://exemplo.invalid/e.mp3' } });
    const duetoId = dueto.dados?.id; if (duetoId) limpeza.musicas.push(duetoId);
    const antesA2 = await totalArtistaHoje(admin, artistaId), antesB2 = await totalArtistaHoje(admin, artistaB);
    const tocouDueto = await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: duetoId, segundos: minimo } });
    const depoisA2 = await totalArtistaHoje(admin, artistaId), depoisB2 = await totalArtistaHoje(admin, artistaB);
    ok('Contagem', 'Faixa com dois artistas: uma reprodução soma 1 para cada artista', tocouDueto.dados?.artistasAtualizados === 2 && depoisA2 - antesA2 === 1 && depoisB2 - antesB2 === 1, `A +${depoisA2 - antesA2}, B +${depoisB2 - antesB2}`);
    esperadoA = depoisA2;
    let esperadoB = depoisB2;

    const antesRecalc = (await chamar('/eu/mais-ouvidas?limite=100', { token: testeToken })).dados?.find((x) => x.musica.id === duetoId)?.total ?? 0;
    const iniciouRecalc = await chamar('/admin/dados/recalcular', { token: admin, corpo: {} });
    const durante = await Promise.all(Array.from({ length: 20 }, (_, i) => esperar(i * 40).then(() => chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: duetoId, segundos: minimo } }))));
    const tarefaRecalc = await aguardarTarefa(admin);
    const aceitasDurante = durante.filter((r) => r.status === 201).length;
    const depoisRecalc = (await chamar('/eu/mais-ouvidas?limite=100', { token: testeToken })).dados?.find((x) => x.musica.id === duetoId)?.total ?? 0;
    const aFinal = await totalArtistaHoje(admin, artistaId), bFinal = await totalArtistaHoje(admin, artistaB);
    ok('Contagem', 'Recalcular durante 20 reproduções simultâneas não perde nem duplica (ESCUTA e estatísticas)',
      iniciouRecalc.status === 201 && !tarefaRecalc.erro && aceitasDurante === 20 && depoisRecalc - antesRecalc === 20 && aFinal - esperadoA === 20 && bFinal - esperadoB === 20,
      `${aceitasDurante} aceitas; ESCUTA +${depoisRecalc - antesRecalc}; artista A +${aFinal - esperadoA}; artista B +${bFinal - esperadoB}${tarefaRecalc.erro ? `; erro: ${tarefaRecalc.erro}` : ''}`);

    const outraAntes = (await chamar(`/musicas/${outra}`, { token: ouvinte })).dados;
    const corpoOutra = { titulo: '[TESTE] Título que não pode ser gravado', duracaoSeg: 150, artistas: [{ id: artistaId }], explicito: false };
    const refArtista = await chamar(`/admin/musicas/${outra}`, { token: admin, metodo: 'PUT', corpo: { ...corpoOutra, artistas: [{ id: 'artista-inexistente' }] } });
    const refProdutor = await chamar(`/admin/musicas/${outra}`, { token: admin, metodo: 'PUT', corpo: { ...corpoOutra, produtores: ['produtor-inexistente'] } });
    const refAlbum = await chamar(`/admin/musicas/${outra}`, { token: admin, metodo: 'PUT', corpo: { ...corpoOutra, albumId: 'album-inexistente' } });
    const outraDepois = (await chamar(`/musicas/${outra}`, { token: ouvinte })).dados;
    ok('Integridade', 'Música com artista, produtor ou álbum inexistente: erro 400 e dados anteriores preservados',
      [refArtista, refProdutor, refAlbum].every((r) => r.status === 400) && outraDepois?.musica?.titulo === outraAntes?.musica?.titulo && outraDepois?.artistas?.length === 1 && outraDepois.artistas[0].id === artistaId,
      `${refArtista.status}/${refProdutor.status}/${refAlbum.status}; título "${outraDepois?.musica?.titulo}"`);

    const alb = await chamar('/admin/albuns', { token: admin, corpo: { titulo: '[TESTE] Álbum', ano: 2024, artistas: [artistaId] } });
    const albumId = alb.dados?.id; if (albumId) limpeza.albuns.push(albumId);
    const albRuim = await chamar(`/admin/albuns/${albumId}`, { token: admin, metodo: 'PUT', corpo: { titulo: '[TESTE] Álbum alterado', ano: 2025, artistas: ['artista-inexistente'] } });
    const albDepois = (await chamar(`/albuns/${albumId}`, { token: ouvinte })).dados;
    ok('Integridade', 'Álbum com artista inexistente: erro 400 e álbum anterior preservado',
      alb.status === 201 && albRuim.status === 400 && albDepois?.album?.titulo === '[TESTE] Álbum' && albDepois?.artistas?.length === 1,
      `${albRuim.status}; título "${albDepois?.album?.titulo}", ${albDepois?.artistas?.length} artista(s)`);

    const artX = await chamar('/admin/artistas', { token: admin, corpo: { nome: `[TESTE] Artista X ${Date.now()}` } });
    const artY = await chamar('/admin/artistas', { token: admin, corpo: { nome: `[TESTE] Artista Y ${Date.now()}` } });
    const xId = artX.dados?.id, yId = artY.dados?.id; limpeza.artistas.push(xId, yId);
    const xy = await chamar('/admin/musicas', { token: admin, corpo: { titulo: '[TESTE] Música de X e Y', duracaoSeg: 100, artistas: [{ id: xId }, { id: yId }] } });
    if (xy.dados?.id) limpeza.musicas.push(xy.dados.id);
    const albXY = await chamar('/admin/albuns', { token: admin, corpo: { titulo: '[TESTE] Álbum de X e Y', artistas: [xId, yId] } });
    if (albXY.dados?.id) limpeza.albuns.push(albXY.dados.id);
    const exclusoes = await Promise.all([xId, yId].map((id) => chamar(`/admin/artistas/${id}`, { token: admin, metodo: 'DELETE' })));
    const xyDepois = (await chamar(`/musicas/${xy.dados?.id}`, { token: ouvinte })).dados;
    const albXYDepois = (await chamar(`/albuns/${albXY.dados?.id}`, { token: ouvinte })).dados;
    const st = exclusoes.map((r) => r.status).sort();
    ok('Integridade', 'Duas exclusões simultâneas dos artistas de uma música e de um álbum: uma é recusada e nada fica sem artista',
      st[0] === 204 && st[1] === 409 && xyDepois?.artistas?.length === 1 && albXYDepois?.artistas?.length === 1,
      `status ${st.join('/')}; música com ${xyDepois?.artistas?.length} artista(s), álbum com ${albXYDepois?.artistas?.length}`);

    const semente = await chamar('/admin/musicas', { token: admin, corpo: { titulo: `[TESTE] Semente ${Date.now()}`, duracaoSeg: 160, artistas: [{ id: artistaId }], explicito: false, audioUrl: 'https://exemplo.invalid/s.mp3' } });
    const sementeId = semente.dados?.id; if (sementeId) limpeza.musicas.push(sementeId);
    const tituloSemente = (await chamar(`/musicas/${sementeId}`, { token: ouvinte })).dados?.musica?.titulo;
    await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: sementeId, segundos: minimo } });
    await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: livre, segundos: minimo } });
    await chamar('/reproducoes', { token: jovem, corpo: { eventoId: randomUUID(), musicaId: sementeId, segundos: minimo } });
    const recsAntes = await chamar('/recomendacoes?limite=50', { token: jovem });
    const viuAntes = JSON.stringify(recsAntes.dados ?? {}).includes(tituloSemente);
    await chamar(`/admin/musicas/${sementeId}`, { token: admin, metodo: 'PUT', corpo: { titulo: tituloSemente, duracaoSeg: 160, artistas: [{ id: artistaId }], explicito: true } });
    const recsDepois = await chamar('/recomendacoes?limite=50', { token: jovem });
    const viuDepois = JSON.stringify(recsDepois.dados ?? {}).includes(tituloSemente);
    ok('RN03', 'Faixa reclassificada como explícita some das explicações de recomendação do menor', viuAntes && !viuDepois && recsDepois.status === 200, `antes: ${viuAntes ? 'aparecia' : 'não aparecia'}; depois: ${viuDepois ? 'aparece' : 'não aparece'}`);

    const jq5 = await chamar(`/musicas/${explicita}`, { token: jovem });
    ok('RN03', 'Menor de 18 não vê a música explícita (Q5 retorna 404)', jq5.status === 404, `${jq5.status}`);
    const jaudio = await chamar(`/musicas/${explicita}/audio`, { token: jovem });
    ok('RN03', 'Menor de 18 não recebe o áudio da música explícita (403)', jaudio.status === 403, `${jaudio.status}`);
    const jplay = await chamar('/reproducoes', { token: jovem, corpo: { eventoId: randomUUID(), musicaId: explicita, segundos: 60 } });
    ok('RN03', 'Menor de 18 não registra reprodução de música explícita (403)', jplay.status === 403, `${jplay.status}`);
    const jbusca = await chamar(`/busca?q=${encodeURIComponent('Faixa explícita')}`, { token: jovem });
    const obusca = await chamar(`/busca?q=${encodeURIComponent('Faixa explícita')}`, { token: ouvinte });
    const viu = (r) => (r.dados?.musicas ?? []).some((m) => m.id === explicita);
    ok('RN03', 'Busca textual oculta a música explícita para o menor e mostra para o adulto', !viu(jbusca) && viu(obusca));

    const pl = await chamar('/playlists', { token: ouvinte, corpo: { nome: '[TESTE] Playlist', colaborativa: true } });
    const playlistId = pl.dados?.id; if (playlistId) limpeza.playlists.push(playlistId);
    ok('RF06', 'Usuário cria playlist', pl.status === 201);
    const vinte = await Promise.all(Array.from({ length: 20 }, () => chamar(`/playlists/${playlistId}/faixas`, { token: ouvinte, corpo: { musicaId: livre } })));
    const aceitas = vinte.filter((r) => r.status === 201).length, recusadas = vinte.filter((r) => r.status === 409).length;
    ok('RN02', '20 inclusões simultâneas da mesma faixa: 1 aceita e 19 recusadas', aceitas === 1 && recusadas === 19, `${aceitas} aceita(s), ${recusadas} recusada(s)`);

    const intruso = await chamar(`/playlists/${playlistId}/faixas`, { token: jovem, corpo: { musicaId: outra } });
    ok('RN04', 'Usuário sem convite não altera a playlist (403)', intruso.status === 403, `${intruso.status}`);
    const conv = await chamar(`/playlists/${playlistId}/colaboradores`, { token: ouvinte, corpo: { email: 'jovem@ekko.com' } });
    ok('RF10', 'Dono convida colaborador (COLABORA_EM)', conv.status === 201, `${conv.status}`);
    const colab = await chamar(`/playlists/${playlistId}/faixas`, { token: jovem, corpo: { musicaId: outra } });
    ok('RF02-P', 'Colaborador adiciona faixa', colab.status === 201, `${colab.status}`);
    const colabExp = await chamar(`/playlists/${playlistId}/faixas`, { token: jovem, corpo: { musicaId: explicita } });
    ok('RN03', 'Colaborador menor de 18 não adiciona música explícita', colabExp.status === 403, `${colabExp.status}`);
    const reordColab = await chamar(`/playlists/${playlistId}/ordem`, { token: jovem, metodo: 'PUT', corpo: { musicaIds: [outra, livre] } });
    const reordDono = await chamar(`/playlists/${playlistId}/ordem`, { token: ouvinte, metodo: 'PUT', corpo: { musicaIds: [outra, livre] } });
    ok('RN04', 'Colaborador não reordena a playlist (403); o dono reordena (204)', reordColab.status === 403 && reordDono.status === 204, `${reordColab.status}/${reordDono.status}`);
    const renomear = await chamar(`/playlists/${playlistId}`, { token: jovem, metodo: 'PUT', corpo: { nome: 'hack', colaborativa: true } });
    ok('RN04', 'Colaborador não renomeia a playlist (403)', renomear.status === 403, `${renomear.status}`);
    const excluirCol = await chamar(`/playlists/${playlistId}`, { token: jovem, metodo: 'DELETE' });
    ok('RN04', 'Colaborador não exclui a playlist (403)', excluirCol.status === 403, `${excluirCol.status}`);
    const remCol = await chamar(`/playlists/${playlistId}/faixas/${outra}`, { token: jovem, metodo: 'DELETE' });
    ok('RF02-P', 'Colaborador remove faixa', remCol.status === 204, `${remCol.status}`);
    await chamar(`/playlists/${playlistId}/faixas`, { token: ouvinte, corpo: { musicaId: explicita } });
    const vistaJovem = await chamar(`/playlists/${playlistId}`, { token: jovem });
    ok('RN03', 'Na playlist compartilhada, a faixa explícita fica oculta para o menor', vistaJovem.dados?.ocultas === 1 && !vistaJovem.dados?.faixas.some((f) => f.musica.id === explicita));

    for (const q of ['Q1', 'Q2', 'Q3', 'Q4', 'Q5']) {
      const params = lab.dados.consultas.find((c) => c.id === q).parametros;
      if (q === 'Q3') Object.assign(params, { playlistId, musicaId: outra });
      if (q === 'Q2' || q === 'Q5') params.musicaId = params.musicaId ?? livre;
      const r = await chamar('/admin/lab/executar', { token: admin, corpo: { consulta: q, parametros: params, modo: 'PROFILE' } });
      ok('RNF07', `${q}: plano começa por ${r.dados?.esperado ?? '?'} e não faz varredura completa`, r.status === 200 && r.dados?.atendeEsperado && r.dados?.semVarreduraCompleta, r.dados ? `entrada: ${r.dados.operadoresDeEntrada.join(', ')}; ${r.dados.dbHitsTotal} db hits` : `${r.status} ${r.dados?.mensagem ?? ''}`);
    }

    const eu1 = await chamar('/eu', { token: testeToken });
    const exclusao = await chamar(`/admin/usuarios/${testeId}`, { token: admin, metodo: 'DELETE' });
    const eu2 = await chamar('/eu', { token: testeToken });
    const play2 = await chamar('/reproducoes', { token: testeToken, corpo: { eventoId: randomUUID(), musicaId: livre, segundos: minimo } });
    ok('RNF04', 'Conta excluída perde o acesso na sessão já aberta (401)', eu1.status === 200 && exclusao.status === 204 && eu2.status === 401 && play2.status === 401, `${eu1.status} → exclusão ${exclusao.status} → ${eu2.status}/${play2.status}`);
    if (exclusao.status === 204) limpeza.usuarios.splice(limpeza.usuarios.indexOf(testeId), 1);

    const amostra = async (caminho, n = 30) => { const t = []; for (let i = 0; i < n; i++) t.push((await chamar(caminho, { token: ouvinte })).ms); return t; };
    const musicaRef = lab.dados.consultas.find((c) => c.id === 'Q2').parametros.musicaId ?? livre;
    const tq1 = await amostra('/eu/historico'), tq5 = await amostra(`/musicas/${musicaRef}`), tq2 = await amostra(`/musicas/${musicaRef}/tambem-ouviram`);
    ok('RNF01', 'Q1 (histórico) p95 até 2 s, uso sequencial sem carga', percentil(tq1, 95) <= 2000, `p95 = ${percentil(tq1, 95).toFixed(0)} ms`);
    ok('RNF01', 'Q5 (catálogo) p95 até 2 s, uso sequencial sem carga', percentil(tq5, 95) <= 2000, `p95 = ${percentil(tq5, 95).toFixed(0)} ms`);
    ok('RNF01', 'Q2 (recomendação) p95 até 3 s, uso sequencial sem carga', percentil(tq2, 95) <= 3000, `p95 = ${percentil(tq2, 95).toFixed(0)} ms`);
  } catch (e) {
    ok('—', 'Execução interrompida', false, e.message);
  } finally {
    if (admin) {
      for (const id of limpeza.playlists) await chamar(`/playlists/${id}`, { token: await login('ouvinte@ekko.com'), metodo: 'DELETE' }).catch(() => undefined);
      for (const id of limpeza.musicas.filter(Boolean)) await chamar(`/admin/musicas/${id}`, { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      for (const id of limpeza.albuns.filter(Boolean)) await chamar(`/admin/albuns/${id}`, { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      for (const id of limpeza.artistas.filter(Boolean)) await chamar(`/admin/artistas/${id}`, { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      for (const id of limpeza.usuarios) await chamar(`/admin/usuarios/${id}`, { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      await chamar('/admin/tags/' + encodeURIComponent('[TESTE] Gênero'), { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      await chamar('/admin/dados/recalcular', { token: admin, corpo: {} }).catch(() => undefined);
      await aguardarTarefa(admin).catch(() => undefined);
    }
  }
  const falhas = resultados.filter((r) => !r.passou);
  console.log(`\n${resultados.length - falhas.length} de ${resultados.length} verificações passaram.${pulados.length ? ` ${pulados.length} não executada(s) por falta de dados.` : ''}`);
  if (falhas.length) console.log('Falhas:\n' + falhas.map((f) => `  - [${f.req}] ${f.nome} ${f.detalhe}`).join('\n'));
  console.log('\nObservação: os tempos acima são de uso sequencial. O RNF01 sob carga (50 usuários, p95) é medido pelo k6: testes\\carga.bat\n');
  process.exit(falhas.length ? 1 : 0);
}
principal();
