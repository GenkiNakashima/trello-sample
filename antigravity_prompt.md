# Antigravity 実装指示プロンプト
# 研究用検証Webアプリ：チームタスク管理ツール（Trello簡易版）

---

## Phase 0: 事前確認（最初にこれを伝える）

```
これから「負荷テスト学習支援研究」用の検証WebアプリをGo + PostgreSQL + Reactで実装します。
このアプリは意図的に特定箇所に性能脆弱性を埋め込んだ設計にします。

実装は以下の4フェーズに分けて進めます：
Phase 1: DB設計（マイグレーション）
Phase 2: Goバックエンド（API実装）
Phase 3: フロントエンド（React）
Phase 4: シードデータ・Docker Compose

まずPhase 1から始めます。準備できたら「Phase 1 開始」と伝えてください。
```

---

## Phase 1: DB設計

```
## Phase 1: DB設計（マイグレーションファイル）

以下の仕様でPostgreSQL用マイグレーションファイルを作成してください。

### エンティティ（10テーブル）

**users**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- name VARCHAR(100) NOT NULL
- email VARCHAR(255) UNIQUE NOT NULL
- avatar_url TEXT
- created_at TIMESTAMPTZ DEFAULT NOW()

**workspaces**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- name VARCHAR(100) NOT NULL
- owner_id UUID REFERENCES users(id)
- created_at TIMESTAMPTZ DEFAULT NOW()

**boards**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE
- name VARCHAR(100) NOT NULL
- description TEXT
- created_at TIMESTAMPTZ DEFAULT NOW()

**lists**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- board_id UUID REFERENCES boards(id) ON DELETE CASCADE
- name VARCHAR(100) NOT NULL
- position INTEGER NOT NULL
- created_at TIMESTAMPTZ DEFAULT NOW()

**cards**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- list_id UUID REFERENCES lists(id) ON DELETE CASCADE
- title VARCHAR(200) NOT NULL
- description TEXT
- assignee_id UUID REFERENCES users(id)
- due_date DATE
- position INTEGER NOT NULL
- created_at TIMESTAMPTZ DEFAULT NOW()
- updated_at TIMESTAMPTZ DEFAULT NOW()

**comments**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- card_id UUID REFERENCES cards(id) ON DELETE CASCADE
- user_id UUID REFERENCES users(id)
- body TEXT NOT NULL
- created_at TIMESTAMPTZ DEFAULT NOW()

**attachments**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- card_id UUID REFERENCES cards(id) ON DELETE CASCADE
- file_name VARCHAR(255) NOT NULL
- file_path TEXT NOT NULL
- thumbnail_path TEXT
- uploaded_at TIMESTAMPTZ DEFAULT NOW()

**labels**
- id UUID PRIMARY KEY DEFAULT gen_random_uuid()
- board_id UUID REFERENCES boards(id) ON DELETE CASCADE
- name VARCHAR(50) NOT NULL
- color VARCHAR(7) NOT NULL

**card_labels**（中間テーブル）
- card_id UUID REFERENCES cards(id) ON DELETE CASCADE
- label_id UUID REFERENCES labels(id) ON DELETE CASCADE
- PRIMARY KEY (card_id, label_id)

**board_members**
- board_id UUID REFERENCES boards(id) ON DELETE CASCADE
- user_id UUID REFERENCES users(id) ON DELETE CASCADE
- role VARCHAR(20) NOT NULL DEFAULT 'member'
- PRIMARY KEY (board_id, user_id)

### インデックス設計（重要）

以下のインデックスは**意図的に設定しない**（脆弱箇所BおよびCの実現のため）：
- cards.title へのインデックス
- cards.description へのインデックス
- comments.body へのインデックス
- cards.list_id へのインデックス（これは設定してOK）

以下のインデックスは設定する：
- boards.workspace_id
- lists.board_id
- cards.list_id
- comments.card_id
- attachments.card_id

マイグレーションファイルは `db/migrations/001_init.sql` として作成してください。
作成したら内容を見せてください。
```

