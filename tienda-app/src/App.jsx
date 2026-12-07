import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import StoreLayout from './components/StoreLayout';
import CatalogPage from './pages/CatalogPage';
import PartDetailPage from './pages/PartDetailPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  return (
    <BrowserRouter>
      <StoreLayout>
        <Routes>
          <Route path="/tienda" element={<CatalogPage />} />
          <Route path="/repuesto/:part_number" element={<PartDetailPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/tienda" replace />} />
        </Routes>
      </StoreLayout>
    </BrowserRouter>
  );
}
