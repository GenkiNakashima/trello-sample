# Performance Testing Learning Support App - Researcher Notes

This document is designed for performance testing researchers, educators, and students. It details the 4 performance vulnerabilities intentionally embedded in this application, the exact locations of their implementation, the conditions under which they manifest, and the matching `k6` load testing script templates to analyze them.

---

## 1. Intentional Performance Bottlenecks Reference

The application contains 4 different types of performance bottlenecks tailored to teach standard load testing patterns:

| Vulnerability ID | Vulnerability Type | Target File Path | Target Function Name | Expected Symptom |
| :--- | :--- | :--- | :--- | :--- |
| **Vulnerability A** | **N+1 Database Querying** | `backend/repository/board.go` | `GetDetail` | `p(95) > 2s` with 10 concurrent users querying a 100-card board. |
| **Vulnerability B** | **Indexless Text `LIKE` Search** | `backend/repository/card.go` | `Search` | `p(95) > 1.5s` with 5 concurrent users searching cards. |
| **Vulnerability C** | **Uncached Heavy Analytics** | `backend/repository/workspace.go` | `GetDashboard` | `p(95) > 3.0s` with 20 concurrent users accessing dashboard. |
| **Vulnerability D** | **Synchronous Image Thumbnailing** | `backend/handler/attachment.go` | `UploadAttachment` | Severe degradation of other endpoints during concurrent uploads. |

---

## 2. Bottleneck Breakdown & k6 Verification Scripts

Below are detailed explanations of each bottleneck and the corresponding k6 scripts.

> [!TIP]
> **Authentication Setup**:
> All protected endpoints require a JWT token in the `Authorization` header. In the scripts below, we automatically perform a login in the k6 `setup()` block using the seeded credentials (`user0@example.com` / `password123`) to fetch the token.

### 2.1 Vulnerability A: N+1 Database Querying

- **Explanation**: When retrieving the board details (which includes the columns/lists and cards), the database repository performs a single query to get the card list. Then, inside a sequential `for` loop, it executes **three separate queries per card** to dynamically fetch user info, label details, and comment count.
- **Symptom**: Query time scales linearly with the number of cards (`O(N)`). Under load, this saturates the PostgreSQL connection pool.
- **k6 Script (`k6_vulnerability_a.js`)**:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)>2000'], // Expect p(95) latency over 2 seconds
  },
};

// Login once at setup
export function setup() {
  const loginRes = http.post('http://localhost:8080/api/auth/login', JSON.stringify({
    email: 'user0@example.com',
    password: 'password123',
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
  
  const token = loginRes.json('token');
  
  // Find a board ID to query (we'll fetch from the user's boards list)
  const boardsRes = http.get('http://localhost:8080/api/workspaces/00000000-0000-0000-0000-000000000001/boards', {
    headers: { Authorization: `Bearer ${token}` }
  });
  
  const boardId = boardsRes.json('0.id'); // Pick first board
  return { token, boardId };
}

export default function (data) {
  const params = {
    headers: {
      Authorization: `Bearer ${data.token}`,
      'Content-Type': 'application/json',
    },
  };

  const res = http.get(`http://localhost:8080/api/boards/${data.boardId}`, params);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'lists are loaded': (r) => r.json().lists && r.json().lists.length > 0,
  });

  sleep(1);
}
```

---

### 2.2 Vulnerability B: Indexless Text `LIKE` Search

- **Explanation**: The search endpoint performs a wild-card search (`LIKE '%q%'`) across `cards.title`, `cards.description`, and `comments.body`. Because PostgreSQL indexes on standard fields do not index substrings, and we **intentionally omitted** GIN/Trigram indexes on these text fields, PostgreSQL is forced to perform a complete sequential table scan and hash JOINs across all tables.
- **Symptom**: Drastic latency spikes when querying common letters (e.g., `q=test`) as the table size grows.
- **k6 Script (`k6_vulnerability_b.js`)**:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 5,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)>1500'], // Expect p(95) latency over 1.5 seconds
  },
};

export function setup() {
  const loginRes = http.post('http://localhost:8080/api/auth/login', JSON.stringify({
    email: 'user0@example.com',
    password: 'password123',
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
  const token = loginRes.json('token');
  
  const boardsRes = http.get('http://localhost:8080/api/workspaces/00000000-0000-0000-0000-000000000001/boards', {
    headers: { Authorization: `Bearer ${token}` }
  });
  const boardId = boardsRes.json('0.id');
  return { token, boardId };
}

export default function (data) {
  const params = {
    headers: {
      Authorization: `Bearer ${data.token}`,
    },
  };

  // Perform full-text LIKE search for "test" (common phrase in comments seed)
  const res = http.get(`http://localhost:8080/api/boards/${data.boardId}/cards/search?q=test`, params);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'has search results': (r) => r.json().cards !== undefined,
  });

  sleep(1);
}
```

---

### 2.3 Vulnerability C: Uncached Heavy Analytics Dashboard

- **Explanation**: The Workspace Dashboard displays analytics. To load it, the application runs **five intensive aggregate queries sequentially** (e.g., counting board totals, joining multiple entities to compute overdue cards, grouping users by task workload, calculating labels statistics). There is no cache layer, so the DB repeats this analytical computation on every HTTP request.
- **Symptom**: Complete server CPU exhaustion under high concurrency.
- **k6 Script (`k6_vulnerability_c.js`)**:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)>3000'], // Expect p(95) latency over 3 seconds
  },
};

export function setup() {
  const loginRes = http.post('http://localhost:8080/api/auth/login', JSON.stringify({
    email: 'user0@example.com',
    password: 'password123',
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
  return { token: loginRes.json('token') };
}

export default function (data) {
  const params = {
    headers: {
      Authorization: `Bearer ${data.token}`,
    },
  };

  // Target the first workspace dashboard
  const res = http.get('http://localhost:8080/api/workspaces/00000000-0000-0000-0000-000000000001/dashboard', params);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'has analytics data': (r) => r.json().card_count !== undefined,
  });

  sleep(1);
}
```

