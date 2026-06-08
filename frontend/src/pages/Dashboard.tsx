import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';
import Header from '../components/Header';
import { 
  BarChart2, Folder, Layers, AlertTriangle, Users, Tag, 
  RefreshCw, AlertCircle 
} from 'lucide-react';

export default function Dashboard() {
  const { id: workspaceId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Switcher to load other workspaces
  const workspaceOptions = [
    { id: '00000000-0000-0000-0000-000000000001', name: '開発ワークスペース' },
    { id: '00000000-0000-0000-0000-000000000002', name: 'マーケティング' },
    { id: '00000000-0000-0000-0000-000000000003', name: '人事・総務' },
    { id: '00000000-0000-0000-0000-000000000004', name: '営業チーム' },
    { id: '00000000-0000-0000-0000-000000000005', name: '研究プロジェクト' },
  ];
  const [activeWorkspace, setActiveWorkspace] = useState(workspaceId || workspaceOptions[0].id);

  const fetchDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      // GET /api/workspaces/:id/dashboard (Vulnerability C triggers here!)
      const res = await api.get(`/workspaces/${activeWorkspace}/dashboard`);
      setData(res.data);
    } catch (err: any) {
      setError('ダッシュボードデータの取得に失敗しました。');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [activeWorkspace]);

  const handleWorkspaceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextWorkspace = e.target.value;
    setActiveWorkspace(nextWorkspace);
    localStorage.setItem('workspaceId', nextWorkspace);
    navigate(`/workspaces/${nextWorkspace}/dashboard`);
  };

  return (
    <div className="min-h-screen bg-dark-bg text-white">
      <Header />

      <main className="max-w-7xl mx-auto px-6 py-8 relative">
        <div className="glow-bg top-[100px] left-1/4 bg-gradient-to-br from-blue-600/10 to-indigo-600/5"></div>

        {/* Toolbar Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white flex items-center gap-3">
              <BarChart2 className="text-blue-500" size={32} />
              <span>統計ダッシュボード</span>
            </h1>
            <p className="text-dark-muted text-sm mt-1">
              ワークスペース全体のパフォーマンス・リソース統計をリアルタイム集計します。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-dark-muted uppercase tracking-wider">Workspace:</span>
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
        </div>

        {error && (
          <div className="flex items-center gap-3 mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertCircle size={20} className="shrink-0" />
            <span>{error}</span>
            <button onClick={fetchDashboard} className="ml-auto text-xs underline font-semibold flex items-center gap-1">
              <RefreshCw size={12} /> 再試行
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center">
            <RefreshCw size={36} className="animate-spin text-blue-500 mb-4" />
            <p className="text-dark-muted text-sm">重い統計クエリを実行中 (Vulnerability C)...</p>
          </div>
        ) : !data ? (
          <div className="glass-panel p-12 rounded-2xl border border-dark-border text-center text-dark-muted">
            データがありません
          </div>
        ) : (
          <div className="space-y-8">
            {/* Stats Cards Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Boards Count */}
              <div className="glass-panel p-6 rounded-2xl border border-dark-border flex items-center gap-4 relative overflow-hidden group">
                <div className="p-4 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <Folder size={24} />
                </div>
                <div>
                  <span className="block text-xs font-semibold text-dark-muted uppercase tracking-wider">ボード総数</span>
                  <span className="text-3xl font-extrabold text-white mt-1 block">
                    {data.board_count}
                  </span>
                </div>
              </div>

              {/* Cards Count */}
              <div className="glass-panel p-6 rounded-2xl border border-dark-border flex items-center gap-4 relative overflow-hidden group">
                <div className="p-4 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Layers size={24} />
                </div>
                <div>
                  <span className="block text-xs font-semibold text-dark-muted uppercase tracking-wider">カード総数</span>
                  <span className="text-3xl font-extrabold text-white mt-1 block">
                    {data.card_count}
                  </span>
                </div>
              </div>

              {/* Overdue Tasks */}
              <div className="glass-panel p-6 rounded-2xl border border-dark-border flex items-center gap-4 relative overflow-hidden group">
                <div className="p-4 rounded-xl bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <span className="block text-xs font-semibold text-dark-muted uppercase tracking-wider">期限切れカード</span>
                  <span className="text-3xl font-extrabold text-white mt-1 block">
                    {data.overdue_count}
                  </span>
                </div>
              </div>
            </div>

            {/* List Stats Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* User Task Counts */}
              <div className="glass-panel p-6 rounded-2xl border border-dark-border">
                <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-6 border-b border-dark-border pb-4">
                  <Users size={18} className="text-blue-400" />
                  <span>担当ユーザー別タスク配分</span>
                </h3>

                {data.user_task_counts && data.user_task_counts.length > 0 ? (
                  <div className="space-y-4">
                    {data.user_task_counts.map((uc: any, idx: number) => {
                      // Calculate simple ratio relative to overall card_count (clamp to 100 max)
                      const pct = data.card_count > 0 ? (uc.task_count / data.card_count) * 100 : 0;
                      return (
                        <div key={uc.user_id} className="space-y-1.5">
                          <div className="flex justify-between items-center text-sm">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center font-bold text-[10px]">
                                {idx + 1}
                              </span>
                              <span className="font-semibold text-white">{uc.name}</span>
                            </div>
                            <span className="text-xs font-bold text-dark-muted">{uc.task_count} カード</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-dark-bg border border-dark-border overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500"
                              style={{ width: `${Math.min(100, Math.max(5, pct))}%` }}
                            ></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-dark-muted text-xs italic text-center py-6">タスクが割り当てられたユーザーはいません。</p>
                )}
              </div>

              {/* Label usage statistics */}
              <div className="glass-panel p-6 rounded-2xl border border-dark-border">
                <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-6 border-b border-dark-border pb-4">
                  <Tag size={18} className="text-indigo-400" />
                  <span>ラベル使用率の集計</span>
                </h3>

                {data.label_stats && data.label_stats.length > 0 ? (
                  <div className="space-y-4">
                    {data.label_stats.map((ls: any) => {
                      const maxCards = Math.max(...data.label_stats.map((item: any) => item.card_count), 1);
                      const pct = (ls.card_count / maxCards) * 100;
                      return (
                        <div key={ls.label_id} className="space-y-1.5">
                          <div className="flex justify-between items-center text-sm">
                            <span
                              className="text-xs font-bold px-2 py-0.5 rounded-md"
                              style={{
                                backgroundColor: `${ls.color}15`,
                                color: ls.color,
                                border: `1px solid ${ls.color}30`
                              }}
                            >
                              {ls.name}
                            </span>
                            <span className="text-xs font-bold text-dark-muted">{ls.card_count} タスク</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-dark-bg border border-dark-border overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ 
                                backgroundColor: ls.color,
                                width: `${Math.min(100, Math.max(5, pct))}%` 
                              }}
                            ></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-dark-muted text-xs italic text-center py-6">使用中のラベルはありません。</p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
