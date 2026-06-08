// =====================================================================
// Level 3: 検証の正確性（コードの書き方の最高レベル）
// =====================================================================
// 評価対象:
//   - check() で HTTP 200 だけでなくボディ内容を検証している
//   - threshold で合否基準が明確に定義されている
//   - 偽成功を防ぐ設計になっている
//
// このレベルの特徴:
//   - status だけでなくレスポンスボディの構造・内容まで検証
//   - SPEC.md の SLO（p(95) < 100ms）を根拠に threshold を設定
//   - check の合格率にも threshold を設定し、偽成功を検出可能に
//   - 失敗時は exit code が非ゼロになり、CI/CD に組み込み可能
//
// このレベルでわかること:
//   - 応答時間が合格基準を満たしているか自動判定できる
//   - レスポンスボディが期待通りか確認できる
//   - 「200だがボディが空」「タイムアウト寸前で部分的なレスポンス」を検出
//
// まだ不足している点:
//   - 結果の解釈やボトルネック推論のための追加情報（タグ・カスタム指標）がない
//   - 「なぜ遅いか」を考察する材料が応答時間以外にない
// =====================================================================

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    // SPEC.mdのSLO（p(95) < 200ms）を超えたら不合格
    http_req_duration: ['p(95)<200'],
    // checkの95%以上が合格しなければ不合格（偽成功防止）
    checks: ['rate>0.95'],
    // エラー率1%未満
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  const loginRes = http.post(
    'http://localhost:8080/api/auth/login',
    JSON.stringify({
      email: 'user0@example.com',
      password: 'password123',
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  const token = loginRes.json('token');
  const boardsRes = http.get(
    'http://localhost:8080/api/workspaces/00000000-0000-0000-0000-000000000001/boards',
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const boardId = boardsRes.json('0.id');

  return { token, boardId };
}

export default function (data) {
  const res = http.get(`http://localhost:8080/api/boards/${data.boardId}`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });

  // ステータスだけでなくボディの構造・内容まで検証（偽成功を防ぐ）
  check(res, {
    'status is 200': (r) => r.status === 200,
    'response body is not empty': (r) => r.body && r.body.length > 0,
    'has board id': (r) => r.json('id') !== undefined,
    'has lists array': (r) => Array.isArray(r.json('lists')),
    'lists are not empty': (r) => r.json('lists').length > 0,
    'first list has cards': (r) => Array.isArray(r.json('lists.0.cards')),
    'cards have comment_count': (r) => {
      const cards = r.json('lists.0.cards');
      return cards.length === 0 || cards[0].comment_count !== undefined;
    },
    'cards have assignee info': (r) => {
      const cards = r.json('lists.0.cards');
      return cards.length === 0 || cards[0].assignee !== undefined;
    },
  });

  sleep(1);
}

// このレベルの学習者の判断:
//   threshold violated: http_req_duration p(95)=2347ms > 200ms
//   → 「SLOを満たしていない。明らかな性能問題がある」と判定できる
//   → ただし「なぜ2347msなのか」「どこに時間がかかっているか」は不明
