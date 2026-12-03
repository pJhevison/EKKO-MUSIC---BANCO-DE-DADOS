import { StrictMode, lazy, Suspense, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
import './estilos.css';
import { ProvedorAuth, ProvedorAvisos, ProvedorBiblioteca, ProvedorConfirmacao, useAuth } from './lib/contextos';
import { ProvedorPlayer } from './lib/player';
import { Estrutura } from './componentes/layout';
import { Carregando } from './componentes/base';
import { Entrar, Cadastro } from './paginas/acesso';
import { Inicio } from './paginas/inicio';
import { Buscar, Genero } from './paginas/buscar';
import { PaginaArtista, PaginaAlbum, PaginaMusica } from './paginas/catalogo';
import { Biblioteca, Curtidas, Historico, PaginaPlaylist } from './paginas/biblioteca';
import { Descobrir } from './paginas/descobrir';
import { Perfil, Ajuda, NaoEncontrada } from './paginas/conta';

const Admin = lazy(() => import('./paginas/admin/admin'));

function Protegida({ children, admin }: { children: ReactNode; admin?: boolean }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation();
  if (carregando) return <div className="tela-cheia"><Carregando texto="Conectando ao EKKO..." /></div>;
  if (!usuario) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;
  if (admin && usuario.perfil !== 'ADMIN') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function SoVisitante({ children }: { children: ReactNode }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation() as any;
  if (carregando) return <div className="tela-cheia"><Carregando /></div>;
  if (usuario) return <Navigate to={local.state?.de ?? '/'} replace />;
  return <>{children}</>;
}

function App() {
  return (
    <Routes>
      <Route path="/entrar" element={<SoVisitante><Entrar /></SoVisitante>} />
      <Route path="/cadastro" element={<SoVisitante><Cadastro /></SoVisitante>} />
      <Route element={<Protegida><Estrutura /></Protegida>}>
        <Route index element={<Inicio />} />
        <Route path="buscar" element={<Buscar />} />
        <Route path="genero/:nome" element={<Genero />} />
        <Route path="descobrir" element={<Descobrir />} />
        <Route path="biblioteca" element={<Biblioteca />} />
        <Route path="curtidas" element={<Curtidas />} />
        <Route path="historico" element={<Historico />} />
        <Route path="playlist/:id" element={<PaginaPlaylist />} />
        <Route path="artista/:id" element={<PaginaArtista />} />
        <Route path="album/:id" element={<PaginaAlbum />} />
        <Route path="musica/:id" element={<PaginaMusica />} />
        <Route path="perfil" element={<Perfil />} />
        <Route path="ajuda" element={<Ajuda />} />
        <Route path="admin/*" element={<Protegida admin><Suspense fallback={<Carregando />}><Admin /></Suspense></Protegida>} />
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProvedorAvisos>
        <ProvedorConfirmacao>
          <ProvedorAuth>
            <ProvedorBiblioteca>
              <ProvedorPlayer>
                <App />
              </ProvedorPlayer>
            </ProvedorBiblioteca>
          </ProvedorAuth>
        </ProvedorConfirmacao>
      </ProvedorAvisos>
    </BrowserRouter>
  </StrictMode>,
);
