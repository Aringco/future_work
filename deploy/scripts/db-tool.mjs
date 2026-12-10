// 계정 데이터(SQLite) 관리 도구. 앱 컨테이너 안의 node로 돌린다 (이미지에 node:sqlite가 있다):
//   docker exec -i career-app-1 node --input-type=module - <명령> [인자] < deploy/scripts/db-tool.mjs
// 명령:
//   backup <출력.db>            지금 DB를 한 파일로 복사 (VACUUM INTO, 쓰는 중에도 안전)
//   restore <백업.db>           백업의 사용자 행으로 지금 DB의 같은 사용자 행을 바꾼다 (백업에 없는 사용자는 그대로)
//   import-cloud <파일.json> [--force]
//                               Supabase 클라우드에서 받은 [{sub, data, rev, updated_at}]을 "google:<sub>" 행으로 넣는다.
//                               이미 행이 있는 사용자는 건너뛴다 (--force면 덮어씀)
//   count                       저장된 사용자 수
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

const DB = process.env.CAREER_DB_PATH || "/app/state/career.db";
const [cmd, arg, flag] = process.argv.slice(2);
const db = new DatabaseSync(DB);
db.exec("PRAGMA busy_timeout = 5000");
// 아직 아무도 로그인하지 않아 앱이 테이블을 만들기 전에도 동작하게 (src/lib/server/user-data-db.ts와 같은 정의)
db.exec(`CREATE TABLE IF NOT EXISTS user_data (
  user_id    TEXT PRIMARY KEY,
  data       TEXT NOT NULL,
  rev        INTEGER NOT NULL DEFAULT 1 CHECK (rev >= 1),
  updated_at TEXT NOT NULL
)`);
const count = () => db.prepare("SELECT count(*) AS n FROM user_data").get().n;
const quote = (s) => `'${String(s).replaceAll("'", "''")}'`;

switch (cmd) {
  case "backup":
    db.exec(`VACUUM INTO ${quote(arg)}`);
    console.log(`backup: ${count()}명 → ${arg}`);
    break;
  case "restore": {
    db.exec(`ATTACH DATABASE ${quote(arg)} AS b`);
    db.exec("BEGIN");
    const n = db
      .prepare(
        `INSERT INTO user_data (user_id, data, rev, updated_at) SELECT user_id, data, rev, updated_at FROM b.user_data WHERE true
         ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, rev = excluded.rev, updated_at = excluded.updated_at`,
      )
      .run().changes;
    db.exec("COMMIT");
    console.log(`restore: ${n}명 되살림 (지금 ${count()}명)`);
    break;
  }
  case "import-cloud": {
    const rows = JSON.parse(readFileSync(arg, "utf8")) ?? [];
    const sql =
      flag === "--force"
        ? `INSERT INTO user_data (user_id, data, rev, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, rev = excluded.rev, updated_at = excluded.updated_at`
        : "INSERT INTO user_data (user_id, data, rev, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING";
    const ins = db.prepare(sql);
    let added = 0;
    db.exec("BEGIN");
    for (const r of rows) {
      if (!r?.sub || r.data == null) continue;
      added += Number(ins.run(`google:${r.sub}`, JSON.stringify(r.data), Number(r.rev) || 1, String(r.updated_at ?? new Date().toISOString())).changes);
    }
    db.exec("COMMIT");
    console.log(`import-cloud: 받은 ${rows.length}명 중 ${added}명 넣음${added < rows.length ? " (이미 있는 사용자는 건너뜀 — 덮어쓰려면 --force)" : ""}`);
    break;
  }
  case "count":
    console.log(count());
    break;
  default:
    console.error("명령: backup <파일> | restore <파일> | import-cloud <파일.json> [--force] | count");
    process.exit(1);
}
