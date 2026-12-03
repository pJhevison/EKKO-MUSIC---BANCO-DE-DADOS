import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../lib/contextos';
import { Marca } from '../componentes/visual';

function Lateral() {
  return (
    <div className="acesso-arte" aria-hidden>
      <div className="acesso-ondas">{Array.from({ length: 6 }, (_, i) => <span key={i} style={{ animationDelay: `${i * 0.9}s` }} />)}</div>
      <div className="acesso-frase">
        <p>Toda música<br />deixa um eco.</p>
        <small>O EKKO liga quem ouve, o que se ouve e quem cria. É assim que ele sabe o que tocar a seguir.</small>
      </div>
    </div>
  );
}

function CampoSenha({ valor, mudar, id, autoComplete }: { valor: string; mudar: (v: string) => void; id: string; autoComplete: string }) {
  const [ver, setVer] = useState(false);
  return (
    <div className="campo-senha">
      <input id={id} type={ver ? 'text' : 'password'} value={valor} onChange={(e) => mudar(e.target.value)} required minLength={id === 'senha-cadastro' ? 6 : 1} autoComplete={autoComplete} />
      <button type="button" className="icone-botao" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'}>{ver ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </div>
  );
}

export function Entrar() {
  const { entrar } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setEnviando(true);
    try { await entrar(email, senha); } catch (x: any) { setErro(x.message); } finally { setEnviando(false); }
  };
  const preencher = (e: string) => { setEmail(e); setSenha('Ekko@2026'); };
  return (
    <div className="acesso">
      <Lateral />
      <div className="acesso-form-area">
        <Marca />
        <form className="acesso-form" onSubmit={enviar} noValidate={false}>
          <h1>Entrar</h1>
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
          <label htmlFor="senha">Senha</label>
          <CampoSenha id="senha" valor={senha} mudar={setSenha} autoComplete="current-password" />
          {erro && <p className="erro-form" role="alert">{erro}</p>}
          <button className="botao botao-primario botao-largo" disabled={enviando}>{enviando ? <Loader2 className="girando" size={18} /> : 'Entrar'}</button>
          <p className="texto-suave">Ainda não tem conta? <Link to="/cadastro">Cadastre-se</Link></p>
        </form>
        <details className="contas-demo">
          <summary>Contas de demonstração</summary>
          <p className="texto-suave pequeno">Senha de todas: <code>Ekko@2026</code></p>
          <div className="contas-demo-lista">
            <button type="button" onClick={() => preencher('admin@ekko.com')}><strong>Administrador</strong><span>admin@ekko.com</span></button>
            <button type="button" onClick={() => preencher('ouvinte@ekko.com')}><strong>Ouvinte, 25 anos</strong><span>ouvinte@ekko.com</span></button>
            <button type="button" onClick={() => preencher('jovem@ekko.com')}><strong>Ouvinte, 15 anos</strong><span>jovem@ekko.com</span></button>
          </div>
        </details>
      </div>
    </div>
  );
}

export function Cadastro() {
  const { cadastrar } = useAuth();
  const navegar = useNavigate();
  const [d, setD] = useState({ nome: '', email: '', senha: '', dataNascimento: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const hoje = new Date().toISOString().slice(0, 10);
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro('');
    if (d.senha.length < 6) return setErro('A senha deve ter pelo menos 6 caracteres.');
    setEnviando(true);
    try { await cadastrar(d); navegar('/'); } catch (x: any) { setErro(x.message); } finally { setEnviando(false); }
  };
  const campo = (k: keyof typeof d) => ({ value: d[k], onChange: (e: any) => setD({ ...d, [k]: e.target.value }) });
  return (
    <div className="acesso">
      <Lateral />
      <div className="acesso-form-area">
        <Marca />
        <form className="acesso-form" onSubmit={enviar}>
          <h1>Criar conta</h1>
          <label htmlFor="nome">Nome</label>
          <input id="nome" {...campo('nome')} required minLength={2} maxLength={80} autoComplete="name" autoFocus />
          <label htmlFor="email-c">E-mail</label>
          <input id="email-c" type="email" {...campo('email')} required autoComplete="email" />
          <label htmlFor="senha-cadastro">Senha</label>
          <CampoSenha id="senha-cadastro" valor={d.senha} mudar={(v) => setD({ ...d, senha: v })} autoComplete="new-password" />
          <small className="texto-suave">Use pelo menos 6 caracteres.</small>
          <label htmlFor="nasc">Data de nascimento</label>
          <input id="nasc" type="date" max={hoje} {...campo('dataNascimento')} required />
          <small className="texto-suave">Usada para a classificação etária: conteúdo explícito fica oculto para menores de 18 anos.</small>
          {erro && <p className="erro-form" role="alert">{erro}</p>}
          <button className="botao botao-primario botao-largo" disabled={enviando}>{enviando ? <Loader2 className="girando" size={18} /> : 'Criar conta'}</button>
          <p className="texto-suave">Já tem conta? <Link to="/entrar">Entrar</Link></p>
        </form>
      </div>
    </div>
  );
}