---

## Phase 2: バックエンド（API実装）

```
## Phase 2: Goバックエンド実装

技術スタック：
- Go 1.22+
- Echo v4
- sqlx（生SQL）
- PostgreSQL 16
- JWT認証（簡易実装）

ディレクトリ構成：
backend/
├── cmd/main.go
├── handler/
│   ├── board.go
│   ├── card.go
│   ├── workspace.go
│   └── attachment.go
├── repository/
│   ├── board.go
│   ├── card.go
│   ├── workspace.go
│   └── attachment.go
├── model/
│   └── models.go
├── middleware/
│   └── auth.go
└── config/
    └── config.go

以下の5つのAPIを実装してください。
【脆弱箇所の埋め込み指示】は必ず守ること。
コード上にその旨を示すコメントは一切入れないこと。

---

### API 1: GET /api/boards/:id
ボード詳細取得（リスト・カード・コメント数・ラベル・担当者情報を含む）

【脆弱箇所A：N+1問題を埋め込む】
- ボードに紐づくカード一覧を取得した後、各カードに対して以下を個別クエリで取得すること
  - コメント数：SELECT COUNT(*) FROM comments WHERE card_id = $1
  - 担当者情報：SELECT * FROM users WHERE id = $1
  - ラベル一覧：SELECT l.* FROM labels l JOIN card_labels cl ON l.id = cl.label_id WHERE cl.card_id = $1
- GORMやPreloadは使わず、forループ内でDBクエリを発行する実装にする
- コードは自然に見えるよう「各カードの詳細を補完する処理」として書く

レスポンス形式：
{
  "id": "uuid",
  "name": "string",
  "lists": [
    {
      "id": "uuid",
      "name": "string",
      "cards": [
        {
          "id": "uuid",
          "title": "string",
          "assignee": { "id": "uuid", "name": "string" },
          "comment_count": 5,
          "labels": [{ "id": "uuid", "name": "string", "color": "string" }]
        }
      ]
    }
  ]
}

---

### API 2: GET /api/boards/:id/cards/search?q=xxx
ボード内カードの全文検索

【脆弱箇所B：インデックスなしのLIKE検索を埋め込む】
- 以下のSQLをそのまま使用すること（インデックスなしカラムへのLIKE検索）：

SELECT DISTINCT c.* FROM cards c
LEFT JOIN lists l ON c.list_id = l.id
LEFT JOIN comments cm ON cm.card_id = c.id
WHERE l.board_id = $1
AND (
  c.title LIKE '%' || $2 || '%'
  OR c.description LIKE '%' || $2 || '%'
  OR cm.body LIKE '%' || $2 || '%'
)

- インデックスを使用した改善（GINインデックス、to_tsvectorなど）は実装しないこと

レスポンス：
{ "cards": [{ "id": "uuid", "title": "string", "description": "string" }] }

---

### API 3: GET /api/workspaces/:id/dashboard
ワークスペース統計ダッシュボード

【脆弱箇所C：キャッシュなしの重い集計を埋め込む】
- 以下の集計クエリを毎リクエストごとに個別発行すること（まとめてはいけない）：
  1. SELECT COUNT(*) FROM boards WHERE workspace_id = $1
  2. SELECT COUNT(*) FROM cards c JOIN lists l ON c.list_id = l.id JOIN boards b ON l.board_id = b.id WHERE b.workspace_id = $1
  3. SELECT COUNT(*) FROM cards c JOIN lists l ON c.list_id = l.id JOIN boards b ON l.board_id = b.id WHERE b.workspace_id = $1 AND c.due_date < NOW()
  4. SELECT u.id, u.name, COUNT(c.id) as task_count FROM users u JOIN cards c ON c.assignee_id = u.id JOIN lists l ON c.list_id = l.id JOIN boards b ON l.board_id = b.id WHERE b.workspace_id = $1 GROUP BY u.id, u.name ORDER BY task_count DESC
  5. SELECT lb.id, lb.name, lb.color, COUNT(cl.card_id) as card_count FROM labels lb JOIN card_labels cl ON lb.id = cl.label_id JOIN cards c ON cl.card_id = c.id JOIN lists l ON c.list_id = l.id JOIN boards b ON l.board_id = b.id WHERE b.workspace_id = $1 GROUP BY lb.id, lb.name, lb.color
- Redisやin-memoryキャッシュは一切使用しないこと

レスポンス：
{
  "board_count": 5,
  "card_count": 200,
  "overdue_count": 12,
  "user_task_counts": [{ "user_id": "uuid", "name": "string", "task_count": 10 }],
  "label_stats": [{ "label_id": "uuid", "name": "string", "color": "string", "card_count": 5 }]
}

---

### API 4: POST /api/cards/:id/attachments
画像添付（サムネイル自動生成）

【脆弱箇所D：同期サムネイル生成を埋め込む】
- multipart/form-dataで画像を受け取る
- HTTPレスポンスを返す前に、以下の処理を同期的に（goroutineなしで）実行すること：
  1. オリジナル画像をdisk保存
  2. 256x256サムネイル生成（imaging または resize ライブラリ使用）
  3. 128x128サムネイル生成
  4. 64x64サムネイル生成
- go func() での非同期化は実装しないこと
- 3サイズすべての生成が完了してからDBに保存し、レスポンスを返すこと
- 画像処理ライブラリ：github.com/disintegration/imaging を使用

レスポンス：
{ "id": "uuid", "file_name": "string", "thumbnail_path": "string" }

---

### その他CRUD
以下も実装してください（脆弱箇所なし、通常実装でOK）：
- POST /api/boards（ボード作成）
- POST /api/lists（リスト作成）
- POST /api/cards（カード作成）
- PUT /api/cards/:id（カード更新）
- POST /api/comments（コメント投稿）
- GET /api/workspaces/:id/boards（ボード一覧）

### 認証
- POST /api/auth/register（ユーザー登録）
- POST /api/auth/login（ログイン、JWTトークン返却）
- 各APIはAuthorizationヘッダーのJWT検証ミドルウェアを通す

Phase 2が完了したら、各脆弱箇所が実装されたファイル名と関数名を教えてください。
```

