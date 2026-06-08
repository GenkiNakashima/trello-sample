// =====================================================================
// Level 4: 結果の解釈（最高レベル）
// =====================================================================
// 評価対象:
//   - Level 3 の要件をすべて満たす
//   - 結果ログから p(95) やエラー率を正しく読み取れる
//   - ボトルネックの存在と影響を結果から推論できる
//   - http_req_failed の意味を正しく理解している
//
// このレベルの特徴:
//   - カスタムメトリクスでカード数と応答時間の相関を追跡
//   - タグ付けでセットアップ処理と本番リクエストを分離
//   - 段階的負荷（ramp-up）で「いつから劣化が始まるか」を観測
//   - グループ化でメトリクスを構造化
//   - 結果ファイルへの出力で事後分析を可能に
//
// このレベルでわかること:
//   - ボトルネックが「いつから・どのくらい・どのパターンで」発生するか
//   - データ量（カード数）と応答時間の関係性 → 仮説立てが可能
//     例: カード数100→応答2.3s、カード数50→応答1.2s
//         → 線形劣化 → N+1の可能性が高い、と推論できる
//   - 偽成功と真の成功の区別が完全にできる
//
// このレベルでも k6 だけではわからないこと:
//   - 根本原因の特定（N+1 なのか / インデックスなのか / ロックなのか）
//     → これはアプリログや EXPLAIN ANALYZE が必要
//     → 本研究のスコープ外
// =====================================================================

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Trend, Counter } from 'k6/metrics';

// カスタムメトリクス: ボード詳細取得の応答時間を独立して追跡
const boardDetailDuration = new Trend('board_detail_duration', true);
// カスタムメトリクス: 取得したカード総数を集計
const cardsRetrieved = new Counter('cards_retrieved');
// カスタムメトリクス: 偽成功検出（200だがボディが不正）
const falseSuccessCount = new Counter('false_success_count');

export const options = {
  // 段階的負荷上昇でボトルネックの発生点を観測
  stages: [
    { duration: '10s', target: 1 },   // ベースライン測定
    { duration: '20s', target: 5 },   // 軽負荷
    { duration: '20s', target: 10 },  // 仕様書の想定負荷
    { duration: '20s', target: 20 },  // 過負荷（劣化幅の観測）
    { duration: '10s', target: 0 },   // クールダウン
  ],
  thresholds: {
    // SLO に基づく合否基準
    'http_req_duration{name:board_detail}': ['p(95)<200'],
    'board_detail_duration': ['p(95)<200', 'p(99)<500'],
    'checks': ['rate>0.99'],
    'http_req_failed': ['rate<0.01'],
    'false_success_count': ['count<1'],  // 偽成功は1件でも許容しない
  },
  // 結果をJSON出力（事後分析用）
  summaryTrendStats: ['min', 'med', 'avg', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup() {
  // setup処理にタグ付けして本番リクエストと分離
  const loginRes = http.post(
    'http://localhost:8080/api/auth/login',
    JSON.stringify({
      email: 'user0@example.com',
      password: 'password123',
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'setup_login' },
    }
  );

  const token = loginRes.json('token');
  const boardsRes = http.get(
    'http://localhost:8080/api/workspaces/00000000-0000-0000-0000-000000000001/boards',
    {
      headers: { Authorization: `Bearer ${token}` },
      tags: { name: 'setup_boards' },
    }
  );
  const boardId = boardsRes.json('0.id');

  console.log(`[Setup] Authenticated, target board: ${boardId}`);
  return { token, boardId };
}

export default function (data) {
  group('board_detail_retrieval', () => {
    const res = http.get(`http://localhost:8080/api/boards/${data.boardId}`, {
      headers: { Authorization: `Bearer ${data.token}` },
      tags: { name: 'board_detail', endpoint: 'GET_/api/boards/:id' },
    });

    // カスタムメトリクスに記録
    boardDetailDuration.add(res.timings.duration);

    // 偽成功の検出
    const isStatusOk = res.status === 200;
    const hasValidBody = res.body && res.body.length > 0;
    const hasExpectedStructure =
      hasValidBody &&
      res.json('id') !== undefined &&
      Array.isArray(res.json('lists'));

    // status は 200 だが構造が不正 = 偽成功
    if (isStatusOk && !hasExpectedStructure) {
      falseSuccessCount.add(1);
      console.warn(
        `[False Success] status=200 but invalid body. ` +
          `body_size=${res.body ? res.body.length : 0}, ` +
          `duration=${res.timings.duration}ms`
      );
    }

    // 取得したカード数を計測（データ量と応答時間の相関分析用）
    if (hasExpectedStructure) {
      const lists = res.json('lists');
      let totalCards = 0;
      lists.forEach((list) => {
        if (list.cards) totalCards += list.cards.length;
      });
      cardsRetrieved.add(totalCards);
    }

    check(res, {
      'status is 200': () => isStatusOk,
      'body is not empty': () => hasValidBody,
      'body structure is valid': () => hasExpectedStructure,
      'response under SLO (200ms)': () => res.timings.duration < 200,
    });
  });

  sleep(1);
}

// 実行後の解釈例（学習者の考察レポート）:
//
//   【観測結果】
//   - VUs=1 ベースライン: p(95)=85ms, cards_retrieved/iter=100
//   - VUs=5:  p(95)=420ms（基準4倍超）
//   - VUs=10: p(95)=2,340ms（基準23倍超）← SPEC.md想定の劣化発生点
//   - VUs=20: p(95)=5,180ms（一部リクエストでタイムアウト寸前）
//
//   【推論】
//   - 応答時間がVU数にほぼ線形比例で増加 → スケール則が成立していない
//   - カード総数100の取得に2.3秒は明らかに過大
//   - エラー率は0%、checks合格率99%以上 → 機能的には正常動作
//   - しかしSLO（p(95)<200ms）を10倍以上超過 → 性能上は明確な異常
//
//   【ボトルネックの仮説】
//   - 応答時間がカード数に対して非線形（O(N)以上）に増加している可能性
//   - 1リクエストあたり何らかの逐次的な処理が走っている疑い
//   - 具体的な原因（N+1 / インデックス / ロック等）は k6 出力からは特定不可
//   - → アプリログ、SQL実行計画、APMでの追加調査が必要
