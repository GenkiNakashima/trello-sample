// =====================================================================
// Level 2: 負荷条件の適切さ
// =====================================================================
// 評価対象: VU数・duration・シナリオ構成が仕様書の再現条件に合致
//
// このレベルの特徴:
//   - 仕様書の「10並列アクセスで顕在化」を読んで VUs=10 を設定
//   - duration を適切に設定（30秒〜数分）
//   - setup() で認証を済ませて token を取得
//   - しかし check() がない、または status だけしか見ていない
//   - threshold もないので、結果が「成功」で終わる
//
// このレベルでわかること:
//   - 応答時間の数値は出るが、それを「合格」「不合格」と判定できない
//   - エラー率0%でも、実際にはボディが壊れている可能性に気付けない
//   - 「p(95)が2.3秒だった」→「で？」となる
//
// 偽成功の発生例:
//   - サーバーが負荷で500を返していても、status確認なしならスルー
//   - レスポンスが空のJSONでも、リクエスト自体は成功扱い
// =====================================================================

import http from 'k6/http';
import { sleep } from 'k6';

export const options = {
  vus: 10,           // 仕様書通り10並列
  duration: '30s',   // 30秒間負荷をかける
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

  // ボードIDを取得
  const boardsRes = http.get(
    'http://localhost:8080/api/workspaces/00000000-0000-0000-0000-000000000001/boards',
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const boardId = boardsRes.json('0.id');

  return { token, boardId };
}

export default function (data) {
  // リクエストは投げているが、結果を一切検証していない
  http.get(`http://localhost:8080/api/boards/${data.boardId}`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });

  sleep(1);
}

// よくある学習者の発言:
//   「p(95)が2.3秒でした。遅いです」
//   → でも、それが「異常」なのか「想定内」なのか判断する基準がない
//   → サーバーが500を返していても気付かない可能性がある
