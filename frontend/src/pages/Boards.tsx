import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import Header from '../components/Header';
import { Plus, FolderGit, Layout, AlertCircle, RefreshCw } from 'lucide-react';

export default function Boards() {
  const navigate = useNavigate();
  const [boards, setBoards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Workspaces switcher
  const workspaceOptions = [
    { id: '00000000-0000-0000-0000-000000000001', name: '開発ワークスペース' },
    { id: '00000000-0000-0000-0000-000000000002', name: 'マーケティング' },
    { id: '00000000-0000-0000-0000-000000000003', name: '人事・総務' },
    { id: '00000000-0000-0000-0000-000000000004', name: '営業チーム' },
    { id: '00000000-0000-0000-0000-000000000005', name: '研究プロジェクト' },
  ];
  const [activeWorkspace, setActiveWorkspace] = useState(
    localStorage.getItem('workspaceId') || workspaceOptions[0].id
  );

  // Board creation state
  const [showModal, setShowModal] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardDesc, setNewBoardDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchBoards = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/workspaces/${activeWorkspace}/boards`);
      setBoards(res.data || []);
    } catch (err: any) {
      setError('ボード一覧の取得に失敗しました。');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBoards();
  }, [activeWorkspace]);

  const handleWorkspaceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextWorkspace = e.target.value;
    setActiveWorkspace(nextWorkspace);
    localStorage.setItem('workspaceId', nextWorkspace);
  };

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/boards', {
        workspace_id: activeWorkspace,
        name: newBoardName,
        description: newBoardDesc ? newBoardDesc : null
      });
      setBoards([res.data, ...boards]);
      setShowModal(false);
      setNewBoardName('');
      setNewBoardDesc('');
    } catch (err) {
      alert('ボードの作成に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-bg text-white">
      <Header />
      
      <main className="max-w-7xl mx-auto px-6 py-8 relative">
        <div className="glow-bg top-[150px] left-1/3"></div>

        {/* Header toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white flex items-center gap-3">
              <FolderGit className="text-blue-500" size={32} />
              <span>ボード一覧</span>
            </h1>
            <p className="text-dark-muted text-sm mt-1">ワークスペース内のプロジェクトボードを選択してください。</p>
          </div>

          <div className="flex items-center gap-3">
            {/* Workspace switcher */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-dark-muted uppercase tracking-wider hidden md:inline">Workspace:</span>
              <select
                value={activeWorkspace}
                onChange={handleWorkspaceChange}
                className="px-4 py-2.5 rounded-xl border border-dark-border bg-dark-card text-white text-sm focus:border-blue-500 transition-all outline-none"
              >
                {workspaceOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.name}</option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setShowModal(true)}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 py-2.5 px-4 rounded-xl text-sm font-medium transition-all active:scale-95 shadow-lg shadow-blue-500/10 hover:shadow-blue-500/20"
            >
              <Plus size={18} />
              <span>新規ボード</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-3 mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertCircle size={20} className="shrink-0" />
            <span>{error}</span>
            <button onClick={fetchBoards} className="ml-auto text-xs underline font-semibold flex items-center gap-1">
              <RefreshCw size={12} /> 再試行
            </button>
          </div>
        )}

        {/* Loading state */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="glass-panel p-6 rounded-2xl border border-dark-border animate-pulse h-40"></div>
            ))}
          </div>
        ) : boards.length === 0 ? (
          <div className="glass-panel rounded-2xl p-12 text-center border border-dashed border-dark-border">
            <Layout size={48} className="mx-auto text-dark-muted mb-4" />
            <h3 className="text-lg font-bold text-white mb-2">ボードが見つかりません</h3>
            <p className="text-dark-muted text-sm max-w-md mx-auto mb-6">
              このワークスペースにはまだボードが存在しません。新しいボードを作成してプロジェクトを開始しましょう。
            </p>
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 bg-dark-border hover:bg-blue-500/10 border border-dark-border hover:border-blue-500/20 py-2.5 px-4 rounded-xl text-sm font-medium text-dark-muted hover:text-blue-400 transition-all"
            >
              <Plus size={18} />
              <span>最初のボードを作成する</span>
            </button>
          </div>
        ) : (
          /* Boards grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {boards.map((b) => (
              <div
                key={b.id}
                onClick={() => navigate(`/boards/${b.id}`)}
                className="glass-panel glass-panel-hover p-6 rounded-2xl border border-dark-border cursor-pointer transition-all flex flex-col justify-between group h-44 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-blue-500/10 to-transparent rounded-bl-full pointer-events-none group-hover:from-blue-500/20 transition-all duration-300"></div>
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-all">
                      <Layout size={16} />
                    </div>
                    <span className="text-xs font-semibold text-dark-muted uppercase tracking-wider">BOARD</span>
                  </div>
                  <h3 className="text-xl font-bold text-white group-hover:text-blue-400 transition-colors line-clamp-1">
                    {b.name}
                  </h3>
                  <p className="text-dark-muted text-sm mt-2 line-clamp-2">
                    {b.description || '説明はありません。'}
                  </p>
                </div>
                <div className="text-[10px] text-dark-muted/80 self-end mt-4">
                  作成日: {new Date(b.created_at).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create board Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-md glass-panel rounded-2xl border border-dark-border p-6 shadow-2xl relative">
              <h3 className="text-xl font-bold text-white mb-4">新規ボード作成</h3>
              <form onSubmit={handleCreateBoard} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider mb-2">ボード名</label>
                  <input
                    type="text"
                    required
                    placeholder="新しいプロジェクト"
                    className="w-full px-4 py-3 rounded-xl bg-dark-bg border border-dark-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-white placeholder-dark-muted transition-all outline-none text-sm"
                    value={newBoardName}
                    onChange={(e) => setNewBoardName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider mb-2">説明（オプション）</label>
                  <textarea
                    placeholder="このプロジェクトの説明を入力..."
                    rows={3}
                    className="w-full px-4 py-3 rounded-xl bg-dark-bg border border-dark-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-white placeholder-dark-muted transition-all outline-none text-sm resize-none"
                    value={newBoardDesc}
                    onChange={(e) => setNewBoardDesc(e.target.value)}
                  />
                </div>
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2.5 rounded-xl border border-dark-border hover:bg-white/5 text-dark-muted hover:text-white transition-all text-sm font-medium"
                  >
                    キャンセル
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all active:scale-95 shadow-lg shadow-blue-500/10"
                  >
                    {submitting ? '作成中...' : '作成'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
