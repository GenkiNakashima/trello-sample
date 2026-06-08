import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { LayoutGrid, BarChart2, LogOut, User, Layers } from 'lucide-react';

export default function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<any>(null);
  
  // Set default workspace ID (which we'll use in our seed data)
  const defaultWorkspaceId = '00000000-0000-0000-0000-000000000001';
  const [workspaceId, setWorkspaceId] = useState(
    localStorage.getItem('workspaceId') || defaultWorkspaceId
  );

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('workspaceId');
    navigate('/login');
  };

  const activeClass = "flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 font-medium transition-all";
  const inactiveClass = "flex items-center gap-2 px-4 py-2 rounded-xl text-dark-muted hover:text-white border border-transparent hover:border-dark-border transition-all";

  return (
    <header className="glass-panel sticky top-0 z-40 border-b border-dark-border px-6 py-4 flex items-center justify-between">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <Link to="/boards" className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-500/20">
            <Layers size={20} />
          </div>
          <span className="font-bold text-white text-lg tracking-tight hover:text-blue-400 transition-colors">
            task-mana
          </span>
        </Link>
        <span className="hidden md:inline text-xs bg-dark-border text-dark-muted px-2.5 py-1 rounded-full font-semibold border border-dark-border">
          Research Env
        </span>
      </div>

      {/* Nav Link */}
      <nav className="flex items-center gap-2">
        <Link
          to="/boards"
          className={location.pathname.startsWith('/boards') ? activeClass : inactiveClass}
        >
          <LayoutGrid size={18} />
          <span>ボード一覧</span>
        </Link>
        <Link
          to={`/workspaces/${workspaceId}/dashboard`}
          className={location.pathname.includes('/dashboard') ? activeClass : inactiveClass}
        >
          <BarChart2 size={18} />
          <span>統計ダッシュボード</span>
        </Link>
      </nav>

      {/* User Info & Actions */}
      <div className="flex items-center gap-4">
        {user && (
          <div className="hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl border border-dark-border bg-dark-card/50">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center border border-indigo-500/20 font-bold text-sm">
              {user.avatar_url ? (
                <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover rounded-lg" />
              ) : (
                user.name[0].toUpperCase()
              )}
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-white leading-tight">{user.name}</p>
              <p className="text-[10px] text-dark-muted leading-tight">{user.email}</p>
            </div>
          </div>
        )}

        <button
          onClick={handleLogout}
          className="p-2.5 rounded-xl border border-red-500/10 hover:border-red-500/30 text-red-400 hover:text-red-300 hover:bg-red-500/5 transition-all active:scale-95"
          title="ログアウト"
        >
          <LogOut size={20} />
        </button>
      </div>
    </header>
  );
}
