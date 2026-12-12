import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorApi } from './api/cliente';
import { Aplicacion } from './Aplicacion';
import { SesionProveedor } from './session/Sesion';
import { vigilarLatidos } from './utils/latidos';

const clienteConsultas = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Un 4xx no se arregla reintentando; un corte de red si.
      retry: (intentos, error) =>
        !(error instanceof ErrorApi && error.status < 500) && intentos < 2,
      refetchOnWindowFocus: true,
    },
  },
});

const raiz = document.getElementById('root');
if (!raiz) throw new Error('No se encontro el elemento #root');
vigilarLatidos(raiz);

createRoot(raiz).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <BrowserRouter>
        <SesionProveedor>
          <MotionConfig reducedMotion="user">
            <Aplicacion />
          </MotionConfig>
        </SesionProveedor>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
