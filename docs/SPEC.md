# task-mana 負荷テスト検証環境 - 学習者向け仕様書 (SPEC.md)

本書は、「負荷テスト学習支援研究」における学習者および検証者向けのシステム仕様書です。
本システムには、現実のWebアプリケーション開発で発生しやすい**複数の典型的な性能ボトルネック**が意図的に埋め込まれています。
学習者は、本書に記載されているAPI仕様および構成情報を元に、負荷テストツール（例：`k6`）を用いてシステムへ負荷をかけ、ボトルネックの位置と要因を特定・検証することを目標とします。

---

## 1. システム概要 & アーキテクチャ

本システムは、チームでのタスク管理を行うカンバンボードツール（Trello風アプリ）です。

```mermaid
graph LR
    User([ブラウザ / k6]) --> |HTTP| Frontend[React Frontend]
    User --> |HTTP / JWT| Backend[Go Echo API Server]
    Backend --> |SQL| Database[(PostgreSQL 16)]
```

### 1.1 実行環境の制約
コンテナオーケストレーションツール（Docker Compose）により、リソース（CPU/メモリ）に制限がかけられた状態で稼働しています。この制約があるため、非効率なコードやクエリが存在すると少数の同時実行ユーザー数でも顕著な性能遅延が発生します。

*   **コンテナ制限 (Go API / PostgreSQL)**
    *   **CPU**: 最大 `1.0 cpus`（1コア相当）
    *   **メモリ**: 最大 `1GB`
*   **データベース接続設定**:
    *   最大オープン接続数: `25`
    *   最大アイドル接続数: `25`

### 1.2 目標性能基準（SLO: Service Level Objectives）
システムの想定される目標パフォーマンスレベルは以下の通りです。この数値を大幅に超えるレスポンス時間が観測された場合、ボトルネックが存在する可能性が高いと判断できます。

*   **単一リクエスト時（通常負荷）**: `http_req_duration` p(95) < 100ms
*   **高負荷時（目標スループット）**: 同時アクティブユーザー（VUs）が一定規模に達した状態でも、エラー率 0.1% 未満、主要エンドポイントの p(95) が 200ms 以下を維持すること。

---

## 2. データベース構造 (スキーマ)

データベースには以下のテーブル群が定義されています。一部のテーブルには外部キー制約が張られていますが、インデックスの設計が適切であるかどうかも分析の対象となります。

```mermaid
erDiagram
    users ||--o{ cards : "assignee"
    users ||--o{ comments : "writes"
    workspaces ||--o{ boards : "has"
    boards ||--o{ lists : "contains"
    lists ||--o{ cards : "contains"
    cards ||--o{ comments : "has"
    cards ||--o{ attachments : "has"
    cards }o--o{ card_labels : "has"
    labels ||--o{ card_labels : "referenced by"

    users {
        uuid id PK
        string name
        string email
        string password_hash
        timestamp created_at
        timestamp updated_at
    }
    workspaces {
        uuid id PK
        string name
        timestamp created_at
        timestamp updated_at
    }
    boards {
        uuid id PK
        uuid workspace_id FK
        string name
        string description
        timestamp created_at
        timestamp updated_at
    }
    lists {
        uuid id PK
        uuid board_id FK
        string name
        integer position
        timestamp created_at
        timestamp updated_at
    }
    cards {
        uuid id PK
        uuid list_id FK
        uuid assignee_id FK
        string title
        string description
        integer position
        timestamp due_date
        timestamp created_at
        timestamp updated_at
    }
    comments {
        uuid id PK
        uuid card_id FK
        uuid user_id FK
        text body
        timestamp created_at
    }
    attachments {
        uuid id PK
        uuid card_id FK
        string file_name
        string file_path
        string thumbnail_path
        integer file_size
        timestamp created_at
    }
```

---

## 3. REST API 仕様

