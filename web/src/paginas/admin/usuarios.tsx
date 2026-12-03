import { useState } from 'react';
import { Pencil, Plus, Trash2, Search } from 'lucide-react';
import { api, dataHora, numero } from '../../lib/api';
import { useAuth, useAviso, useConfirmar, useDados } from '../../lib/contextos';
import { Cabecalho, Carregando, Erro, Modal, Paginacao } from '../../componentes/base';

export function AdminUsuarios() {
  const { usuario: eu } = useAuth();
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const [carga, setCarga] = useState(false);
  const { dados, carregando, erro, recarregar } = useDados<any>(`/admin/usuarios?busca=${encodeURIComponent(busca)}&pagina=${pagina}&carga=${carga}`);
  const [editando, setEditando] = useState<any | null>(null);
  const confirmar = useConfirmar();
  const avisar = useAviso();
  const excluir = async (u: any) => {
    if (!(await confirmar({ titulo: `Excluir ${u.nome}?`, mensagem: 'O usuário, seu histórico, curtidas e as playlists que ele criou serão removidos (DETACH DELETE). Esta ação não pode ser desfeita.', confirmar: 'Excluir usuário', perigo: true }))) return;
    try { await api(`/admin/usuarios/${u.id}`, { metodo: 'DELETE' }); avisar('Usuário excluído'); recarregar(); } catch (e: any) { avisar(e.message, 'erro'); }
  };
  return (
    <>
      <Cabecalho titulo="Usuários" subtitulo={dados ? `${numero(dados.total)} usuários` : undefined}
        acoes={<button className="botao botao-primario" onClick={() => setEditando({})}><Plus size={16} /> Novo usuário</button>} />
      <div className="filtros">
        <label className="campo-busca"><Search size={16} /><input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar por nome ou e-mail" aria-label="Buscar usuários" /></label>
        <label className="alternador"><input type="checkbox" checked={carga} onChange={(e) => { setCarga(e.target.checked); setPagina(1); }} /> Mostrar usuários da carga sintética</label>
      </div>
      {carregando && !dados ? <Carregando /> : erro ? <Erro texto={erro} tentar={recarregar} /> : (
        <div className="tabela-rolagem">
          <table className="tabela">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Idade</th><th>Reproduções</th><th>Playlists</th><th>Última atividade</th><th><span className="sr">Ações</span></th></tr></thead>
            <tbody>
              {dados.itens.map((u: any) => (
                <tr key={u.id}>
                  <td>{u.nome}{u.demo && <span className="selo selo-suave">demo</span>}{u.carga && <span className="selo selo-suave">carga</span>}</td>
                  <td>{u.email}</td>
                  <td><span className={`selo ${u.perfil === 'ADMIN' ? 'selo-admin' : 'selo-suave'}`}>{u.perfil === 'ADMIN' ? 'Administrador' : 'Usuário'}</span></td>
                  <td>{u.idade}{!u.maior && <span className="selo selo-suave" title="Conteúdo explícito oculto">menor</span>}</td>
                  <td>{numero(u.reproducoes)}</td><td>{u.playlists}</td>
                  <td className="texto-suave">{dataHora(u.ultimaAtividadeEm)}</td>
                  <td className="acoes-linha">
                    <button className="icone-botao" onClick={() => setEditando(u)} aria-label={`Editar ${u.nome}`}><Pencil size={16} /></button>
                    <button className="icone-botao perigo" onClick={() => excluir(u)} disabled={u.id === eu?.id} aria-label={`Excluir ${u.nome}`} title={u.id === eu?.id ? 'Você não pode excluir a própria conta' : 'Excluir'}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dados && <Paginacao pagina={pagina} total={dados.total} tamanho={dados.tamanho} aoMudar={setPagina} />}
      {editando && <FormUsuario u={editando} fechar={() => setEditando(null)} salvo={recarregar} />}
    </>
  );
}

function FormUsuario({ u, fechar, salvo }: { u: any; fechar: () => void; salvo: () => void }) {
  const novo = !u.id;
  const [d, setD] = useState({ nome: u.nome ?? '', email: u.email ?? '', dataNascimento: u.dataNascimento ?? '', perfil: u.perfil ?? 'USUARIO', senha: '' });
  const [erro, setErro] = useState('');
  const avisar = useAviso();
  const salvar = async () => {
    setErro('');
    try {
      const corpo: any = { ...d }; if (!corpo.senha) delete corpo.senha;
      await api(novo ? '/admin/usuarios' : `/admin/usuarios/${u.id}`, { metodo: novo ? 'POST' : 'PUT', corpo });
      avisar(novo ? 'Usuário criado' : 'Usuário atualizado'); salvo(); fechar();
    } catch (e: any) { setErro(e.message); }
  };
  const campo = (k: keyof typeof d) => ({ value: d[k], onChange: (e: any) => setD({ ...d, [k]: e.target.value }) });
  return (
    <Modal titulo={novo ? 'Novo usuário' : `Editar ${u.nome}`} aoFechar={fechar} rodape={<><button className="botao botao-fantasma" onClick={fechar}>Cancelar</button><button className="botao botao-primario" onClick={salvar}>{novo ? 'Criar usuário' : 'Salvar'}</button></>}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <label htmlFor="u-nome">Nome</label><input id="u-nome" {...campo('nome')} required />
        <label htmlFor="u-email">E-mail</label><input id="u-email" type="email" {...campo('email')} required />
        <label htmlFor="u-nasc">Data de nascimento</label><input id="u-nasc" type="date" {...campo('dataNascimento')} required />
        <label htmlFor="u-perfil">Perfil</label>
        <select id="u-perfil" {...campo('perfil')}><option value="USUARIO">Usuário</option><option value="ADMIN">Administrador</option></select>
        <label htmlFor="u-senha">{novo ? 'Senha inicial' : 'Nova senha (deixe em branco para manter)'}</label>
        <input id="u-senha" type="password" {...campo('senha')} minLength={6} required={novo} autoComplete="new-password" />
        {erro && <p className="erro-form" role="alert">{erro}</p>}
      </form>
    </Modal>
  );
}
