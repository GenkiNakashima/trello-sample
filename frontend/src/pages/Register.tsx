import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';
import { UserPlus, Mail, Lock, User, ShieldCheck, ShieldAlert } from 'lucide-react';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await api.post('/auth/register', { name, email, password });
      setSuccess(true);
      setTimeout(() => {
        navigate('/login');
      }, 1500);
    } catch (err: any) {
      setError(err.response?.data?.message || '登録中にエラーが発生しました。メールアドレスが既に使用されている可能性があります。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-dark-bg p-4 overflow-hidden">
      {/* Background Decorative Glows */}
      <div className="glow-bg top-[-100px] right-[-100px]"></div>
      <div className="glow-bg bottom-[-100px] left-[-100px] bg-gradient-to-tr from-purple-500/10 to-indigo-500/10"></div>

      <div className="w-full max-w-md glass-panel p-8 rounded-2xl shadow-2xl relative z-10">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 rounded-2xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 mb-4">
            <UserPlus size={32} />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">アカウント登録</h2>
          <p className="text-dark-muted text-sm mt-2">負荷テスト検証用 チーム管理ツール</p>
        </div>

        {error && (
          <div className="flex items-center gap-2 mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <ShieldAlert size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 mb-6 p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-sm">
            <ShieldCheck size={18} className="shrink-0" />
            <span>登録に成功しました！ログイン画面へ移動します...</span>
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider mb-2">ユーザー名</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-dark-muted">
                <User size={18} />
              </span>
              <input
                type="text"
                required
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-dark-bg/60 border border-dark-border focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-dark-muted transition-all duration-200 outline-none"
                placeholder="研究員A"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider mb-2">メールアドレス</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-dark-muted">
                <Mail size={18} />
              </span>
              <input
                type="email"
                required
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-dark-bg/60 border border-dark-border focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-dark-muted transition-all duration-200 outline-none"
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
                <Lock size={18} />
              </span>
              <input
                type="password"
                required
                minLength={6}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-dark-bg/60 border border-dark-border focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-dark-muted transition-all duration-200 outline-none"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || success}
            className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:opacity-50 text-white font-medium transition-all duration-200 hover:shadow-lg hover:shadow-indigo-500/20 active:scale-[0.98] flex items-center justify-center gap-2 mt-4"
          >
            {loading ? '登録中...' : '登録'}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-dark-border text-center text-sm">
          <span className="text-dark-muted">すでにアカウントをお持ちですか？ </span>
          <Link to="/login" className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors">
            ログイン
          </Link>
        </div>
      </div>
    </div>
  );
}
