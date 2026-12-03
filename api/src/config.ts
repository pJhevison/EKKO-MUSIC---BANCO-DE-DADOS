import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';

function segredoJwt(pastaMidia: string) {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const arquivo = path.join(pastaMidia, '.segredo-jwt');
  try {
    if (fs.existsSync(arquivo)) return fs.readFileSync(arquivo, 'utf8').trim();
    fs.mkdirSync(pastaMidia, { recursive: true });
    const novo = randomBytes(48).toString('hex');
    fs.writeFileSync(arquivo, novo, { mode: 0o600 });
    return novo;
  } catch {
    return randomBytes(48).toString('hex');
  }
}
function minimoSegundos() {
  const n = Number(process.env.MINIMO_SEGUNDOS);
  return Number.isInteger(n) && n >= 1 && n <= 600 ? n : 30;
}
const pastaMidia = path.resolve(process.env.PASTA_MIDIA ?? path.join(process.cwd(), 'midia'));

export const config = {
  porta: Number(process.env.PORT ?? 3000),
  neo4j: {
    uri: process.env.NEO4J_URI ?? 'bolt://localhost:7687',
    usuario: process.env.NEO4J_USER ?? 'neo4j',
    senha: process.env.NEO4J_PASSWORD ?? 'ekkomusic2026',
  },
  jwt: {
    segredo: segredoJwt(pastaMidia),
    expiracao: '1h',
  },
  bcryptCusto: 10,
  fuso: 'America/Manaus',
  pastaMidia,
  pastaMusicasLocais: path.resolve(process.env.PASTA_MUSICAS_LOCAIS ?? path.join(process.cwd(), '..', 'musicas-locais')),
  importarCatalogoExterno: (process.env.IMPORTAR_CATALOGO_EXTERNO ?? 'true') !== 'false',
  criarDadosDemo: (process.env.CRIAR_DADOS_DEMO ?? 'true') !== 'false',
  audiusApp: 'EKKO_MUSIC_UFAM',
  minimoSegundos: minimoSegundos(),
};
