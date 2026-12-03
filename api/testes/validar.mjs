import { randomUUID } from 'node:crypto';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000/api';
const resultados = [];
const ok = (req, nome, passou, detalhe = '') => { resultados.push({ req, nome, passou, detalhe }); console.log(`${passou ? '  OK  ' : ' FALHA'}  [${req}] ${nome}${detalhe ? ` — ${detalhe}` : ''}`); };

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
  const limpeza = { musicas: [], artistas: [], playlists: [], usuarios: [] };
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

    const ev = randomUUID();
    const curto = await chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: randomUUID(), musicaId: livre, segundos: 12 } });
    ok('RN01', 'Reprodução de 12 s é descartada (204)', curto.status === 204, `${curto.status}`);
    const valido = await chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: ev, musicaId: livre, segundos: 45 } });
    ok('RN01', 'Reprodução de 45 s é registrada (201)', valido.status === 201, `${valido.status}`);
    const reenvio = await chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: ev, musicaId: livre, segundos: 45 } });
    ok('RNF03', 'Reenvio com o mesmo eventoId não conta de novo (200 duplicado)', reenvio.status === 200 && reenvio.dados?.status === 'duplicado', `${reenvio.status}`);
    const paralelos = await Promise.all(Array.from({ length: 5 }, () => chamar('/reproducoes', { token: ouvinte, corpo: { eventoId: ev, musicaId: livre, segundos: 45 } })));
    ok('RNF05', '5 reenvios simultâneos do mesmo evento: nenhum é contado', paralelos.every((p) => p.status === 200));
    const hist = await chamar('/eu/historico', { token: ouvinte });
    const vezes = (hist.dados ?? []).filter((x) => x.musica.id === livre).length;
    ok('RF08', 'Q1: a música aparece uma única vez no histórico', vezes === 1, `${vezes} ocorrência(s)`);
    const q4 = await chamar(`/admin/estatisticas?dias=1&artistaId=${artistaId}`, { token: admin });
    const hoje = (q4.dados ?? []).reduce((s, x) => s + x.reproducoes, 0);
    ok('RF13', 'Q4: EstatisticaDiaria do artista contou exatamente 1 reprodução', hoje === 1, `${hoje}`);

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
      for (const id of limpeza.artistas) await chamar(`/admin/artistas/${id}`, { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      for (const id of limpeza.usuarios) await chamar(`/admin/usuarios/${id}`, { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      await chamar('/admin/tags/' + encodeURIComponent('[TESTE] Gênero'), { token: admin, metodo: 'DELETE' }).catch(() => undefined);
      await chamar('/admin/dados/recalcular', { token: admin, corpo: {} }).catch(() => undefined);
    }
  }
  const falhas = resultados.filter((r) => !r.passou);
  console.log(`\n${resultados.length - falhas.length} de ${resultados.length} verificações passaram.`);
  if (falhas.length) console.log('Falhas:\n' + falhas.map((f) => `  - [${f.req}] ${f.nome} ${f.detalhe}`).join('\n'));
  console.log('\nObservação: os tempos acima são de uso sequencial. O RNF01 sob carga (50 usuários, p95) é medido pelo k6: testes\\carga.bat\n');
  process.exit(falhas.length ? 1 : 0);
}
principal();