すべてのAPIリクエストは `http://localhost:8080` に対して送信します。
`/api/auth/` 以外の `/api/` プレフィックスが付く保護されたエンドポイントへアクセスする際は、リクエストヘッダーに `Authorization: Bearer <JWTトークン>` を含める必要があります。

### 3.1 認証関連 (Authentication)

#### 3.1.1 ユーザーログイン
既存のユーザーとして認証を行い、JWTトークンを取得します。

*   **URL**: `POST /api/auth/login`
*   **リクエストボディ (JSON)**:
    ```json
    {
      "email": "user0@example.com",
      "password": "password123"
    }
    ```
*   **レスポンス (200 OK)**:
    ```json
    {
      "token": "eyJhbGciOi...",
      "user": {
        "id": "...",
        "name": "...",
        "email": "..."
      }
    }
    ```

#### 3.1.2 新規ユーザー登録
新しいアカウントを作成します。

*   **URL**: `POST /api/auth/register`
*   **リクエストボディ (JSON)**:
    ```json
    {
      "name": "テストユーザー",
      "email": "test@example.com",
      "password": "password123"
    }
    ```
*   **レスポンス (201 Created)**: 登録されたユーザー情報

---

### 3.2 ワークスペース & ボード (Workspaces & Boards)

#### 3.2.1 ワークスペース内ボード一覧の取得
指定したワークスペースに所属するボードの一覧を取得します。

*   **URL**: `GET /api/workspaces/:id/boards`
*   **URLパラメータ**: `:id` - ワークスペースのUUID（初期シードデータには `00000000-0000-0000-0000-000000000001` から `...0005` までの5つのワークスペースが用意されています）
*   **レスポンス (200 OK)**: ボード情報オブジェクトの配列

#### 3.2.2 ボード詳細（カンバン情報）の取得
ボードに属するリスト（列）および、それぞれに属するカードのリストを取得します。カードには担当者（Assignee）情報やラベル、コメント数などの詳細が含まれます。

*   **URL**: `GET /api/boards/:id`
*   **URLパラメータ**: `:id` - ボードのUUID
*   **レスポンス (200 OK)**:
    ```json
    {
      "id": "board-uuid",
      "name": "ボード名",
      "lists": [
        {
          "id": "list-uuid",
          "name": "Todo",
          "cards": [
            {
              "id": "card-uuid",
              "title": "カードタイトル",
              "comment_count": 5,
              "assignee": { "id": "...", "name": "..." },
              "labels": [ { "id": "...", "name": "...", "color": "..." } ]
            }
          ]
        }
      ]
    }
    ```

#### 3.2.3 新規ボードの作成
新規ボードを作成します。

*   **URL**: `POST /api/boards`
*   **リクエストボディ (JSON)**:
    ```json
    {
      "workspace_id": "workspace-uuid",
      "name": "新しいプロジェクト",
      "description": "ボードの概要説明"
    }
    ```

---

### 3.3 カード & コメント (Cards & Comments)

#### 3.3.1 リスト（列）の作成
カンバンボード内に新しい列（リスト）を作成します。

*   **URL**: `POST /api/lists`
*   **リクエストボディ (JSON)**:
    ```json
    {
      "board_id": "board-uuid",
      "name": "作業中",
      "position": 2
    }
    ```

#### 3.3.2 カードの作成
特定のリストに新しいカードを作成します。

*   **URL**: `POST /api/cards`
*   **リクエストボディ (JSON)**:
    ```json
    {
      "list_id": "list-uuid",
      "title": "新規課題",
      "position": 1
    }
    ```

#### 3.3.3 カード情報の更新
カードの担当者変更や、説明文（description）などを更新します。

*   **URL**: `PUT /api/cards/:id`
*   **URLパラメータ**: `:id` - カードのUUID
*   **リクエストボディ (JSON、部分更新可能)**:
    ```json
    {
      "assignee_id": "user-uuid",
      "description": "タスクの詳細内容..."
    }
    ```

