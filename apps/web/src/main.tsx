import './fuentes.css';
import './index.css';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorApi, esFallaDeRed } from './api/cliente';
import { AvisoConexion } from './layout/AvisoConexion';
import { Aplicacion } from './Aplicacion';
import { LimiteDeError } from './layout/LimiteDeError';
import { precargarRuta } from './rutas';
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
    mutations: {
      // Sin conexión, lo que se guarda queda en pausa y sale solo al volver la señal (modo
      // 'online' de React Query). Si falla por la red y el navegador ya sabe que está sin
      // conexión, se reintenta al volver. Con conexión aparente no: el envío pudo llegar y
      // repetirlo duplicaría (un evento, un trámite); la persona ve el error y reintenta.
      retry: (intentos, error) => esFallaDeRed(error) && !onlineManager.isOnline() && intentos < 3,
    },
  },
});

const raiz = document.getElementById('root');
if (!raiz) throw new Error('No se encontro el elemento #root');
vigilarLatidos(raiz);
// El JS de la pantalla con que se abre, ya, en paralelo con la sesion (ver rutas.ts).
precargarRuta(window.location.pathname);

createRoot(raiz).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <BrowserRouter>
        <SesionProveedor>
          {/*
            Las animaciones basicas van en el paquete principal: sin ellas, lo que entra con
            `initial` quedaria invisible hasta que llegaran. Las de layout (el indicador de la
            navegacion) llegan aparte (Marco). strict: un `motion.` suelto, que traeria todo
            motion, falla.
          */}
          <LazyMotion features={domAnimation} strict>
            <MotionConfig reducedMotion="user">
              <LimiteDeError completa>
                <Aplicacion />
              </LimiteDeError>
              <AvisoConexion />
            </MotionConfig>
          </LazyMotion>
        </SesionProveedor>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
