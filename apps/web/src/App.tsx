import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { ShaderBackdrop, shaderState } from './components/effects/ShaderBackdrop';
import { CustomCursor } from './components/effects/CustomCursor';
import { HomePage } from './pages/HomePage';
import { PitchPage } from './pages/PitchPage';
import { CatalogPage } from './pages/CatalogPage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { ConvertPage } from './pages/ConvertPage';
import { DoctorPage } from './pages/DoctorPage';
import { EditorPage } from './pages/EditorPage';
import { PublishPage } from './pages/PublishPage';
import { AdminPage } from './pages/AdminPage';
import { DocsPage } from './pages/DocsPage';

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger);
}

function AppShell() {
  const location = useLocation();

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let lenis: Lenis | null = null;
    try {
      lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });

      lenis.on('scroll', (e: { progress?: number; velocity?: number }) => {
        shaderState.scrollProgress = e.progress ?? 0;
        shaderState.velocity = e.velocity ?? 0;
        ScrollTrigger.update();
      });

      shaderState.scrollToTop = () => {
        lenis?.scrollTo(0, { duration: 1.2 });
      };

      const tickerFn = (t: number) => lenis?.raf(t * 1000);
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);

      return () => {
        gsap.ticker.remove(tickerFn);
        lenis?.destroy();
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    shaderState.scrollProgress = 0;
    shaderState.velocity = 0;
    shaderState.darkMix = 0;
    shaderState.isPitchRoute = location.pathname === '/pitch';
    window.scrollTo?.(0, 0);
    ScrollTrigger.refresh();
  }, [location.pathname]);

  const isPitch = location.pathname === '/pitch';

  return (
    <div className="relative min-h-screen text-[#111111]">
      {!isPitch && <ShaderBackdrop />}
      <CustomCursor />
      <Navbar />
      <main className="relative z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
          >
            <Routes location={location}>
              <Route path="/" element={<HomePage />} />
              <Route path="/pitch" element={<PitchPage />} />
              <Route path="/catalog" element={<CatalogPage />} />
              <Route path="/items/:name" element={<ItemDetailPage />} />
              <Route path="/editor" element={<EditorPage />} />
              <Route path="/convert" element={<ConvertPage />} />
              <Route path="/doctor" element={<DoctorPage />} />
              <Route path="/publish" element={<PublishPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/docs" element={<DocsPage />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

export function AppRoutes() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
