import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';
import { LogIn, Key, Mail, ShieldAlert } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      
      // Default to workspace boards, in a real app we would load actual workspaces.
      // We will default to a workspace ID. Since our seed script uses static UUIDs or we can discover one,
      // let's redirect to `/boards`. We can hardcode/discover workspace ID when needed.
      navigate('/boards');
    } catch (err: any) {
      setError(err.response?.data?.message || 'メールアドレスまたはパスワードが正しくありません。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-dark-bg p-4 overflow-hidden">
      {/* Background Decorative Glows */}
      <div className="glow-bg top-[-100px] left-[-100px]"></div>
      <div className="glow-bg bottom-[-100px] right-[-100px] bg-gradient-to-tr from-indigo-500/10 to-purple-500/10"></div>

      <div className="w-full max-w-md glass-panel p-8 rounded-2xl shadow-2xl relative z-10">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 rounded-2xl bg-blue-500/10 text-blue-400 border border-blue-500/20 mb-4">
            <LogIn size={32} />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">task-mana</h2>
          <p className="text-dark-muted text-sm mt-2">負荷テスト検証用 チーム管理ツール</p>
        </div>

        {error && (
          <div className="flex items-center gap-2 mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <ShieldAlert size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider mb-2">メールアドレス</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-dark-muted">
                <Mail size={18} />
              </span>
              <input
                type="email"
                required
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-dark-bg/60 border border-dark-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-white placeholder-dark-muted transition-all duration-200 outline-none"
                placeholder="researcher@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider mb-2">パスワード</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-dark-muted">
                <Key size={18} />
              </span>
              <input
                type="password"
                required
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-dark-bg/60 border border-dark-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-white placeholder-dark-muted transition-all duration-200 outline-none"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:opacity-50 text-white font-medium transition-all duration-200 hover:shadow-lg hover:shadow-blue-500/20 active:scale-[0.98] flex items-center justify-center gap-2 mt-4"
          >
            {loading ? 'ログイン中...' : 'ログイン'}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-dark-border text-center text-sm">
          <span className="text-dark-muted">アカウントをお持ちでないですか？ </span>
          <Link to="/register" className="text-blue-400 hover:text-blue-300 font-medium transition-colors">
            新規登録
          </Link>
        </div>
      </div>
    </div>
  );
}
