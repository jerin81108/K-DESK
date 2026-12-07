import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { ConvertPage } from './pages/ConvertPage';
import { DoctorPage } from './pages/DoctorPage';
import { EditorPage } from './pages/EditorPage';
import { PublishPage } from './pages/PublishPage';
import { AdminPage } from './pages/AdminPage';
import { DocsPage } from './pages/DocsPage';

export function AppRoutes() {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-[#FAFAFC] text-[#111111]">
        <Navbar />
        <main>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/items/:name" element={<ItemDetailPage />} />
            <Route path="/editor" element={<EditorPage />} />
            <Route path="/convert" element={<ConvertPage />} />
            <Route path="/doctor" element={<DoctorPage />} />
            <Route path="/publish" element={<PublishPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/docs" element={<DocsPage />} />
          </Routes>
        </main>
      </div>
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