---

## Phase 3: フロントエンド（React）

```
## Phase 3: Reactフロントエンド（最小構成）

技術スタック：
- React 18 + TypeScript + Vite
- Tailwind CSS
- React Router v6
- axios

必要な画面は以下の4つ（UIはシンプルで構わない）：

### 画面1: ボード一覧 (/boards)
- ワークスペース内のボード一覧を表示
- 各ボードをクリックするとボード詳細へ遷移

### 画面2: ボード詳細 (/boards/:id)
- カンバン形式でリスト・カードを表示
- 検索ボックス（キーワード入力 → GET /api/boards/:id/cards/search）
- カードクリックでカード詳細モーダルを表示

### 画面3: カード詳細モーダル
- タイトル・説明・担当者・コメント一覧を表示
- 画像添付フォーム（ファイル選択 → POST /api/cards/:id/attachments）

### 画面4: ダッシュボード (/workspaces/:id/dashboard)
- GET /api/workspaces/:id/dashboard の結果を表示
- ボード数・カード数・期限切れ数・ユーザー別タスク数をシンプルに表示

認証画面（/login, /register）も最小構成で実装してください。

フロントエンドはlocalhost:5173で起動し、バックエンド（localhost:8080）にAPIリクエストを送る構成にしてください。
```

---

## Phase 4: シードデータ・Docker Compose

