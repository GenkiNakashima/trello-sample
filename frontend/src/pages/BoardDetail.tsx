import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';
import Header from '../components/Header';
import { 
  Plus, Search, Calendar, MessageSquare, Paperclip, User, X, 
  ChevronRight, Layout, AlertCircle, RefreshCw, Send, Image, UploadCloud, CheckCircle2 
} from 'lucide-react';

export default function BoardDetail() {
  const { id: boardId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  const [boardDetail, setBoardDetail] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);
  const [searching, setSearching] = useState(false);

  // List Creation State
  const [showAddList, setShowAddList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [addingList, setAddingList] = useState(false);

  // Card Creation State
  const [addingCardToListId, setAddingCardToListId] = useState<string | null>(null);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [addingCard, setAddingCard] = useState(false);

  // Selected Card for Modal Details
  const [selectedCard, setSelectedCard] = useState<any>(null);
  const [showCardModal, setShowCardModal] = useState(false);
  const [loadingCardDetails, setLoadingCardDetails] = useState(false);
  
  // Modal Actions
  const [newCommentBody, setNewCommentBody] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [cardAssignee, setCardAssignee] = useState('');
  const [cardDesc, setCardDesc] = useState('');
  const [savingField, setSavingField] = useState<string | null>(null);

  // Fetch complete board details
  const fetchBoardDetail = async () => {
    setError('');
    try {
      const res = await api.get(`/boards/${boardId}`);
      setBoardDetail(res.data);
    } catch (err: any) {
      setError('ボード詳細の取得に失敗しました。');
      console.error(err);
    }
  };

  // Fetch users for assignees
  const fetchUsers = async () => {
    try {
      const res = await api.get('/users');
      setUsers(res.data || []);
    } catch (err) {
      console.error('Failed to fetch users', err);
    }
  };

  // Initialize
  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchBoardDetail(), fetchUsers()]);
      setLoading(false);
    };
    init();
  }, [boardId]);

  // Handle Card Search (Vulnerability B point)
  const handleSearch = async (val: string) => {
    setSearchQuery(val);
    if (!val.trim()) {
      setSearchResults(null);
      return;
    }

    setSearching(true);
    try {
      const res = await api.get(`/boards/${boardId}/cards/search?q=${encodeURIComponent(val)}`);
      setSearchResults(res.data.cards || []);
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  // Create List
  const handleAddList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;

    setAddingList(true);
    try {
      await api.post('/lists', {
        board_id: boardId,
        name: newListName,
        position: (boardDetail?.lists?.length || 0) + 1
      });
      setNewListName('');
      setShowAddList(false);
      await fetchBoardDetail();
    } catch (err) {
      alert('リストの作成に失敗しました。');
    } finally {
      setAddingList(false);
    }
  };

  // Create Card
  const handleAddCard = async (listId: string) => {
    if (!newCardTitle.trim()) return;

    setAddingCard(true);
    try {
      // Find current cards count in list
      const list = boardDetail.lists.find((l: any) => l.id === listId);
      const position = (list?.cards?.length || 0) + 1;

      await api.post('/cards', {
        list_id: listId,
        title: newCardTitle,
        position: position
      });
      setNewCardTitle('');
      setAddingCardToListId(null);
      await fetchBoardDetail();
    } catch (err) {
      alert('カードの作成に失敗しました。');
    } finally {
      setAddingCard(false);
    }
  };

  // Open Card Modal (Vulnerability A causes delay if Board Details were slow, but here we can open it quickly)
  const handleOpenCardModal = async (cardSummary: any) => {
    setSelectedCard(cardSummary);
    setCardAssignee(cardSummary.assignee?.id || '');
    setCardDesc(cardSummary.description || '');
    setShowCardModal(true);
    setLoadingCardDetails(true);
    setUploadSuccess(false);
    setUploadFile(null);

    try {
      // Fetch card's board-level detail to get full description, comments etc.
      // Wait, since GET /api/boards/:id returns lists -> cards -> comments and labels,
      // let's fetch board detail again to get fresh comments, or write a small detail fetch!
      // Since we don't have GET /api/cards/:id, we fetch the board details to sync,
      // or comments can be fetched or rendered. Our board endpoint already has comment_count.
      // Let's implement card update detail sync.
      
      // Let's simulate loading card details
      setLoadingCardDetails(false);
    } catch (err) {
      setLoadingCardDetails(false);
    }
  };

  // Add Comment (POST /api/comments)
  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentBody.trim()) return;

    setSubmittingComment(true);
    try {
      await api.post('/comments', {
        card_id: selectedCard.id,
        body: newCommentBody
      });
      setNewCommentBody('');
      
      // Refresh board details to get the new comment count and state
      await fetchBoardDetail();
      
      // Since board detail reloaded, update modal display summary
      const updatedCard = findCardInBoard(selectedCard.id);
      if (updatedCard) {
        setSelectedCard(updatedCard);
      }
    } catch (err) {
      alert('コメントの送信に失敗しました。');
    } finally {
      setSubmittingComment(false);
    }
  };

  // File Upload with Synchronous Thumbnail Generation (Vulnerability D: Synced processing)
  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    setUploadFile(file);
    setUploading(true);
    setUploadSuccess(false);

    const formData = new FormData();
    formData.append('file', file);

    try {
      // POST /api/cards/:id/attachments (Vulnerability D triggers here!)
      const res = await api.post(`/cards/${selectedCard.id}/attachments`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setUploadSuccess(true);
      setUploadFile(null);

      // Reload data to show attachment
      await fetchBoardDetail();
      const updatedCard = findCardInBoard(selectedCard.id);
      if (updatedCard) {
        setSelectedCard(updatedCard);
      }
    } catch (err: any) {
      alert('ファイルのアップロードに失敗しました: ' + (err.response?.data?.message || err.message));
    } finally {
      setUploading(false);
    }
  };

  // Save Card Assignee
  const handleSaveAssignee = async (assigneeId: string) => {
    setCardAssignee(assigneeId);
    setSavingField('assignee');
    try {
      await api.put(`/cards/${selectedCard.id}`, {
        assignee_id: assigneeId
      });
      await fetchBoardDetail();
      const updatedCard = findCardInBoard(selectedCard.id);
      if (updatedCard) {
        setSelectedCard(updatedCard);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingField(null);
    }
  };

  // Save Card Description
  const handleSaveDescription = async () => {
    setSavingField('description');
    try {
      await api.put(`/cards/${selectedCard.id}`, {
        description: cardDesc
      });
      await fetchBoardDetail();
      const updatedCard = findCardInBoard(selectedCard.id);
      if (updatedCard) {
        setSelectedCard(updatedCard);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingField(null);
    }
  };

  // Helper to find a card inside the boardDetail lists
  const findCardInBoard = (cardId: string) => {
    if (!boardDetail || !boardDetail.lists) return null;
    for (const list of boardDetail.lists) {
      const card = list.cards.find((c: any) => c.id === cardId);
      if (card) return card;
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-dark-bg text-white flex flex-col">
      <Header />

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center p-12">
          <RefreshCw size={36} className="animate-spin text-blue-500 mb-4" />
          <p className="text-dark-muted text-sm">ボード詳細を読み込み中...</p>
        </div>
      ) : error || !boardDetail ? (
        <div className="flex-1 max-w-xl mx-auto flex flex-col items-center justify-center p-6 text-center">
          <AlertCircle size={48} className="text-red-500 mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">エラーが発生しました</h2>
          <p className="text-dark-muted text-sm mb-6">{error || '指定されたボードが見つかりません。'}</p>
          <button
            onClick={() => navigate('/boards')}
            className="px-4 py-2.5 rounded-xl bg-dark-border text-white text-sm font-medium hover:bg-white/5 transition-all"
          >
            ボード一覧に戻る
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 relative">
          <div className="glow-bg top-[100px] right-[10%]"></div>

          {/* Board Detail Header */}
          <div className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-dark-border bg-dark-card/20">
            <div>
              <div className="flex items-center gap-2 text-xs text-dark-muted font-medium mb-1">
                <span>ボード</span>
                <ChevronRight size={12} />
                <span className="text-blue-400 font-bold">{boardDetail.name}</span>
              </div>
              <h2 className="text-2xl font-bold text-white tracking-tight">{boardDetail.name}</h2>
            </div>

            {/* Keyword Search */}
            <div className="relative w-full max-w-sm">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-dark-muted">
                {searching ? <RefreshCw size={18} className="animate-spin text-blue-500" /> : <Search size={18} />}
              </span>
              <input
                type="text"
                placeholder="カードタイトルや説明、コメントを検索..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-dark-bg/60 border border-dark-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-white placeholder-dark-muted transition-all outline-none text-sm"
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Kanban Board Container */}
          <div className="flex-1 overflow-x-auto p-6 flex items-start gap-6 min-h-0">
            {searchResults !== null ? (
              /* Search Results view overlay */
              <div className="w-full max-w-4xl mx-auto glass-panel p-6 rounded-2xl border border-dark-border">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Search size={18} className="text-blue-500" />
                    <span>検索結果 ({searchResults.length}件)</span>
                  </h3>
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults(null);
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 font-semibold"
                  >
                    検索をクリア
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <div className="text-center py-12 text-dark-muted text-sm">
                    キーワードに一致するカード、説明、またはコメントが見つかりませんでした。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {searchResults.map((card) => (
                      <div
                        key={card.id}
                        onClick={() => handleOpenCardModal(card)}
                        className="p-4 rounded-xl border border-dark-border bg-dark-card hover:border-blue-500/40 cursor-pointer transition-all hover:-translate-y-0.5"
                      >
                        <h4 className="font-bold text-white text-base mb-2">{card.title}</h4>
                        <p className="text-dark-muted text-xs line-clamp-2 mb-4">
                          {card.description || '説明はありません。'}
                        </p>
                        <div className="flex items-center justify-between text-[10px] text-dark-muted">
                          <span>最終更新: {new Date(card.updated_at).toLocaleDateString()}</span>
                          <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 font-semibold uppercase">Open</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Normal Kanban Board */
              <>
                {(boardDetail.lists || []).map((list: any) => (
                  <div
                    key={list.id}
                    className="w-80 shrink-0 glass-panel rounded-2xl border border-dark-border flex flex-col max-h-[calc(100vh-230px)]"
                  >
                    {/* List Header */}
                    <div className="p-4 border-b border-dark-border flex items-center justify-between bg-dark-card/25 rounded-t-2xl">
                      <h3 className="font-bold text-white text-sm tracking-wide uppercase line-clamp-1">{list.name}</h3>
                      <span className="text-[10px] bg-dark-border text-dark-muted px-2 py-0.5 rounded-full font-bold">
                        {list.cards?.length || 0}
                      </span>
                    </div>

                    {/* Cards Container */}
                    <div className="flex-1 overflow-y-auto p-3 space-y-3 kanban-scroll">
                      {(list.cards || []).map((card: any) => (
                        <div
                          key={card.id}
                          onClick={() => handleOpenCardModal(card)}
                          className="p-4 rounded-xl border border-dark-border bg-dark-card hover:bg-dark-card/80 hover:border-blue-500/30 shadow-md cursor-pointer transition-all hover:scale-[1.01] flex flex-col gap-2 relative overflow-hidden group"
                        >
                          <h4 className="font-semibold text-sm text-white line-clamp-2 leading-tight group-hover:text-blue-400 transition-colors">
                            {card.title}
                          </h4>

                          {/* Card Labels */}
                          {card.labels && card.labels.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {card.labels.map((label: any) => (
                                <span
                                  key={label.id}
                                  className="text-[9px] font-bold px-2 py-0.5 rounded-md"
                                  style={{
                                    backgroundColor: `${label.color}15`,
                                    color: label.color,
                                    border: `1px solid ${label.color}30`
                                  }}
                                >
                                  {label.name}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Details Row */}
                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-dark-border/40 text-[10px] text-dark-muted">
                            <div className="flex items-center gap-2">
                              {card.due_date && (
                                <span className="flex items-center gap-1 text-yellow-500/90 font-medium">
                                  <Calendar size={12} />
                                  <span>{new Date(card.due_date).toLocaleDateString()}</span>
                                </span>
                              )}
                              {card.comment_count > 0 && (
                                <span className="flex items-center gap-1">
                                  <MessageSquare size={12} />
                                  <span>{card.comment_count}</span>
                                </span>
                              )}
                            </div>

                            {/* Assignee initials badge */}
                            {card.assignee && (
                              <div className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center border border-blue-500/20 font-bold text-[9px]" title={card.assignee.name}>
                                {card.assignee.name[0].toUpperCase()}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}

                      {/* inline card creation form */}
                      {addingCardToListId === list.id ? (
                        <div className="p-3 rounded-xl border border-blue-500/30 bg-dark-card/80 space-y-3">
                          <input
                            type="text"
                            required
                            placeholder="カードのタイトルを入力..."
                            className="w-full px-3 py-2 rounded-lg bg-dark-bg border border-dark-border focus:border-blue-500 text-white placeholder-dark-muted transition-all outline-none text-xs"
                            value={newCardTitle}
                            onChange={(e) => setNewCardTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleAddCard(list.id);
                            }}
                            autoFocus
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setAddingCardToListId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-dark-border text-dark-muted hover:text-white transition-all text-[10px] font-semibold"
                            >
                              キャンセル
                            </button>
                            <button
                              onClick={() => handleAddCard(list.id)}
                              disabled={addingCard}
                              className="bg-blue-600 hover:bg-blue-500 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold text-white transition-all"
                            >
                              {addingCard ? '作成中...' : '追加'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setNewCardTitle('');
                            setAddingCardToListId(list.id);
                          }}
                          className="w-full py-2 border border-dashed border-dark-border/60 hover:border-blue-500/40 text-dark-muted hover:text-blue-400 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-1.5 bg-dark-card/5 hover:bg-blue-500/[0.02]"
                        >
                          <Plus size={14} />
                          <span>カードを追加</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {/* Add List block */}
                <div className="w-80 shrink-0">
                  {showAddList ? (
                    <form onSubmit={handleAddList} className="glass-panel p-4 rounded-2xl border border-dark-border space-y-3">
                      <input
                        type="text"
                        required
                        placeholder="リストの名前を入力..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-dark-bg border border-dark-border focus:border-blue-500 text-white placeholder-dark-muted transition-all outline-none text-xs"
                        value={newListName}
                        onChange={(e) => setNewListName(e.target.value)}
                        autoFocus
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAddList(false)}
                          className="px-3 py-1.5 rounded-lg border border-dark-border text-dark-muted hover:text-white transition-all text-xs font-semibold"
                        >
                          キャンセル
                        </button>
                        <button
                          type="submit"
                          disabled={addingList}
                          className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all"
                        >
                          {addingList ? '追加中...' : '追加'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      onClick={() => setShowAddList(true)}
                      className="w-full p-4 border border-dashed border-dark-border/60 hover:border-blue-500/40 text-dark-muted hover:text-blue-400 rounded-2xl text-sm font-semibold transition-all flex items-center justify-center gap-2 bg-dark-card/5 hover:bg-blue-500/[0.02]"
                    >
                      <Plus size={16} />
                      <span>リストを追加</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Card Details Modal (Vulnerability D synchronized thumbnail upload point) */}
          {showCardModal && selectedCard && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="w-full max-w-3xl glass-panel rounded-2xl border border-dark-border p-6 shadow-2xl relative my-8">
                {/* Close Button */}
                <button
                  onClick={() => setShowCardModal(false)}
                  className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-white/5 text-dark-muted hover:text-white transition-all"
                >
                  <X size={20} />
                </button>

                {loadingCardDetails ? (
                  <div className="py-12 flex flex-col items-center justify-center">
                    <RefreshCw size={28} className="animate-spin text-blue-500 mb-3" />
                    <p className="text-dark-muted text-xs">詳細をロード中...</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Main content column */}
                    <div className="md:col-span-2 space-y-6">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-dark-muted font-semibold mb-1 uppercase tracking-wider">
                          <Layout size={12} />
                          <span>タスク詳細</span>
                        </div>
                        <h3 className="text-2xl font-bold text-white leading-tight">{selectedCard.title}</h3>
                      </div>

                      {/* Description */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider">タスクの説明</label>
                        <textarea
                          placeholder="タスクの詳細な説明を入力..."
                          rows={4}
                          className="w-full px-4 py-3 rounded-xl bg-dark-bg border border-dark-border focus:border-blue-500 text-white placeholder-dark-muted transition-all outline-none text-sm resize-none"
                          value={cardDesc}
                          onChange={(e) => setCardDesc(e.target.value)}
                        />
                        <div className="flex justify-end">
                          <button
                            onClick={handleSaveDescription}
                            disabled={savingField === 'description'}
                            className="bg-blue-600 hover:bg-blue-500 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white transition-all"
                          >
                            {savingField === 'description' ? '保存中...' : '説明を保存'}
                          </button>
                        </div>
                      </div>

                      {/* Attachments Section */}
                      <div className="space-y-3">
                        <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider flex items-center gap-1">
                          <Paperclip size={14} />
                          <span>添付ファイル</span>
                        </label>

                        {/* File Upload Block (Vulnerability D triggers synchronous loading delays here!) */}
                        <div className="flex items-center gap-3">
                          <label className="flex-1 flex flex-col items-center justify-center border border-dashed border-dark-border/80 hover:border-blue-500/40 rounded-xl p-4 bg-dark-bg/30 hover:bg-blue-500/[0.01] cursor-pointer transition-all relative">
                            {uploading ? (
                              <div className="flex flex-col items-center justify-center gap-2">
                                <RefreshCw size={24} className="animate-spin text-blue-500" />
                                <span className="text-[11px] text-dark-muted">サーバー側で同期サムネイル処理を実行中...</span>
                              </div>
                            ) : uploadSuccess ? (
                              <div className="flex flex-col items-center justify-center gap-1 text-green-400">
                                <CheckCircle2 size={24} />
                                <span className="text-[11px] font-bold">アップロード完了！</span>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center gap-1 text-dark-muted">
                                <UploadCloud size={24} className="text-blue-500/80 mb-1" />
                                <span className="text-xs font-bold text-white">ファイルを追加</span>
                                <span className="text-[10px]">画像を選択すると同期処理が走ります</span>
                              </div>
                            )}
                            <input
                              type="file"
                              className="hidden"
                              disabled={uploading}
                              onChange={handleUploadFile}
                            />
                          </label>
                        </div>

                        {/* Attachments Grid */}
                        {selectedCard.attachments && selectedCard.attachments.length > 0 ? (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                            {selectedCard.attachments.map((att: any) => (
                              <div
                                key={att.id}
                                className="group relative rounded-xl border border-dark-border bg-dark-card overflow-hidden h-24"
                              >
                                {att.thumbnail_path ? (
                                  <img
                                    src={`http://localhost:8080${att.thumbnail_path}`}
                                    alt={att.file_name}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300"
                                  />
                                ) : (
                                  <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-dark-muted">
                                    <Image size={20} />
                                    <span className="text-[9px] line-clamp-1 px-2">{att.file_name}</span>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-dark-muted italic">添付ファイルはありません。</p>
                        )}
                      </div>

                      {/* Comments Section */}
                      <div className="space-y-4 pt-4 border-t border-dark-border">
                        <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider">
                          コメント ({selectedCard.comment_count || 0})
                        </label>

                        {/* Add Comment Form */}
                        <form onSubmit={handleAddComment} className="flex gap-2">
                          <input
                            type="text"
                            required
                            placeholder="コメントを追加..."
                            className="flex-1 px-4 py-2.5 rounded-xl bg-dark-bg border border-dark-border focus:border-blue-500 text-white placeholder-dark-muted transition-all outline-none text-xs"
                            value={newCommentBody}
                            onChange={(e) => setNewCommentBody(e.target.value)}
                          />
                          <button
                            type="submit"
                            disabled={submittingComment}
                            className="bg-blue-600 hover:bg-blue-500 p-2.5 rounded-xl text-white transition-all disabled:opacity-50"
                          >
                            <Send size={16} />
                          </button>
                        </form>
                      </div>
                    </div>

                    {/* Settings Sidebar Column */}
                    <div className="space-y-6 md:border-l md:border-dark-border md:pl-6">
                      {/* Assignee */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-dark-muted uppercase tracking-wider flex items-center gap-1">
                          <User size={14} />
                          <span>担当者</span>
                        </label>
                        <select
                          value={cardAssignee}
                          onChange={(e) => handleSaveAssignee(e.target.value)}
                          disabled={savingField === 'assignee'}
                          className="w-full px-3 py-2.5 rounded-xl border border-dark-border bg-dark-bg text-white text-xs focus:border-blue-500 transition-all outline-none"
                        >
                          <option value="">未割り当て</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                          ))}
                        </select>
                      </div>

                      {/* Due Date & Position (for reference) */}
                      <div className="space-y-2 text-xs text-dark-muted">
                        <div>
                          <span className="font-semibold block mb-1">位置インデックス:</span>
                          <span className="text-white bg-dark-card px-2.5 py-1 border border-dark-border rounded-lg inline-block">
                            Position: {selectedCard.position}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
