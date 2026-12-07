import { useEffect, useState } from 'react';
import { Lock, LogOut, Package, FileText, History, BarChart3, AlertCircle } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import InventoryTab from '../components/admin/InventoryTab';
import QuoterTab from '../components/admin/QuoterTab';
import HistoryTab from '../components/admin/HistoryTab';
import SalesFinanceTab from '../components/admin/SalesFinanceTab';

export default function AdminPage() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'quoter' | 'history'
  const [historyRefresh, setHistoryRefresh] = useState(0);

  useEffect(() => {
    document.title = 'Centro de Operaciones ERP | REP Admin';
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setSubmitting(true);
    setLoginError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setLoginError(error.message);
    setSubmitting(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-red-800 text-sm flex gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <div>Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` para usar el panel `/admin`.</div>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-gray-500">Verificando sesión...</div>;
  }

  if (!session) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-gray-200 p-8 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-[#E31E24] mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-heading font-black text-[#1F2937] mb-1">
            Centro de Operaciones REP
          </h1>
          <p className="text-sm text-gray-500 mb-6">
            Inicia sesión con tu cuenta autorizada de Supabase Auth.
          </p>

          <form onSubmit={handleLogin} className="space-y-4 text-sm">
            <div>
              <label className="block font-semibold mb-1">Correo electrónico</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@reppartsve.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Contraseña</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>

            {loginError && <p className="text-xs font-semibold text-[#E31E24]">{loginError}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white font-bold transition"
            >
              {submitting ? 'Ingresando...' : 'Ingresar al ERP'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: 'inventory', label: 'Inventario & Almacén', icon: Package },
    { id: 'quoter', label: 'Cotizador / Nota de Venta PDF', icon: FileText },
    { id: 'history', label: 'Historial de Documentos y Kardex', icon: History },
    { id: 'finance', label: 'Ventas & Finanzas', icon: BarChart3 },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-heading font-black text-[#1F2937]">
            Centro de Operaciones Privado
          </h1>
          <p className="text-xs text-gray-500">Sesión activa: {session.user.email}</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-300 hover:bg-gray-50 text-xs font-bold text-gray-700 self-start"
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar Sesión</span>
        </button>
      </div>

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-4 mb-6">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition ${
                active
                  ? 'bg-[#1F2937] text-white shadow-sm'
                  : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#E31E24]' : 'text-gray-500'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'inventory' && <InventoryTab />}
      {activeTab === 'quoter' && (
        <QuoterTab onDocumentProcessed={() => setHistoryRefresh((n) => n + 1)} />
      )}
      {activeTab === 'history' && <HistoryTab refreshSignal={historyRefresh} />}
      {activeTab === 'finance' && (
        <SalesFinanceTab
          refreshSignal={historyRefresh}
          onDocumentChanged={() => setHistoryRefresh((n) => n + 1)}
        />
      )}
    </div>
  );
}
