import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import Login from './pages/Login';
import ShopChat from './components/ShopChat';
import Layout from './components/layout/Layout';
const Overview = lazy(() => import('./pages/Overview'));
const Products = lazy(() => import('./pages/Products'));
const Purchases = lazy(() => import('./pages/Purchases'));
const Sellers = lazy(() => import('./pages/Sellers'));
const Contacts = lazy(() => import('./pages/Contacts'));
const Customers = lazy(() => import('./pages/Customers'));
const CustomerDetail = lazy(() => import('./pages/CustomerDetail'));
const Sales = lazy(() => import('./pages/Sales'));
const InvoiceDetail = lazy(() => import('./pages/InvoiceDetail'));
const DownloadApp = lazy(() => import('./pages/DownloadApp'));
// Everything except /login needs the admin to be signed in; data is only fetched once they are.
function RequireAuth() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return (
    <DataProvider>
      <Outlet />
      <ShopChat />
    </DataProvider>
  );
}
export default function App() {
  return (
    <Suspense fallback={<div role="status" className="p-4 text-slate-500">Loading...</div>}>
    <Routes>
      <Route path="/download" element={<DownloadApp />} />
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
      <Route element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="products" element={<Navigate to="/products/selling" replace />} />
        <Route path="products/add" element={<Products key="manage" mode="manage" />} />
        <Route path="products/selling" element={<Products key="selling" mode="selling" />} />
        <Route path="products/purchase" element={<Products key="purchase" mode="purchase" />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="customers" element={<Navigate to="/customers/buyers" replace />} />
        <Route path="customers/add" element={<Contacts />} />
        <Route path="customers/buyers" element={<Customers />} />
        <Route path="customers/sellers" element={<Sellers />} />
        <Route path="customers/:id" element={<CustomerDetail />} />
        <Route path="sales" element={<Sales />} />
        <Route path="sales/:id" element={<InvoiceDetail />} />
        <Route path="*" element={<div className="py-20 text-center text-slate-500">Page not found</div>} />
      </Route>
      </Route>
    </Routes>
    </Suspense>
  );
}
