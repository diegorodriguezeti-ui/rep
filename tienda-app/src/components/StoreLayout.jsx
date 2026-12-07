import { Link, useLocation } from 'react-router-dom';
import { PhoneCall, ArrowLeft, MapPin } from 'lucide-react';
import { WHATSAPP_NUMBER, WHATSAPP_DISPLAY } from '../utils/parts';

export default function StoreLayout({ children }) {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#1F2937]">
      {/* Header Corporativo REP */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <Link to="/tienda" className="flex items-center gap-3 shrink-0 group">
              <img
                src="/LOGO.png"
                alt="REP - Rodriguez Equipment Parts"
                className="h-10 sm:h-11 w-auto object-contain transition-transform group-hover:scale-105"
              />
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="text-xl font-black tracking-tight leading-none text-[#1F2937] font-heading group-hover:text-[#E31E24] transition-colors">
                    REP
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#E31E24] text-white text-[10px] font-tech font-bold uppercase tracking-wider">
                    {isAdmin ? 'ERP Admin' : 'Store'}
                  </span>
                </div>
                <span className="text-[10px] sm:text-[11px] font-tech font-bold uppercase tracking-wider text-gray-500 leading-tight mt-0.5">
                  Rodriguez Equipment Parts
                </span>
              </div>
            </Link>

            <nav className="flex items-center gap-3 sm:gap-5">
              <a
                href="/"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-gray-600 hover:text-[#E31E24] transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Volver a Inicio</span>
              </a>

              <Link
                to="/tienda"
                className={`text-xs sm:text-sm font-semibold transition ${
                  location.pathname === '/tienda'
                    ? 'text-[#E31E24]'
                    : 'text-gray-700 hover:text-[#E31E24]'
                }`}
              >
                Catálogo
              </Link>

              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E31E24] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-bold shadow-sm transition"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{WHATSAPP_DISPLAY}</span>
              </a>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-[#1F2937] text-gray-300 border-t border-gray-800 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <span className="font-heading font-black text-white">REP</span>
            <span>· Rodriguez Equipment Parts</span>
          </div>
          <div className="flex items-center gap-2 text-gray-400">
            <MapPin className="w-4 h-4 text-[#E31E24]" />
            <span>Maracaibo, Edo. Zulia · Envíos a toda Venezuela</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
