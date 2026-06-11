"""SQLite history store.

Each ``/predict`` call inserts one row. Summary fields are stored as columns;
the full analysis is stored as JSON in ``full_json``.
"""
from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path

DB_PATH: str = os.environ.get(
    "EPILEPSY_DB_PATH",
    str(Path(__file__).resolve().parents[1] / "history.db"),
)


def _conn() -> sqlite3.Connection:
    """Open a SQLite connection with row access by column name."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create the ``history`` table if it does not exist."""
    with _conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS history (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at      TEXT,
                filename        TEXT,
                verdict         TEXT,
                verdict_class   INTEGER,
                n_segments      INTEGER,
                pct_inter       REAL,
                pct_pre         REAL,
                pct_ictal       REAL,
                preictal_risk   REAL,
                has_ground_truth INTEGER DEFAULT 0,
                full_json       TEXT
            )
            """
        )


def insert(analysis: dict) -> int:
    """Insert one analysis and return its new row id.

    Args:
        analysis: The full analysis dict from :func:`model.analyze`.

    Returns:
        The auto-generated row id.
    """
    summary = analysis["summary"]
    percentages = summary["percentages"]
    has_gt = 1 if (analysis.get("ground_truth") or {}).get("available") else 0
    with _conn() as conn:
        cursor = conn.execute(
            """
            INSERT INTO history
                (created_at, filename, verdict, verdict_class, n_segments,
                 pct_inter, pct_pre, pct_ictal, preictal_risk, has_ground_truth, full_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                analysis["created_at"],
                analysis["filename"],
                analysis["verdict"],
                analysis["verdict_class"],
                summary["n_segments"],
                percentages["inter"],
                percentages["pre"],
                percentages["ictal"],
                analysis["preictal_risk"],
                has_gt,
                json.dumps(analysis, ensure_ascii=False),
            ),
        )
        return int(cursor.lastrowid)


def list_history(limit: int = 100) -> list[dict]:
    """Return recent analyses (summary columns only), newest first.

    Args:
        limit: Maximum number of rows to return.

    Returns:
        A list of summary dicts for the dashboard.
    """
    with _conn() as conn:
        rows = conn.execute(
            """
            SELECT id, created_at, filename, verdict, verdict_class, n_segments,
                   pct_inter, pct_pre, pct_ictal, preictal_risk, has_ground_truth
            FROM history
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(row) for row in rows]


def get_by_id(item_id: int) -> dict | None:
    """Return the full analysis for one id, or ``None`` if not found."""
    with _conn() as conn:
        row = conn.execute(
            "SELECT full_json FROM history WHERE id = ?", (item_id,)
        ).fetchone()
        if row is None:
            return None
        data = json.loads(row["full_json"])
        data["id"] = item_id
        return data


def delete(item_id: int) -> bool:
    """Delete one analysis by id. Return ``True`` if a row was removed."""
    with _conn() as conn:
        cursor = conn.execute("DELETE FROM history WHERE id = ?", (item_id,))
        return cursor.rowcount > 0
