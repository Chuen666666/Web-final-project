CREATE TABLE diaries (
  owner_id TEXT NOT NULL,
  id TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  analysis_status TEXT NOT NULL DEFAULT 'not_requested'
    CHECK (analysis_status IN ('not_requested', 'failed', 'succeeded')),
  analysis_result TEXT,
  PRIMARY KEY (owner_id, id)
) WITHOUT ROWID;
