import { useState } from 'react';
import { Link } from 'react-router';
import { api, numero } from '../lib/api';
import { useAuth, useAviso } from '../lib/contextos';
import { usePlayer } from '../lib/player';
import { Cabecalho, Capa, Vazio } from '../componentes/base';

export function Perfil() {
  const { usuario, recarregar } = useAuth();
  const avisar = useAviso();
  const [nome, setNome] = useState(usuario?.nome ?? '');
  const [email, setEmail] = useState(usuario?.email ?? '');
  const [senhas, setSenhas] = useState({ senhaAtual: '', novaSenha: '', confirmar: '' });
  const [erroDados, setErroDados] = useState('');
  const [erroSenha, setErroSenha] = useState('');
  if (!usuario) return null;
  const e = usuario.estatisticas;
  const salvar = async () => {
    setErroDados('');
    try { await api('/eu', { metodo: 'PUT', corpo: { nome, email } }); await recarregar(); avisar('Dados atualizados'); }
    catch (x: any) { setErroDados(x.message); }
  };
  const trocarSenha = async () => {
    setErroSenha('');
    if (senhas.novaSenha !== senhas.confirmar) return setErroSenha('A confirmação não corresponde à nova senha.');
    try { await api('/eu/senha', { metodo: 'PUT', corpo: { senhaAtual: senhas.senhaAtual, novaSenha: senhas.novaSenha } }); setSenhas({ senhaAtual: '', novaSenha: '', confirmar: '' }); avisar('Senha alterada'); }
    catch (x: any) { setErroSenha(x.message); }
  };
  return (
    <div className="pagina">
      <header className="hero">
        <Capa redonda icone="artista" className="hero-capa" />
        <div className="hero-textos">
          <span className="hero-tipo">{usuario.perfil === 'ADMIN' ? 'Administrador' : 'Perfil'}</span>
          <h1 className="hero-titulo">{usuario.nome}</h1>
          <p className="texto-suave">{numero(e?.reproducoes)} reproduções válidas, {numero(e?.minutos)} minutos ouvidos, {e?.playlists} playlists, {e?.curtidas} curtidas, seguindo {e?.seguindo} artistas</p>
        </div>
      </header>
      <div className="duas-colunas">
        <form className="formulario cartao-form" onSubmit={(x) => { x.preventDefault(); salvar(); }}>
          <h2>Seus dados</h2>
          <label htmlFor="p-nome">Nome</label>
          <input id="p-nome" value={nome} onChange={(x) => setNome(x.target.value)} required minLength={2} />
          <label htmlFor="p-email">E-mail</label>
          <input id="p-email" type="email" value={email} onChange={(x) => setEmail(x.target.value)} required />
          <label>Data de nascimento</label>
          <p className="valor-fixo">{new Date(usuario.dataNascimento + 'T12:00').toLocaleDateString('pt-BR')}, {usuario.idade} anos</p>
          <small className="texto-suave">{usuario.maior ? 'Conteúdo explícito liberado.' : 'Conteúdo explícito oculto (menor de 18 anos).'} Para corrigir a data, fale com um administrador.</small>
          {erroDados && <p className="erro-form" role="alert">{erroDados}</p>}
          <button className="botao botao-primario">Salvar dados</button>
        </form>
        <form className="formulario cartao-form" onSubmit={(x) => { x.preventDefault(); trocarSenha(); }}>
          <h2>Alterar senha</h2>
          <label htmlFor="s-atual">Senha atual</label>
          <input id="s-atual" type="password" value={senhas.senhaAtual} onChange={(x) => setSenhas({ ...senhas, senhaAtual: x.target.value })} required autoComplete="current-password" />
          <label htmlFor="s-nova">Nova senha</label>
          <input id="s-nova" type="password" value={senhas.novaSenha} onChange={(x) => setSenhas({ ...senhas, novaSenha: x.target.value })} required minLength={6} autoComplete="new-password" />
          <label htmlFor="s-conf">Confirme a nova senha</label>
          <input id="s-conf" type="password" value={senhas.confirmar} onChange={(x) => setSenhas({ ...senhas, confirmar: x.target.value })} required minLength={6} autoComplete="new-password" />
          {erroSenha && <p className="erro-form" role="alert">{erroSenha}</p>}
          <button className="botao botao-contorno">Alterar senha</button>
        </form>
      </div>
    </div>
  );
}

const perguntas = (minimo: number): [string, string][] => [
  ['Como toco uma música?', 'Clique no botão de play que aparece sobre a capa, dê dois cliques na linha da música ou selecione a linha e pressione Enter. A barra de espaço pausa e retoma.'],
  ['Por que uma música não apareceu no meu histórico?', `Uma reprodução só é contabilizada quando a música é ouvida por pelo menos ${minimo} segundos. Avançar a barra não soma tempo. O painel “Tocando agora” mostra quanto tempo já contou.`],
  ['O que é uma prévia?', `Faixas marcadas como “Prévia” vêm da Deezer, que libera só 30 segundos para aplicativos externos. Elas entram no histórico quando atingem o tempo mínimo de ${minimo} segundos. As faixas completas vêm do Audius ou de arquivos enviados pela equipe.`],
  ['Como funciona uma playlist colaborativa?', 'O dono convida pessoas pelo e-mail. Colaboradores podem adicionar e remover músicas. Só o dono pode reordenar, renomear, excluir e gerenciar colaboradores. A mesma música nunca entra duas vezes.'],
  ['Por que algumas músicas não aparecem para mim?', 'Músicas com conteúdo explícito ficam ocultas para perfis com menos de 18 anos, em todas as telas: busca, playlists, recomendações e histórico.'],
  ['Como são feitas as recomendações?', 'O EKKO guarda quem ouviu o quê como ligações em um grafo (Neo4j). Para recomendar, ele parte das músicas que você ouve, chega a outras pessoas que ouviram as mesmas músicas e volta ao que elas também ouvem. Veja o desenho em Descobrir, “Sua constelação”.'],
  ['O que é o “Banco ao vivo”?', 'É o botão com o ícone de banco de dados no player. Ele mostra cada consulta Cypher que suas ações disparam no Neo4j, com tempo de execução e parâmetros.'],
  ['Atalhos de teclado', 'Barra de espaço: tocar ou pausar. Alt + seta para a direita: próxima faixa. Alt + seta para a esquerda: faixa anterior. Esc: fecha menus e janelas.'],
];

export function Ajuda() {
  const { minimo } = usePlayer();
  return (
    <div className="pagina pagina-estreita">
      <Cabecalho titulo="Ajuda" subtitulo="Respostas rápidas sobre o EKKO Music." />
      <div className="perguntas">
        {perguntas(minimo).map(([p, r]) => <details key={p} className="pergunta"><summary>{p}</summary><p>{r}</p></details>)}
      </div>
    </div>
  );
}

export function NaoEncontrada() {
  return <div className="pagina"><Vazio titulo="Página não encontrada" texto="O endereço pode ter mudado ou o conteúdo foi removido." acao={<Link to="/" className="botao botao-primario">Voltar ao início</Link>} /></div>;
}