#### 3.3.4 カードの全文検索
ボード内のカードタイトル、カード説明文、およびコメント本文を対象に横断検索を行います。

*   **URL**: `GET /api/boards/:id/cards/search`
*   **URLパラメータ**: `:id` - ボードのUUID
*   **クエリパラメータ**: `q` - 検索キーワード（例: `?q=test`）
*   **レスポンス (200 OK)**: マッチしたカードオブジェクトの配列

#### 3.3.5 コメントの追加
カードに対してコメントを投稿します。

*   **URL**: `POST /api/comments`
*   **リクエストボディ (JSON)**:
    ```json
    {
      "card_id": "card-uuid",
      "body": "修正が完了しました。"
    }
    ```

---

### 3.4 統計ダッシュボード (Analytics)

#### 3.4.1 ワークスペース統計情報の取得
ワークスペースに所属する全ボード・全カードを対象に、カード総数、期日超過タスク、ユーザーごとのタスク割り当て状況、ラベルごとの使用割合などの集計データを取得します。

*   **URL**: `GET /api/workspaces/:id/dashboard`
*   **URLパラメータ**: `:id` - ワークスペースのUUID
*   **レスポンス (200 OK)**:
    ```json
    {
      "board_count": 5,
      "card_count": 250,
      "overdue_count": 12,
      "user_task_counts": [
        { "user_id": "...", "name": "ユーザー名", "task_count": 30 }
      ],
      "label_stats": [
        { "label_id": "...", "name": "BUG", "color": "#FF0000", "card_count": 15 }
      ]
    }
    ```

---

### 3.5 添付ファイル (Attachments)

#### 3.5.1 ファイルのアップロードとサムネイル生成
カードに対して画像ファイルを添付します。画像添付時、システムは画面表示用に複数解像度（256x256, 128x128, 64x64）のサムネイル画像を保存します。

*   **URL**: `POST /api/cards/:id/attachments`
*   **URLパラメータ**: `:id` - カードのUUID
*   **リクエスト形式**: `multipart/form-data`
*   **フォームフィールド**: `file` (ファイルのバイナリ)
*   **レスポンス (201 Created)**: アップロードされた添付ファイル情報（サムネイルパス含む）

---

## 4. 負荷テスト実施の手引き（学習者向け）

### 4.1 シミュレーションの基本ステップ
1.  **環境の用意とデータの初期化**:
    *   Docker Compose を用いてアプリを起動します。
    *   `go run seed/seed.go` を実行して、大量のシードデータを投入します（約2,000件のカード、約20,000件のコメントなどが作成されます）。
2.  **ベースラインテスト**:
    *   同時実行ユーザー数（VUs）を `1` または極少数に設定し、各エンドポイントにリクエストを投げて「正常時のレスポンス時間」を測定します。
3.  **ステップロードテスト（段階的負荷上昇）**:
    *   VUsを徐々に増やし（例: 5 -> 10 -> 20 -> 50）、スループット（RPS）と遅延（Latency）の推移をプロットします。
    *   どの時点でエラーが発生し始めるか、あるいは特定のAPIだけ極端にレスポンスが悪化するかを確認します。

### 4.2 性能分析と調査のポイント
*   **システムのメトリクス監視**: コンテナのCPU使用率・メモリ消費量（`docker stats`）を監視し、CPUがボトルネックになっているか、あるいはI/O（データベース接続待ち）になっているかを評価してください。
*   **プロファイリングとスロークエリ**: データベースのスロークエリログや、実行計画（`EXPLAIN ANALYZE`）を使用して、データベース側で時間がかかっている要因を調査してください。
*   **コードの確認**: APIのレスポンス時間に問題があるエンドポイントに紐づく、バックエンド側の実装ロジック（ループ構造、キャッシュの有無、同期/非同期処理の適用状態）を確認し、解決策を設計してください。