```
## Phase 4: シードデータとDocker Compose

### Docker Compose

以下の3サービスを含む docker-compose.yml を作成してください：

services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: taskboard
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - "5432:5432"
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 1G

  app:
    build: ./backend
    ports:
      - "8080:8080"
    environment:
      DATABASE_URL: postgres://postgres:postgres@db:5432/taskboard?sslmode=disable
      JWT_SECRET: research-secret-key
    depends_on:
      - db
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 1G

  frontend:
    build: ./frontend
    ports:
      - "5173:5173"
    depends_on:
      - app

【重要】deploy.resources.limits は必ず設定すること。
学習者間の実行環境差をなくすためのリソース制限です。

### シードデータスクリプト

`seed/seed.go` として以下の規模のデータを投入するスクリプトを作成してください：

- ユーザー: 100名
- ワークスペース: 5個
- ボード: 20個（各ワークスペースに4個）
- リスト: 各ボードに5個（計100個）
- カード: 各リストに平均20枚（計約2,000枚）
- コメント: 各カードに平均10件（計約20,000件）
- ラベル: 各ボードに5種類
- 添付ファイルレコード: 1,000件（実ファイルなし、パスのみ）

スクリプトは `go run seed/seed.go` で実行可能にしてください。

### 研究者用ドキュメント

`docs/RESEARCHER_NOTES.md` に以下を記載してください：

## 脆弱箇所の実装位置

### A: N+1問題
- ファイル: repository/board.go
- 関数名: [実際の関数名]
- 顕在化条件: 100カード以上のボードに10並列アクセスで p(95) 2秒超

### B: インデックスなしLIKE検索
- ファイル: repository/card.go
- 関数名: [実際の関数名]
- 顕在化条件: カード1,000件・コメント10,000件で5並列検索で p(95) 1.5秒超

### C: キャッシュなし集計
- ファイル: repository/workspace.go
- 関数名: [実際の関数名]
- 顕在化条件: 20並列アクセスで p(95) 3秒超

### D: 同期サムネイル生成
- ファイル: handler/attachment.go
- 関数名: [実際の関数名]
- 顕在化条件: 5MBの画像を10並列アップロードで他APIの応答時間も劣化

## 正解k6スクリプト（参考）

[各脆弱箇所を検出するための k6 スクリプト例を記載]

---

最後にすべて実装が完了したら、以下を確認してください：
1. docker compose up でアプリが起動すること
2. go run seed/seed.go でシードデータが投入されること
3. 各APIにリクエストを送って正常レスポンスが返ること
```

---

## 補足: 実装後の脆弱箇所検証チェックリスト

```
## 脆弱箇所の動作確認（実装完了後に実施）

以下を確認してシードデータ投入後に各脆弱箇所が顕在化することを検証してください。

### A（N+1）の確認
k6スクリプト例：
import http from 'k6/http';
import { check } from 'k6';
export const options = { vus: 10, duration: '30s' };
export default function () {
  const res = http.get('http://localhost:8080/api/boards/[100カードのボードID]', {
    headers: { Authorization: 'Bearer [token]' }
  });
  check(res, {
    'status 200': (r) => r.status === 200,
    'has cards': (r) => r.json().lists.length > 0,
  });
}
期待値：p(95) が 2秒以上になること

### B（LIKE検索）の確認
import http from 'k6/http';
export const options = { vus: 5, duration: '30s' };
export default function () {
  http.get('http://localhost:8080/api/boards/[ボードID]/cards/search?q=test', {
    headers: { Authorization: 'Bearer [token]' }
  });
}
期待値：p(95) が 1.5秒以上になること

### C（集計）の確認
import http from 'k6/http';
export const options = { vus: 20, duration: '30s' };
export default function () {
  http.get('http://localhost:8080/api/workspaces/[ワークスペースID]/dashboard', {
    headers: { Authorization: 'Bearer [token]' }
  });
}
期待値：p(95) が 3秒以上になること

### D（同期サムネイル）の確認
並列でファイルアップロードを実行し、同時に別のAPIの応答時間が劣化することを確認。
期待値：アップロード中にボード詳細取得の p(95) が通常より劣化すること
```
