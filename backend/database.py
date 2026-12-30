"""SQLite persistence and audit logging for Naukri Suraksha AI."""
from __future__ import annotations

import json
import sqlite3
from typing import Any, Dict, List, Optional

def init_db(db_path: str) -> None:
    with sqlite3.connect(db_path) as conn:
        conn.execute("CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, submission_id TEXT NOT NULL, outcome TEXT NOT NULL, confidence TEXT NOT NULL, redacted_notes TEXT NOT NULL, moderation_status TEXT NOT NULL, reviewer_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)")
        conn.execute("CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, action TEXT NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL)")

def insert_feedback(db_path: str, entry_id: str, submission_id: str, outcome: str, confidence: str, redacted_notes: str, now_iso: str) -> bool:
    init_db(db_path)
    with sqlite3.connect(db_path) as conn:
        if conn.execute("SELECT id FROM feedback WHERE id = ?", (entry_id,)).fetchone():
            return False
        conn.execute("INSERT INTO feedback (id, submission_id, outcome, confidence, redacted_notes, moderation_status, reviewer_note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending_human_review', '', ?, ?)", (entry_id, submission_id, outcome, confidence, redacted_notes, now_iso, now_iso))
        conn.execute("INSERT INTO audit_log (entity_type, entity_id, action, payload_json, created_at) VALUES ('feedback', ?, 'submitted', ?, ?)", (entry_id, json.dumps({"outcome": outcome, "confidence": confidence}), now_iso))
    return True

def list_feedback(db_path: str, status: Optional[str] = None) -> List[Dict[str, Any]]:
    init_db(db_path)
    with sqlite3.connect(db_path) as conn:
        conn.row_factory = sqlite3.Row
        if status:
            rows = conn.execute("SELECT id, submission_id, outcome, confidence, redacted_notes, moderation_status, reviewer_note, created_at, updated_at FROM feedback WHERE moderation_status = ? ORDER BY created_at DESC", (status,)).fetchall()
        else:
            rows = conn.execute("SELECT id, submission_id, outcome, confidence, redacted_notes, moderation_status, reviewer_note, created_at, updated_at FROM feedback ORDER BY created_at DESC").fetchall()
    return [dict(r) for r in rows]

def decide_feedback(db_path: str, feedback_id: str, status: str, reviewer_note: str, now_iso: str) -> bool:
    init_db(db_path)
    with sqlite3.connect(db_path) as conn:
        cur = conn.execute("UPDATE feedback SET moderation_status = ?, reviewer_note = ?, updated_at = ? WHERE id = ?", (status, reviewer_note, now_iso, feedback_id))
        if cur.rowcount == 0:
            return False
        conn.execute("INSERT INTO audit_log (entity_type, entity_id, action, payload_json, created_at) VALUES ('feedback', ?, 'moderated', ?, ?)", (feedback_id, json.dumps({"status": status}), now_iso))
    return True
