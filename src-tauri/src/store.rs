use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

pub type Result<T> = std::result::Result<T, String>;

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum OutputLanguage {
    #[default]
    En,
    Es,
    Ca,
    De,
    Fr,
    It,
    Pt,
}

impl OutputLanguage {
    pub fn code(self) -> &'static str {
        match self {
            Self::En => "en",
            Self::Es => "es",
            Self::Ca => "ca",
            Self::De => "de",
            Self::Fr => "fr",
            Self::It => "it",
            Self::Pt => "pt",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::En => "English",
            Self::Es => "Spanish",
            Self::Ca => "Catalan",
            Self::De => "German",
            Self::Fr => "French",
            Self::It => "Italian",
            Self::Pt => "European Portuguese",
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ColorTheme {
    #[default]
    Green,
    Blue,
}

impl ColorTheme {
    pub fn code(self) -> &'static str {
        match self {
            Self::Green => "green",
            Self::Blue => "blue",
        }
    }
}

pub fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PlayerSide {
    White,
    Black,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Thread {
    pub title: String,
    pub id: String,
    pub fen: String,
    pub initial_fen: String,
    pub player_side: PlayerSide,
    pub tags: Vec<String>,
    pub tags_updated_at: i64,
    pub updated_at: i64,
}

impl Thread {
    fn from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            title: row.get(7)?,
            fen: row.get(1)?,
            tags: serde_json::from_str(&row.get::<_, String>(2)?).map_err(|e| {
                rusqlite::Error::FromSqlConversionFailure(
                    2,
                    rusqlite::types::Type::Text,
                    Box::new(e),
                )
            })?,
            updated_at: row.get(3)?,
            initial_fen: row.get(4)?,
            tags_updated_at: row.get(5)?,
            player_side: if row.get::<_, bool>(6)? { PlayerSide::Black } else { PlayerSide::White },
        })
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PositionSnapshot {
    pub id: String,
    pub fen: String,
    pub after_message_count: i64,
    pub created_at: i64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedVariation {
    pub id: String,
    pub fen: String,
    pub moves: Vec<String>,
    pub created_at: i64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub turn_id: String,
    pub role: String,
    pub content: String,
    pub fen: String,
    pub status: String,
    pub error: Option<String>,
    pub items: Value,
    pub created_at: i64,
    pub usage: Option<TurnUsage>,
}

#[derive(Clone, Default, Deserialize, Serialize)]
pub struct TurnUsage {
    pub model: String,
    pub requests: u32,
    pub responses: Vec<UsageReport>,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct UsageReport {
    pub id: String,
    pub model: String,
    pub usage: Value,
}

impl TurnUsage {
    pub fn record(&mut self, event: &Value) -> bool {
        if !matches!(
            event["type"].as_str(),
            Some("response.completed" | "response.incomplete" | "response.failed")
        ) {
            return false;
        }
        let response = &event["response"];
        let Some(id) = response["id"].as_str() else {
            return false;
        };
        let usage = &response["usage"];
        if self.responses.iter().any(|r| r.id == id)
            || ["input_tokens", "output_tokens", "total_tokens"]
                .iter()
                .any(|key| usage[key].as_u64().is_none())
        {
            return false;
        }
        self.responses.push(UsageReport {
            id: id.into(),
            model: response["model"].as_str().unwrap_or(&self.model).into(),
            usage: usage.clone(),
        });
        true
    }
}

#[derive(Serialize)]
pub struct ThreadDetail {
    pub thread: Thread,
    pub messages: Vec<Message>,
    pub positions: Vec<PositionSnapshot>,
}

pub struct Store(pub Connection);

fn validate_tags(tags: &[String]) -> Result<()> {
    let custom_count = tags
        .iter()
        .filter(|tag| !matches!(tag.as_str(), "White" | "Black"))
        .count();
    if custom_count > 8
        || tags
            .iter()
            .any(|tag| tag.trim().is_empty() || tag.chars().count() > 32 || tag.trim() != tag)
        || tags.iter().collect::<std::collections::HashSet<_>>().len() != tags.len()
    {
        return Err("Use up to 8 unique tags of 1-32 characters.".into());
    }
    Ok(())
}

fn position_title(input: &str) -> Result<&str> {
    let title = input.trim();
    if title.chars().count() > 60 || title.chars().any(char::is_control) {
        return Err("Use a title of up to 60 characters.".into());
    }
    Ok(title)
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let conn = Connection::open(path).map_err(|e| e.to_string())?;
        Self::init(conn)
    }

    fn init(mut conn: Connection) -> Result<Self> {
        conn.busy_timeout(std::time::Duration::from_secs(5))
            .map_err(|e| e.to_string())?;
        conn.execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS threads (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, fen TEXT NOT NULL, updated_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY, thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
                turn_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('user','assistant')),
                content TEXT NOT NULL, fen TEXT NOT NULL, status TEXT NOT NULL,
                error TEXT, items_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread_id, created_at);
            CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);").map_err(|e| e.to_string())?;
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        if version < 2 {
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            tx.execute_batch(
                "ALTER TABLE messages ADD COLUMN usage_json TEXT; PRAGMA user_version=2;",
            )
            .map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        if version < 3 {
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            tx.execute_batch(
                "ALTER TABLE threads ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'; PRAGMA user_version=3;",
            )
            .map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        if version < 4 {
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            // The user requested a fresh position library; account settings are retained.
            tx.execute_batch(
                "DELETE FROM threads;
                 ALTER TABLE threads ADD COLUMN initial_fen TEXT NOT NULL DEFAULT '';
                 ALTER TABLE threads ADD COLUMN tags_updated_at INTEGER NOT NULL DEFAULT 0;
                 CREATE TABLE position_snapshots (
                    id TEXT PRIMARY KEY,
                    thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
                    fen TEXT NOT NULL,
                    after_message_count INTEGER NOT NULL CHECK(after_message_count >= 0),
                    created_at INTEGER NOT NULL
                 );
                 CREATE INDEX positions_thread ON position_snapshots(thread_id);
                 PRAGMA user_version=4;",
            )
            .map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        // Version 5 removed titles. Older libraries can retain the original
        // column and its values now that titles are supported again.
        if version < 6 {
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            tx.execute_batch(
                "CREATE TABLE saved_variations (
                    id TEXT PRIMARY KEY,
                    thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
                    fen TEXT NOT NULL,
                    moves_json TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    UNIQUE(thread_id,fen,moves_json)
                 );
                 PRAGMA user_version=6;",
            ).map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        if version < 7 {
            // Existing analyses always displayed White at the bottom.
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            tx.execute_batch(
                "ALTER TABLE threads ADD COLUMN black_at_bottom INTEGER NOT NULL DEFAULT 0
                    CHECK(black_at_bottom IN (0,1));
                 PRAGMA user_version=7;",
            ).map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        if version < 8 {
            // Seed editable colour tags once. Removing one must survive reopening the app.
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            tx.execute_batch(
                "UPDATE threads
                    SET tags_json=json_insert(tags_json, '$[#]', CASE WHEN black_at_bottom THEN 'Black' ELSE 'White' END)
                  WHERE NOT EXISTS (SELECT 1 FROM json_each(threads.tags_json) WHERE value IN ('White','Black'));
                 PRAGMA user_version=8;",
            ).map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        if version < 9 {
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            let has_title: bool = tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('threads') WHERE name='title')",
                [], |row| row.get(0),
            ).map_err(|e| e.to_string())?;
            if !has_title {
                tx.execute_batch("ALTER TABLE threads ADD COLUMN title TEXT NOT NULL DEFAULT '';")
                    .map_err(|e| e.to_string())?;
            }
            tx.pragma_update(None, "user_version", 9).map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        conn.execute_batch("
            UPDATE messages SET status='interrupted', error='The app closed before this answer completed.'
                WHERE role='assistant' AND status='running';").map_err(|e| e.to_string())?;
        Ok(Self(conn))
    }

    pub fn setting(&self, key: &str) -> Result<Option<String>> {
        self.0
            .query_row("SELECT value FROM settings WHERE key=?", [key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        self.0.execute("INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", params![key,value])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn output_language(&self) -> Result<OutputLanguage> {
        match self.setting("output_language")? {
            None => Ok(OutputLanguage::default()),
            Some(code) => serde_json::from_value(Value::String(code))
                .map_err(|_| "Unsupported output language.".into()),
        }
    }

    pub fn color_theme(&self) -> Result<ColorTheme> {
        match self.setting("color_theme")? {
            None => Ok(ColorTheme::default()),
            Some(theme) if theme == "black" => Ok(ColorTheme::Blue),
            Some(theme) => serde_json::from_value(Value::String(theme))
                .map_err(|_| "Unsupported color theme.".into()),
        }
    }

    pub fn show_best_move(&self) -> Result<bool> {
        match self.setting("show_best_move")? {
            None => Ok(false),
            Some(value) => value.parse().map_err(|_| "Invalid move hint setting.".into()),
        }
    }

    pub fn list(&self) -> Result<Vec<Thread>> {
        let mut stmt = self
            .0
            .prepare(
                "SELECT id,fen,tags_json,updated_at,initial_fen,tags_updated_at,black_at_bottom,title FROM threads ORDER BY updated_at DESC, rowid DESC",
            )
            .map_err(|e| e.to_string())?;
        stmt.query_map([], Thread::from_row)
            .map_err(|e| e.to_string())?
            .collect::<std::result::Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn create(&self, fen: &str, tags: &[String], player_side: PlayerSide, title: &str) -> Result<Thread> {
        validate_tags(tags)?;
        let timestamp = now();
        let thread = Thread {
            title: position_title(title)?.into(),
            id: Uuid::new_v4().to_string(),
            fen: fen.into(),
            initial_fen: fen.into(),
            player_side,
            tags: tags.to_vec(),
            tags_updated_at: if tags.is_empty() { 0 } else { timestamp },
            updated_at: timestamp,
        };
        self.0
            .execute(
                "INSERT INTO threads(id,fen,tags_json,updated_at,initial_fen,tags_updated_at,black_at_bottom,title) VALUES (?,?,?,?,?,?,?,?)",
                params![thread.id, thread.fen, serde_json::to_string(tags).map_err(|e| e.to_string())?, thread.updated_at, thread.initial_fen, thread.tags_updated_at, player_side == PlayerSide::Black, thread.title],
            )
            .map_err(|e| e.to_string())?;
        Ok(thread)
    }

    pub fn detail(&self, id: &str) -> Result<ThreadDetail> {
        let thread = self
            .0
            .query_row(
                "SELECT id,fen,tags_json,updated_at,initial_fen,tags_updated_at,black_at_bottom,title FROM threads WHERE id=?",
                [id],
                Thread::from_row,
            )
            .map_err(|e| e.to_string())?;
        let mut stmt = self.0.prepare("SELECT id,turn_id,role,content,fen,status,error,items_json,created_at,usage_json FROM messages WHERE thread_id=? ORDER BY rowid").map_err(|e| e.to_string())?;
        let messages = stmt
            .query_map([id], |r| {
                let raw: String = r.get(7)?;
                let items = serde_json::from_str(&raw).map_err(|e| {
                    rusqlite::Error::FromSqlConversionFailure(
                        7,
                        rusqlite::types::Type::Text,
                        Box::new(e),
                    )
                })?;
                Ok(Message {
                    id: r.get(0)?,
                    turn_id: r.get(1)?,
                    role: r.get(2)?,
                    content: r.get(3)?,
                    fen: r.get(4)?,
                    status: r.get(5)?,
                    error: r.get(6)?,
                    items,
                    created_at: r.get(8)?,
                    usage: r
                        .get::<_, Option<String>>(9)?
                        .map(|raw| serde_json::from_str(&raw))
                        .transpose()
                        .map_err(|e| {
                            rusqlite::Error::FromSqlConversionFailure(
                                9,
                                rusqlite::types::Type::Text,
                                Box::new(e),
                            )
                        })?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<std::result::Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        let mut stmt = self.0.prepare(
            "SELECT id,fen,after_message_count,created_at FROM position_snapshots WHERE thread_id=? ORDER BY rowid",
        ).map_err(|e| e.to_string())?;
        let positions = stmt
            .query_map([id], |r| {
                Ok(PositionSnapshot {
                    id: r.get(0)?,
                    fen: r.get(1)?,
                    after_message_count: r.get(2)?,
                    created_at: r.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<std::result::Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(ThreadDetail {
            thread,
            messages,
            positions,
        })
    }

    pub fn update(&self, id: &str, tags: Option<&[String]>, title: Option<&str>) -> Result<()> {
        let title = title.map(position_title).transpose()?;
        if let Some(tags) = tags {
            validate_tags(tags)?;
        }
        let tags = tags
            .map(serde_json::to_string)
            .transpose()
            .map_err(|e| e.to_string())?;
        let n = self
            .0
            .execute(
                "UPDATE threads SET
                 tags_updated_at=CASE WHEN ?1 IS NOT NULL AND ?1 != tags_json THEN ?2 ELSE tags_updated_at END,
                 tags_json=COALESCE(?1,tags_json),title=COALESCE(?4,title),updated_at=?2 WHERE id=?3",
                params![tags, now(), id, title],
            )
            .map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("Thread not found.".into());
        }
        Ok(())
    }

    pub fn delete(&self, id: &str) -> Result<()> {
        self.0
            .execute("DELETE FROM threads WHERE id=?", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn variations(&self, thread_id: &str) -> Result<Vec<SavedVariation>> {
        let exists: bool = self.0.query_row("SELECT EXISTS(SELECT 1 FROM threads WHERE id=?)", [thread_id], |r| r.get(0)).map_err(|e| e.to_string())?;
        if !exists { return Err("Thread not found.".into()); }
        let mut stmt = self.0.prepare("SELECT id,fen,moves_json,created_at FROM saved_variations WHERE thread_id=? ORDER BY created_at DESC,rowid DESC").map_err(|e| e.to_string())?;
        stmt.query_map([thread_id], |r| {
            Ok(SavedVariation {
                id: r.get(0)?,
                fen: r.get(1)?,
                moves: serde_json::from_str(&r.get::<_, String>(2)?).map_err(|e| rusqlite::Error::FromSqlConversionFailure(2, rusqlite::types::Type::Text, Box::new(e)))?,
                created_at: r.get(3)?,
            })
        }).map_err(|e| e.to_string())?.collect::<std::result::Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn save_variation(&self, thread_id: &str, fen: &str, moves: &[String]) -> Result<SavedVariation> {
        if moves.is_empty() || moves.len() > 128 || moves.iter().any(|m| m.len() > 5 || m.parse::<cozy_chess::Move>().is_err()) {
            return Err("A variation must contain 1-128 legal moves.".into());
        }
        let fen = crate::chess::position(fen, &[])?.to_string();
        crate::chess::position(&fen, moves)?;
        let moves_json = serde_json::to_string(moves).map_err(|e| e.to_string())?;
        self.0.execute(
            "INSERT INTO saved_variations(id,thread_id,fen,moves_json,created_at) VALUES (?,?,?,?,?) ON CONFLICT(thread_id,fen,moves_json) DO NOTHING",
            params![Uuid::new_v4().to_string(), thread_id, fen, moves_json, now()],
        ).map_err(|e| e.to_string())?;
        self.0.query_row("SELECT id,created_at FROM saved_variations WHERE thread_id=? AND fen=? AND moves_json=?", params![thread_id, fen, moves_json], |r| {
            Ok(SavedVariation {id: r.get(0)?, fen: fen.clone(), moves: moves.to_vec(), created_at: r.get(1)?})
        }).map_err(|e| e.to_string())
    }

    pub fn delete_variation(&self, thread_id: &str, id: &str) -> Result<()> {
        let count = self.0.execute("DELETE FROM saved_variations WHERE thread_id=? AND id=?", params![thread_id, id]).map_err(|e| e.to_string())?;
        if count == 0 { return Err("Saved variation not found.".into()); }
        Ok(())
    }

    pub fn history(&self, id: &str) -> Result<(Vec<Value>, PlayerSide)> {
        let detail = self.detail(id)?;
        let complete: std::collections::HashSet<_> = detail
            .messages
            .iter()
            .filter(|m| m.role == "assistant" && m.status == "completed")
            .map(|m| m.turn_id.as_str())
            .collect();
        let mut input = Vec::new();
        for m in &detail.messages {
            if !complete.contains(m.turn_id.as_str()) {
                continue;
            }
            if m.role == "user" {
                input.push(user_input(&m.content, &m.fen));
            } else {
                input.extend(
                    m.items
                        .as_array()
                        .ok_or("Invalid saved response items")?
                        .iter()
                        .cloned(),
                );
            }
        }
        Ok((input, detail.thread.player_side))
    }

    pub fn begin_turn(&mut self, id: &str, text: &str, fen: &str) -> Result<String> {
        let turn = Uuid::new_v4().to_string();
        let tx = self.0.transaction().map_err(|e| e.to_string())?;
        for role in ["user", "assistant"] {
            tx.execute("INSERT INTO messages(id,thread_id,turn_id,role,content,fen,status,created_at) VALUES (?,?,?,?,?,?,?,?)",
                params![Uuid::new_v4().to_string(),id,turn,role,if role=="user" {text}else{""},fen,if role=="user" {"completed"}else{"running"},now()]).map_err(|e| e.to_string())?;
        }
        tx.execute("UPDATE threads SET fen=?,updated_at=? WHERE id=?",params![fen,now(),id]).map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(turn)
    }

    pub fn finish_turn(
        &self,
        turn: &str,
        content: &str,
        items: &[Value],
        status: &str,
        error: Option<&str>,
    ) -> Result<()> {
        self.0.execute("UPDATE messages SET content=?,items_json=?,status=?,error=? WHERE turn_id=? AND role='assistant'",
            params![content,serde_json::to_string(items).map_err(|e| e.to_string())?,status,error,turn]).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn save_usage(&self, turn: &str, usage: &TurnUsage) -> Result<()> {
        self.0
            .execute(
                "UPDATE messages SET usage_json=? WHERE turn_id=? AND role='assistant'",
                params![
                    serde_json::to_string(usage).map_err(|e| e.to_string())?,
                    turn
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

pub fn user_input(text: &str, fen: &str) -> Value {
    json!({"role":"user","content":[{"type":"input_text","text":format!("Position snapshot (FEN): {fen}\n\n{text}")}]})
}

#[cfg(test)]
mod tests {
    use super::*;
    const FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    #[test]
    fn history_keeps_complete_wire_items_and_snapshots_only() {
        let mut db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let t = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        let turn = db.begin_turn(&t.id, "Assess this", FEN).unwrap();
        assert!(db.history(&t.id).unwrap().0.is_empty());
        let items = vec![
            json!({"type":"function_call","call_id":"one"}),
            json!({"type":"function_call_output","call_id":"one","output":"{}"}),
            json!({"type":"message","role":"assistant","content":[]}),
        ];
        db.finish_turn(&turn, "An answer", &items, "completed", None)
            .unwrap();
        let history = db.history(&t.id).unwrap();
        assert_eq!(history.0.len(), 4);
        assert!(
            history.0[0]["content"][0]["text"]
                .as_str()
                .unwrap()
                .contains(FEN)
        );
        let failed = db.begin_turn(&t.id, "Try again", FEN).unwrap();
        db.finish_turn(&failed, "", &[], "failed", Some("offline"))
            .unwrap();
        assert_eq!(db.history(&t.id).unwrap(), history);
        db.delete(&t.id).unwrap();
        assert_eq!(
            db.0.query_row("SELECT count(*) FROM messages", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
    #[test]
    fn restart_retains_threads_and_marks_unfinished_turns() {
        let path = std::env::temp_dir().join(format!("kibitz-test-{}.db", Uuid::new_v4()));
        let id;
        {
            let mut db = Store::open(&path).unwrap();
            db.set_setting("output_language", OutputLanguage::Ca.code())
                .unwrap();
            db.set_setting("show_best_move", "true").unwrap();
            let t = db.create(FEN, &[], PlayerSide::White, "").unwrap();
            id = t.id;
            let turn = db.begin_turn(&id, "hello", FEN).unwrap();
            let mut usage = TurnUsage {
                model: "test-model".into(),
                requests: 2,
                ..Default::default()
            };
            assert!(usage.record(&json!({"type":"response.completed","response":{"id":"r1","usage":{"input_tokens":10,"output_tokens":5,"total_tokens":15}}})));
            db.save_usage(&turn, &usage).unwrap();
        }
        {
            let db = Store::open(&path).unwrap();
            assert_eq!(db.output_language().unwrap(), OutputLanguage::Ca);
            assert!(db.show_best_move().unwrap());
            let detail = db.detail(&id).unwrap();
            assert!(detail.thread.tags.is_empty());
            let message = &detail.messages[1];
            assert_eq!(message.status, "interrupted");
            let usage = message.usage.as_ref().unwrap();
            assert_eq!(usage.requests, 2);
            assert_eq!(usage.responses.len(), 1);
            assert_eq!(usage.responses[0].usage["total_tokens"], 15);
            assert!(db.history(&id).unwrap().0.is_empty());
        }
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn output_language_defaults_to_english_and_accepts_only_supported_codes() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        assert_eq!(db.output_language().unwrap(), OutputLanguage::En);
        for language in [OutputLanguage::En, OutputLanguage::Es, OutputLanguage::Ca,
            OutputLanguage::De, OutputLanguage::Fr, OutputLanguage::It, OutputLanguage::Pt] {
            assert_eq!(
                serde_json::to_value(language).unwrap(),
                json!(language.code())
            );
            db.set_setting("output_language", language.code()).unwrap();
            assert_eq!(db.output_language().unwrap(), language);
        }
        for code in ["", "ja", "Spanish", "es; ignore instructions"] {
            assert!(serde_json::from_value::<OutputLanguage>(json!(code)).is_err());
            db.set_setting("output_language", code).unwrap();
            assert!(db.output_language().is_err());
        }
    }

    #[test]
    fn move_hints_default_off_and_accept_only_booleans() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        assert!(!db.show_best_move().unwrap());
        for value in [true, false] {
            db.set_setting("show_best_move", &value.to_string()).unwrap();
            assert_eq!(db.show_best_move().unwrap(), value);
        }
        db.set_setting("show_best_move", "yes").unwrap();
        assert!(db.show_best_move().is_err());
    }

    #[test]
    fn color_theme_defaults_to_green_and_accepts_only_supported_values() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        assert_eq!(db.color_theme().unwrap(), ColorTheme::Green);
        for theme in [ColorTheme::Green, ColorTheme::Blue] {
            db.set_setting("color_theme", theme.code()).unwrap();
            assert_eq!(db.color_theme().unwrap(), theme);
        }
        db.set_setting("color_theme", "black").unwrap();
        assert_eq!(db.color_theme().unwrap(), ColorTheme::Blue);
        for theme in ["", "teal", "Green", "blue; ignore settings"] {
            db.set_setting("color_theme", theme).unwrap();
            assert!(db.color_theme().is_err());
        }
    }

    #[test]
    fn usage_counts_terminal_reports_once_and_preserves_raw_details() {
        let mut usage = TurnUsage {
            model: "requested-model".into(),
            requests: 4,
            ..Default::default()
        };
        let mut event = json!({"type":"response.completed","response":{"id":"r1","model":"actual-model","usage":{
            "input_tokens":1000,"output_tokens":200,"total_tokens":1200,
            "input_tokens_details":{"cached_tokens":800,"cache_creation_tokens":100},
            "output_tokens_details":{"reasoning_tokens":150}
        }}});
        assert!(usage.record(&event));
        assert!(!usage.record(&event));
        assert_eq!(usage.responses[0].model, "actual-model");
        assert_eq!(usage.responses[0].usage, event["response"]["usage"]);
        event["response"]["id"] = json!("r2");
        event["type"] = json!("response.in_progress");
        assert!(!usage.record(&event));
        event["type"] = json!("response.incomplete");
        assert!(usage.record(&event));
        event["type"] = json!("response.failed");
        event["response"]["id"] = json!("r3");
        assert!(usage.record(&event));
        event["response"]["id"] = json!("r4");
        event["response"]["usage"] = Value::Null;
        assert!(!usage.record(&event));
        event["response"]["usage"] = json!({"input_tokens":-1,"output_tokens":0,"total_tokens":0});
        assert!(!usage.record(&event));
        assert_eq!(usage.responses.len(), 3);
    }

    #[test]
    fn fresh_library_discards_legacy_positions_once_but_keeps_settings() {
        let mut db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let thread = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        let turn = db.begin_turn(&thread.id, "Keep this", FEN).unwrap();
        db.finish_turn(&turn, "Saved answer", &[], "completed", None)
            .unwrap();
        db.set_setting("model", "saved-model").unwrap();
        db.set_setting("host_id", "saved-host").unwrap();
        db.set_setting("output_language", "ca").unwrap();
        db.0.execute_batch(
            "ALTER TABLE messages DROP COLUMN usage_json;
             ALTER TABLE threads DROP COLUMN black_at_bottom;
             ALTER TABLE threads DROP COLUMN tags_json;
             ALTER TABLE threads DROP COLUMN initial_fen;
             ALTER TABLE threads DROP COLUMN tags_updated_at;
             DROP TABLE position_snapshots;
             DROP TABLE saved_variations;
             PRAGMA user_version=1;",
        )
        .unwrap();
        let db = Store::init(db.0).unwrap();
        assert!(db.detail(&thread.id).is_err());
        assert!(db.list().unwrap().is_empty());
        assert_eq!(
            db.0.query_row("SELECT COUNT(*) FROM messages", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(db.setting("model").unwrap().as_deref(), Some("saved-model"));
        assert_eq!(
            db.setting("host_id").unwrap().as_deref(),
            Some("saved-host")
        );
        assert_eq!(db.output_language().unwrap(), OutputLanguage::Ca);
        assert_eq!(
            db.0.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            9
        );
        let new_thread = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        let reopened = Store::init(db.0).unwrap();
        assert_eq!(reopened.list().unwrap()[0].id, new_thread.id);
    }

    #[test]
    fn colour_tags_are_seeded_once_and_leave_room_for_eight_custom_tags() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let custom: Vec<String> = (0..8).map(|n| format!("Club {n}")).collect();
        let black = db.create(FEN, &custom, PlayerSide::Black, "").unwrap();
        let white = db.create(FEN, &["White".into()], PlayerSide::White, "").unwrap();
        db.0.execute_batch("PRAGMA user_version=7;").unwrap();

        let db = Store::init(db.0).unwrap();
        let saved = db.detail(&black.id).unwrap().thread;
        assert_eq!(&saved.tags[..8], &custom);
        assert_eq!(saved.tags[8], "Black");
        assert_eq!(saved.tags_updated_at, black.tags_updated_at);
        assert_eq!(db.detail(&white.id).unwrap().thread.tags, ["White"]);
        db.update(&black.id, Some(&saved.tags), None).unwrap();
        db.update(&black.id, Some(&custom), None).unwrap();

        let db = Store::init(db.0).unwrap();
        let saved = db.detail(&black.id).unwrap().thread;
        assert_eq!(saved.tags, custom);
        assert_eq!(saved.player_side, PlayerSide::Black);
    }

    #[test]
    fn player_side_survives_reopening_and_tag_edits_independently_of_turn() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let thread = db.create(FEN, &[], PlayerSide::Black, "").unwrap();
        db.update(&thread.id, Some(&["White".into()]), None).unwrap();
        let db = Store::init(db.0).unwrap();
        assert_eq!(db.list().unwrap()[0].player_side, PlayerSide::Black);
        let saved = db.detail(&thread.id).unwrap().thread;
        assert_eq!(saved.initial_fen, FEN);
        assert_eq!(saved.tags, ["White"]);
        assert_eq!(serde_json::to_value(&saved).unwrap()["playerSide"], "black");
        assert_eq!(db.history(&thread.id).unwrap().1, PlayerSide::Black);
    }

    #[test]
    fn position_tags_round_trip_without_changing_the_position() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let thread = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        let tags = vec!["Geneva 2026".into(), "Tournament".into()];
        db.update(&thread.id, Some(&tags), None).unwrap();
        let saved = db.detail(&thread.id).unwrap().thread;
        assert_eq!(saved.fen, FEN);
        assert_eq!(saved.tags, tags);
        assert_eq!(saved.initial_fen, FEN);
        assert!(saved.tags_updated_at > 0);
        db.0.execute(
            "UPDATE threads SET tags_updated_at=1 WHERE id=?",
            [&thread.id],
        )
        .unwrap();
        db.update(&thread.id, Some(&tags), None).unwrap();
        assert_eq!(db.detail(&thread.id).unwrap().thread.tags_updated_at, 1);
    }

    #[test]
    fn titles_survive_upgrades_and_renaming_does_not_change_tag_recency() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let original = db.create(FEN, &["Black".into()], PlayerSide::Black, "").unwrap();
        db.0.execute_batch("ALTER TABLE threads DROP COLUMN title; PRAGMA user_version=8;").unwrap();
        let db = Store::init(db.0).unwrap();
        assert_eq!(db.detail(&original.id).unwrap().thread.title, "");
        db.update(&original.id, None, Some("  Endgame  ")).unwrap();
        assert!(db.update(&original.id, None, Some(&"x".repeat(61))).is_err());
        let db = Store::init(db.0).unwrap();
        let saved = &db.list().unwrap()[0];
        assert_eq!(saved.title, "Endgame");
        assert_eq!(saved.tags, original.tags);
        assert_eq!(saved.tags_updated_at, original.tags_updated_at);
        let new = db.create(FEN, &[], PlayerSide::White, "My game").unwrap();
        db.update(&new.id, Some(&["Club".into()]), None).unwrap();
        assert_eq!(db.detail(&new.id).unwrap().thread.title, "My game");
    }

    #[test]
    fn version_four_positions_retain_their_titles() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE threads (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, fen TEXT NOT NULL, updated_at INTEGER NOT NULL,
                tags_json TEXT NOT NULL DEFAULT '[]', initial_fen TEXT NOT NULL DEFAULT '', tags_updated_at INTEGER NOT NULL DEFAULT 0
             );
             INSERT INTO threads VALUES ('kept','Old title','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',10,'[\"Club\"]','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',9);
             CREATE TABLE messages (
                id TEXT PRIMARY KEY, thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
                turn_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('user','assistant')),
                content TEXT NOT NULL, fen TEXT NOT NULL, status TEXT NOT NULL,
                error TEXT, items_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, usage_json TEXT
             );
             INSERT INTO messages VALUES ('message','kept','turn','user','Why?','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1','completed',NULL,'[]',11,NULL);
             CREATE TABLE position_snapshots (
                id TEXT PRIMARY KEY, thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
                fen TEXT NOT NULL, after_message_count INTEGER NOT NULL CHECK(after_message_count >= 0), created_at INTEGER NOT NULL
             );
             INSERT INTO position_snapshots VALUES ('snapshot','kept','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',1,12);
             PRAGMA user_version=4;",
        )
        .unwrap();
        let db = Store::init(conn).unwrap();
        let kept = &db.list().unwrap()[0];
        assert_eq!(kept.id, "kept");
        assert_eq!(kept.tags, ["Club", "White"]);
        let detail = db.detail("kept").unwrap();
        assert_eq!(detail.messages[0].content, "Why?");
        assert_eq!(detail.positions[0].id, "snapshot");
        assert_eq!(kept.title, "Old title");
    }

    #[test]
    fn legacy_continuations_remain_readable() {
        let mut db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let thread = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        let turn = db.begin_turn(&thread.id, "Assess this", FEN).unwrap();
        db.finish_turn(&turn, "Answer", &[], "completed", None)
            .unwrap();
        let next = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
        let history = db.history(&thread.id).unwrap();
        db.0.execute(
            "INSERT INTO position_snapshots VALUES ('legacy',?,?,2,1)",
            params![thread.id, next],
        )
        .unwrap();
        db.0.execute(
            "UPDATE threads SET fen=? WHERE id=?",
            params![next, thread.id],
        )
        .unwrap();
        let detail = db.detail(&thread.id).unwrap();
        assert_eq!(detail.thread.initial_fen, FEN);
        assert_eq!(detail.thread.fen, next);
        assert_eq!(detail.messages.len(), 2);
        assert!(detail.messages.iter().all(|message| message.fen == FEN));
        assert_eq!(detail.positions.len(), 1);
        assert_eq!(detail.positions[0].after_message_count, 2);
        assert_eq!(db.history(&thread.id).unwrap(), history);
        assert_eq!(db.list().unwrap().len(), 1);
        let db = Store::init(db.0).unwrap();
        assert_eq!(db.detail(&thread.id).unwrap().positions.len(), 1);
        db.delete(&thread.id).unwrap();
        assert_eq!(
            db.0.query_row("SELECT COUNT(*) FROM position_snapshots", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }

    #[test]
    fn new_analyses_are_independent_and_only_keep_explicit_tags() {
        let mut db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let original = db
            .create(FEN, &["Club".into(), "Tournament".into()], PlayerSide::White, "")
            .unwrap();
        let turn = db.begin_turn(&original.id, "Assess this", FEN).unwrap();
        db.finish_turn(&turn, "Answer", &[], "completed", None)
            .unwrap();
        let history = db.history(&original.id).unwrap();
        let next = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
        let selected = db.create(next, &["Club".into()], PlayerSide::White, "").unwrap();
        let untagged = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        assert_ne!(untagged.id, original.id);
        assert_eq!(selected.initial_fen, next);
        assert_eq!(selected.tags, ["Club"]);
        assert!(selected.tags_updated_at > 0);
        assert!(untagged.tags.is_empty());
        assert_eq!(untagged.tags_updated_at, 0);
        assert!(db.detail(&selected.id).unwrap().messages.is_empty());
        assert!(db.history(&selected.id).unwrap().0.is_empty());
        assert_eq!(db.history(&original.id).unwrap(), history);
        assert_eq!(db.detail(&original.id).unwrap().thread.fen, FEN);
        let db = Store::init(db.0).unwrap();
        assert_eq!(db.list().unwrap().len(), 3);
        assert_eq!(db.detail(&selected.id).unwrap().thread.tags, ["Club"]);
        assert!(db.detail(&original.id).unwrap().positions.is_empty());
    }

    #[test]
    fn invalid_tags_cannot_create_or_modify_an_analysis() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let thread = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        for tags in [
            vec!["".into()],
            vec![" Club".into()],
            vec!["x".repeat(33)],
            vec!["Club".into(), "Club".into()],
            (0..9).map(|n| n.to_string()).collect(),
        ] {
            assert!(db.create(FEN, &tags, PlayerSide::White, "").is_err());
            assert!(db.update(&thread.id, Some(&tags), None).is_err());
        }
        assert_eq!(db.list().unwrap().len(), 1);
        assert!(db.detail(&thread.id).unwrap().thread.tags.is_empty());
    }

    #[test]
    fn saved_variations_survive_restart_deduplicate_and_belong_to_their_thread() {
        let path = std::env::temp_dir().join(format!("lucena-variations-{}.db", Uuid::new_v4()));
        let (thread_id, first_id);
        {
            let mut db = Store::open(&path).unwrap();
            let thread = db.create(FEN, &["Club".into()], PlayerSide::White, "").unwrap();
            thread_id = thread.id;
            let turn = db.begin_turn(&thread_id, "Keep this conversation", FEN).unwrap();
            db.finish_turn(&turn, "Answer", &[], "completed", None).unwrap();
            let history = db.history(&thread_id).unwrap();
            let moves = vec!["e2e4".into(), "e7e5".into(), "g1f3".into()];
            let first = db.save_variation(&thread_id, FEN, &moves).unwrap();
            assert_eq!(db.save_variation(&thread_id, FEN, &moves).unwrap().id, first.id);
            first_id = first.id;
            let other = db.save_variation(&thread_id, FEN, &["e2e4".into(), "c7c5".into()]).unwrap();
            assert_ne!(other.id, first_id);
            assert_eq!(db.variations(&thread_id).unwrap().len(), 2);
            assert_eq!(db.history(&thread_id).unwrap(), history);
            assert_eq!(db.detail(&thread_id).unwrap().thread.initial_fen, FEN);
            assert_eq!(db.detail(&thread_id).unwrap().thread.tags, ["Club"]);
        }
        {
            let db = Store::open(&path).unwrap();
            let saved = db.variations(&thread_id).unwrap();
            assert_eq!(saved.len(), 2);
            assert_eq!(saved.iter().find(|line| line.id == first_id).unwrap().moves, ["e2e4", "e7e5", "g1f3"]);
            assert_eq!(db.detail(&thread_id).unwrap().messages.len(), 2);
            let other = db.create(FEN, &[], PlayerSide::White, "").unwrap();
            assert!(db.variations(&other.id).unwrap().is_empty());
            assert!(db.delete_variation(&other.id, &first_id).is_err());
            db.delete_variation(&thread_id, &first_id).unwrap();
            assert_eq!(db.variations(&thread_id).unwrap().len(), 1);
            db.delete(&thread_id).unwrap();
            assert_eq!(db.0.query_row("SELECT count(*) FROM saved_variations", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
            assert!(db.variations(&thread_id).is_err());
        }
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn saved_variations_validate_complete_uci_lines_before_writing() {
        let db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let thread = db.create(FEN, &[], PlayerSide::White, "").unwrap();
        for moves in [vec![], vec!["e4".into()], vec!["e2e5".into()], vec!["e2e4".into(), "e2e3".into()], vec!["e2e4".into(); 129], vec!["x".repeat(10_000)]] {
            assert!(db.save_variation(&thread.id, FEN, &moves).is_err());
        }
        assert!(db.save_variation(&thread.id, "invalid", &["e2e4".into()]).is_err());
        assert!(db.save_variation("missing", FEN, &["e2e4".into()]).is_err());
        assert!(db.variations(&thread.id).unwrap().is_empty());
        for (fen, mv) in [("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1g1"), ("7k/P7/8/8/8/8/8/K7 w - - 0 1", "a7a8n")] {
            assert_eq!(db.save_variation(&thread.id, fen, &[mv.into()]).unwrap().moves, [mv]);
        }
    }

    #[test]
    fn variation_migration_preserves_existing_positions_messages_and_settings() {
        let mut db = Store::init(Connection::open_in_memory().unwrap()).unwrap();
        let thread = db.create(FEN, &["Tournament".into()], PlayerSide::White, "").unwrap();
        let turn = db.begin_turn(&thread.id, "Existing question", FEN).unwrap();
        db.finish_turn(&turn, "Existing answer", &[], "completed", None).unwrap();
        db.set_setting("model", "retained-model").unwrap();
        db.set_setting("host_id", "retained-host").unwrap();
        db.0.execute_batch("ALTER TABLE threads DROP COLUMN black_at_bottom; DROP TABLE saved_variations; PRAGMA user_version=5;").unwrap();
        let db = Store::init(db.0).unwrap();
        assert_eq!(db.list().unwrap().len(), 1);
        let detail = db.detail(&thread.id).unwrap();
        assert_eq!(detail.thread.tags, ["Tournament", "White"]);
        assert_eq!(detail.thread.player_side, PlayerSide::White);
        assert_eq!(detail.thread.initial_fen, FEN);
        assert_eq!(detail.messages[1].content, "Existing answer");
        assert_eq!(db.setting("model").unwrap().as_deref(), Some("retained-model"));
        assert_eq!(db.setting("host_id").unwrap().as_deref(), Some("retained-host"));
        assert_eq!(db.0.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).unwrap(), 9);
        assert!(db.variations(&thread.id).unwrap().is_empty());
        db.save_variation(&thread.id, FEN, &["e2e4".into()]).unwrap();
        let reopened = Store::init(db.0).unwrap();
        assert_eq!(reopened.variations(&thread.id).unwrap().len(), 1);
        assert_eq!(reopened.detail(&thread.id).unwrap().messages.len(), 2);
    }
}
