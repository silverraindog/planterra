use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize)]
pub struct ProjectRecord {
    pub id: String,
    pub name: String,
    pub category: String,
    pub description: String,
    pub location: Option<String>,
    pub timezone: Option<String>,
    pub hemisphere: Option<String>,
    pub hardiness_zone: Option<String>,
    pub dimensions: Option<String>,
    pub summary: Option<String>,
    pub created_at: String,
}

pub struct Database {
    db_path: PathBuf,
}

impl Database {
    pub fn new(path: PathBuf) -> Result<Self> {
        let conn = Connection::open(&path)?;
        
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                location TEXT,
                timezone TEXT,
                hemisphere TEXT,
                hardiness_zone TEXT,
                dimensions TEXT,
                summary TEXT,
                layout_json TEXT,
                timeline_json TEXT,
                budget_config_json TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS plants (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                name TEXT NOT NULL,
                plant_type TEXT,
                indoor_sow TEXT,
                direct_sow TEXT,
                transplant TEXT,
                harvest_bloom TEXT,
                sunlight TEXT,
                water_needs TEXT,
                spacing TEXT,
                notes TEXT,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS materials (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                item TEXT NOT NULL,
                category TEXT,
                quantity TEXT,
                estimated_cost REAL,
                purchased INTEGER DEFAULT 0,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS maintenance_tasks (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                title TEXT NOT NULL,
                season TEXT NOT NULL,
                frequency TEXT,
                instructions TEXT,
                completed INTEGER DEFAULT 0,
                status TEXT DEFAULT 'todo',
                priority TEXT,
                target_month TEXT,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS citations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id TEXT NOT NULL,
                title TEXT NOT NULL,
                url TEXT NOT NULL,
                snippet TEXT,
                source_engine TEXT,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS expenses (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                material_id TEXT,
                title TEXT NOT NULL,
                category TEXT,
                amount REAL NOT NULL,
                currency TEXT DEFAULT 'USD',
                exchange_rate_to_base REAL DEFAULT 1,
                date TEXT,
                vendor TEXT,
                receipt_ref TEXT,
                payment_method TEXT,
                notes TEXT,
                receipt_image TEXT,
                work_photo TEXT,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );
            "#,
        )?;

        // Backfill status column if opening an older database file
        if conn
            .execute(
                "ALTER TABLE maintenance_tasks ADD COLUMN status TEXT DEFAULT 'todo'",
                [],
            )
            .is_ok()
        {
            let _ = conn.execute(
                "UPDATE maintenance_tasks SET status = CASE WHEN completed = 1 THEN 'completed' ELSE 'todo' END",
                [],
            );
        }

        // Backfill layout_json, timeline_json, budget_config_json, work_photos_json columns if opening an older database file
        let _ = conn.execute("ALTER TABLE projects ADD COLUMN layout_json TEXT", []);
        let _ = conn.execute("ALTER TABLE projects ADD COLUMN timeline_json TEXT", []);
        let _ = conn.execute("ALTER TABLE projects ADD COLUMN budget_config_json TEXT", []);
        let _ = conn.execute("ALTER TABLE projects ADD COLUMN work_photos_json TEXT", []);
        let _ = conn.execute("ALTER TABLE expenses ADD COLUMN receipt_image TEXT", []);
        let _ = conn.execute("ALTER TABLE expenses ADD COLUMN work_photo TEXT", []);

        Ok(Database { db_path: path })
    }

    pub fn get_connection(&self) -> Result<Connection> {
        Connection::open(&self.db_path)
    }

    pub fn save_project(&self, p: &ProjectRecord) -> Result<()> {
        let conn = self.get_connection()?;
        conn.execute(
            r#"
            INSERT OR REPLACE INTO projects (
                id, name, category, description, location, timezone,
                hemisphere, hardiness_zone, dimensions, summary, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
            "#,
            params![
                p.id,
                p.name,
                p.category,
                p.description,
                p.location,
                p.timezone,
                p.hemisphere,
                p.hardiness_zone,
                p.dimensions,
                p.summary,
                p.created_at
            ],
        )?;
        Ok(())
    }

    pub fn load_projects(&self) -> Result<Vec<ProjectRecord>> {
        let conn = self.get_connection()?;
        let mut stmt = conn.prepare("SELECT id, name, category, description, location, timezone, hemisphere, hardiness_zone, dimensions, summary, created_at FROM projects ORDER BY created_at DESC")?;
        
        let rows = stmt.query_map([], |row| {
            Ok(ProjectRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                category: row.get(2)?,
                description: row.get(3)?,
                location: row.get(4)?,
                timezone: row.get(5)?,
                hemisphere: row.get(6)?,
                hardiness_zone: row.get(7)?,
                dimensions: row.get(8)?,
                summary: row.get(9)?,
                created_at: row.get(10)?,
            })
        })?;

        let mut list = Vec::new();
        for r in rows {
            list.push(r?);
        }
        Ok(list)
    }

    pub fn delete_project(&self, id: &str) -> Result<()> {
        let conn = self.get_connection()?;
        conn.execute("DELETE FROM projects WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn table_counts(&self) -> Result<DatabaseStats> {
        let conn = self.get_connection()?;
        let count = |table: &str| -> i64 {
            let sql = match table {
                "projects" => "SELECT COUNT(*) FROM projects",
                "plants" => "SELECT COUNT(*) FROM plants",
                "materials" => "SELECT COUNT(*) FROM materials",
                "maintenance_tasks" => "SELECT COUNT(*) FROM maintenance_tasks",
                "citations" => "SELECT COUNT(*) FROM citations",
                "expenses" => "SELECT COUNT(*) FROM expenses",
                _ => return 0,
            };
            conn.query_row(sql, [], |row| row.get(0)).unwrap_or(0)
        };
        let file_bytes = std::fs::metadata(&self.db_path).map(|m| m.len()).unwrap_or(0);
        Ok(DatabaseStats {
            db_path: self.db_path.display().to_string(),
            file_bytes,
            projects: count("projects"),
            components: count("plants"),
            materials: count("materials"),
            maintenance_tasks: count("maintenance_tasks"),
            citations: count("citations"),
            expenses: count("expenses"),
        })
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DatabaseStats {
    pub db_path: String,
    pub file_bytes: u64,
    pub projects: i64,
    pub components: i64,
    pub materials: i64,
    pub maintenance_tasks: i64,
    pub citations: i64,
    pub expenses: i64,
}