---

### 2.4 Vulnerability D: Synchronous Image Thumbnailing

- **Explanation**: When uploading an attachment, the system does not offload thumbnail generation to a background task (goroutine or message queue). Instead, it synchronously scales and saves **three distinct thumbnail resolutions** (256x256, 128x128, and 64x64) using the Lanczos image resampler before returning the HTTP 201 response.
- **Symptom**: Extreme response delay for file uploads. Under load, the backend’s CPU resources are completely consumed by image interpolation, which slows down all other non-related endpoints (like board details).
- **k6 Script (`k6_vulnerability_d.js`)**:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

// Let's create a dummy binary image for upload
const mockPng = open('./mock_image.png', 'b'); // Requires a small mock_image.png in same folder

export const options = {
  vus: 5,
  duration: '30s',
};

export function setup() {
  const loginRes = http.post('http://localhost:8080/api/auth/login', JSON.stringify({
    email: 'user0@example.com',
    password: 'password123',
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
  const token = loginRes.json('token');
  
  // Find a board and card to upload to
  const boardsRes = http.get('http://localhost:8080/api/workspaces/00000000-0000-0000-0000-000000000001/boards', {
    headers: { Authorization: `Bearer ${token}` }
  });
  const boardId = boardsRes.json('0.id');
  
  const boardDetailRes = http.get(`http://localhost:8080/api/boards/${boardId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  
  const cardId = boardDetailRes.json('lists.0.cards.0.id'); // Pick first card
  return { token, cardId };
}

export default function (data) {
  // Construct multi-part form data upload
  const uploadData = {
    file: http.file(mockPng, 'k6_test_image.png', 'image/png'),
  };

  const params = {
    headers: {
      Authorization: `Bearer ${data.token}`,
    },
  };

  const res = http.post(`http://localhost:8080/api/cards/${data.cardId}/attachments`, uploadData, params);

  check(res, {
    'upload status is 201': (r) => r.status === 201,
    'has thumbnail generated': (r) => r.json().thumbnail_path !== null,
  });

  sleep(2);
}
```

---

## 3. Recommended Educational Remediation Guide

For trainers and researchers, here are the target architectural changes to teach students how to fix these bottlenecks:

1. **Fixing Vulnerability A (N+1)**:
   - *Fix*: Replace sequential loops with a SQL `JOIN` or fetch relation lists in bulk using PostgreSQL's `IN` operator (e.g. `WHERE card_id IN (...)`), mapping comments, assignees, and labels in application memory.
2. **Fixing Vulnerability B (Indexless search)**:
   - *Fix*: Implement PostgreSQL's `pg_trgm` (trigram) extension and define GIN indexes on search text columns:
     ```sql
     CREATE EXTENSION pg_trgm;
     CREATE INDEX idx_cards_title_trgm ON cards USING gin (title gin_trgm_ops);
     ```
3. **Fixing Vulnerability C (Uncached stats)**:
   - *Fix*: Add a cache layer (e.g., Redis or an in-memory cache like `go-cache`) with a TTL of 1-5 minutes to prevent analytical queries from hammering the DB on every refresh.
4. **Fixing Vulnerability D (Sync image resample)**:
   - *Fix*: Decouple image processing by executing thumbnailing inside an asynchronous goroutine (`go generateThumbnails(...)`) or sending upload tasks to a background worker queue (e.g., RabbitMQ, Redis Pub/Sub, or Go channels).
