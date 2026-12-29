import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { getTauriInvoke } from './ollamaService';
import {
  Project,
  ProjectComponent,
  MaterialItem,
  MaintenanceTask,
  Citation,
  ProjectLayout,
  ProjectTimeline,
  ProjectWorkPhoto,
  ProjectIdea,
  ProjectRisk,
  ResearchGuide,
  LocalInstructionProfile,
  ExpenseEntry,
  ProjectBudgetConfig,
  getTaskStatus,
  isSupportedCurrency,
  isValidIsoDate,
  normalizeBudgetConfig,
  toLocalIsoDate,
} from '../types/project';

let dbInstance: Database | null = null;
let isInitialized = false;
let sqlJsPromise: Promise<SqlJsStatic> | null = null;
let initPromise: Promise<Database> | null = null;

const DB_STORAGE_KEY = 'planterra_sqlite_binary';
const IDB_NAME = 'planterra_db';
const IDB_VERSION = 1;
const IDB_STORE_NAME = 'sqlite_store';

type StorageBackend = 'tauri-disk' | 'indexeddb' | 'localstorage';
let activeBackend: StorageBackend = 'indexeddb';
let nativeDiskFilePath: string | null = null;

// Serialized persistence queue so concurrent saves never overwrite newer bytes with older ones
let persistChain: Promise<void> = Promise.resolve();
let pendingBinarySnapshot: Uint8Array | null = null;
let isFlushScheduled = false;

export interface SQLiteStorageInfo {
  backend: StorageBackend;
  diskPath?: string;
  dbBytes: number;
  usageBytes?: number;
  quotaBytes?: number;
  tableCounts: {
    projects: number;
    components: number;
    materials: number;
    maintenance_tasks: number;
    expenses: number;
    citations: number;
    global_skills: number;
    instruction_profiles: number;
  };
}

function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openPlanTerraIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDBAvailable()) {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

async function readBinaryFromIDB(): Promise<Uint8Array | null> {
  const idb = await openPlanTerraIDB();
  try {
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(DB_STORAGE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) {
          resolve(val);
        } else if (val instanceof ArrayBuffer) {
          resolve(new Uint8Array(val));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error || new Error('Failed to read SQLite binary from IndexedDB.'));
    });
  } finally {
    idb.close();
  }
}

async function writeBinaryToIDB(bytes: Uint8Array): Promise<void> {
  const idb = await openPlanTerraIDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      // Clone to detach from WASM memory buffer if needed
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const req = store.put(copy, DB_STORAGE_KEY);
      req.onerror = () => reject(req.error || new Error('Failed to write SQLite binary to IndexedDB.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
    });
  } finally {
    idb.close();
  }
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  let binaryString = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binaryString += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binaryString);
}

function loadLocalStorageLegacyBytes(): Uint8Array | null {
  try {
    const savedDbBase64 = localStorage.getItem(DB_STORAGE_KEY);
    if (!savedDbBase64) return null;
    return decodeBase64ToBytes(savedDbBase64);
  } catch (err) {
    console.warn('Could not read legacy SQLite backup from localStorage:', err);
    return null;
  }
}

function writeBinaryToLocalStorage(bytes: Uint8Array): void {
  const base64 = encodeBytesToBase64(bytes);
  localStorage.setItem(DB_STORAGE_KEY, base64);
}

function loadSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs({
      locateFile: () => sqlWasmUrl,
    }).catch((err) => {
      sqlJsPromise = null;
      throw err;
    });
  }
  return sqlJsPromise;
}

export async function initSQLite(): Promise<Database> {
  if (dbInstance && isInitialized) {
    return dbInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      const SQL = await loadSqlJs();
      let savedBytes: Uint8Array | null = null;
      let migratedFromLocalStorage = false;
      if (!savedBytes) {
        const tauriInvoke = getTauriInvoke();
        if (tauriInvoke) {
          try {
            const diskB64 = (await tauriInvoke('load_sqlite_blob_native')) as string | null;
            if (typeof diskB64 === 'string' && diskB64.length > 0) {
              savedBytes = decodeBase64ToBytes(diskB64);
            }
            activeBackend = 'tauri-disk';
          } catch (err) {
            console.warn('Tauri native disk load unavailable, falling back to browser storage:', err);
          }
        }
      }

      if (!savedBytes && activeBackend !== 'tauri-disk') {
        if (isIndexedDBAvailable()) {
          try {
            savedBytes = await readBinaryFromIDB();
            activeBackend = 'indexeddb';
          } catch (err) {
            console.warn('IndexedDB unavailable, falling back to localStorage:', err);
            activeBackend = 'localstorage';
          }
        } else {
          activeBackend = 'localstorage';
        }
      }

      if (!savedBytes && activeBackend === 'tauri-disk' && isIndexedDBAvailable()) {
        // One-time import from WebView IndexedDB onto native OS disk file if upgrading
        try {
          const idbBytes = await readBinaryFromIDB();
          if (idbBytes) {
            savedBytes = idbBytes;
          }
        } catch {
          // ignore
        }
      }

      if (!savedBytes) {
        const legacyBytes = loadLocalStorageLegacyBytes();
        if (legacyBytes) {
          savedBytes = legacyBytes;
          if (activeBackend === 'indexeddb') {
            migratedFromLocalStorage = true;
          }
        }
      }

      if (savedBytes) {
        try {
          dbInstance = new SQL.Database(savedBytes);
        } catch (err) {
          console.warn('Could not restore saved SQLite db, creating fresh instance:', err);
          dbInstance = new SQL.Database();
          migratedFromLocalStorage = false;
        }
      } else {
        dbInstance = new SQL.Database();
      }

      createTables(dbInstance);
      isInitialized = true;

      if (migratedFromLocalStorage) {
        await persistDatabase();
        if (activeBackend === 'indexeddb') {
          try {
            localStorage.removeItem(DB_STORAGE_KEY);
          } catch {
            // Non-fatal if storage cleanup fails
          }
        }
      } else {
        await persistDatabase();
      }

      return dbInstance;
    } catch (err) {
      console.error('Failed to init SQLite with WASM:', err);
      throw err;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

function createTables(db: Database) {
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT,
      timezone TEXT,
      hemisphere TEXT,
      climate_zone TEXT,
      dimensions TEXT,
      environment_conditions TEXT,
      primary_medium TEXT,
      is_seasonal INTEGER DEFAULT 1,
      created_at TEXT,
      updated_at TEXT,
      summary TEXT,
      construction_guide TEXT,
      completed_guide_steps TEXT,
      tips_pitfalls TEXT,
      layout_json TEXT,
      timeline_json TEXT,
      budget_config_json TEXT,
      work_photos_json TEXT,
      risks_json TEXT,
      ideas_json TEXT,
      research_json TEXT
    );

    CREATE TABLE IF NOT EXISTS components (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      name TEXT,
      type TEXT,
      primary_window TEXT,
      secondary_window TEXT,
      maintenance_window TEXT,
      specifications TEXT,
      spacing_quantity TEXT,
      notes TEXT,
      is_ready INTEGER DEFAULT 0,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS materials (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      item TEXT,
      category TEXT,
      quantity TEXT,
      estimated_cost REAL,
      purchased INTEGER DEFAULT 0,
      supplier_source TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS maintenance_tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      title TEXT,
      season TEXT,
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
      project_id TEXT,
      title TEXT,
      url TEXT,
      snippet TEXT,
      source_engine TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      project_id TEXT,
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

    CREATE TABLE IF NOT EXISTS global_skills (
      id TEXT PRIMARY KEY,
      doc_json TEXT NOT NULL,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS instruction_profiles (
      id TEXT PRIMARY KEY,
      profile_json TEXT NOT NULL,
      is_active INTEGER DEFAULT 0,
      updated_at TEXT
    );
  `);

  // Migrate existing SQLite databases that predate the maintenance_tasks.status column
  const taskColsRes = db.exec(`PRAGMA table_info(maintenance_tasks);`);
  const existingTaskCols = taskColsRes.length
    ? taskColsRes[0].values.map((colRow) => String(colRow[1]))
    : [];
  if (!existingTaskCols.includes('status')) {
    db.run(`ALTER TABLE maintenance_tasks ADD COLUMN status TEXT DEFAULT 'todo';`);
    db.run(`UPDATE maintenance_tasks SET status = CASE WHEN completed = 1 THEN 'completed' ELSE 'todo' END;`);
  }

  // Migrate existing SQLite databases for newer projects JSON columns
  const projectColsRes = db.exec(`PRAGMA table_info(projects);`);
  const existingProjectCols = projectColsRes.length
    ? projectColsRes[0].values.map((colRow) => String(colRow[1]))
    : [];
  if (!existingProjectCols.includes('layout_json')) {
    db.run(`ALTER TABLE projects ADD COLUMN layout_json TEXT;`);
  }
  if (!existingProjectCols.includes('timeline_json')) {
    db.run(`ALTER TABLE projects ADD COLUMN timeline_json TEXT;`);
  }
  if (!existingProjectCols.includes('budget_config_json')) {
    db.run(`ALTER TABLE projects ADD COLUMN budget_config_json TEXT;`);
  }
  if (!existingProjectCols.includes('work_photos_json')) {
    db.run(`ALTER TABLE projects ADD COLUMN work_photos_json TEXT;`);
  }
  if (!existingProjectCols.includes('risks_json')) {
    db.run(`ALTER TABLE projects ADD COLUMN risks_json TEXT;`);
  }
  if (!existingProjectCols.includes('ideas_json')) {
    db.run(`ALTER TABLE projects ADD COLUMN ideas_json TEXT;`);
  }
  if (!existingProjectCols.includes('research_json')) {
    db.run(`ALTER TABLE projects ADD COLUMN research_json TEXT;`);
  }
  if (!existingProjectCols.includes('completed_guide_steps')) {
    db.run(`ALTER TABLE projects ADD COLUMN completed_guide_steps TEXT;`);
  }

  // Migrate existing SQLite databases that predate the expenses image columns
  const expenseColsRes = db.exec(`PRAGMA table_info(expenses);`);
  const existingExpenseCols = expenseColsRes.length
    ? expenseColsRes[0].values.map((colRow) => String(colRow[1]))
    : [];
  if (!existingExpenseCols.includes('receipt_image')) {
    db.run(`ALTER TABLE expenses ADD COLUMN receipt_image TEXT;`);
  }
  if (!existingExpenseCols.includes('work_photo')) {
    db.run(`ALTER TABLE expenses ADD COLUMN work_photo TEXT;`);
  }
}

export async function persistDatabase(): Promise<void> {
  if (!dbInstance) return;

  // Capture latest binary immediately on the calling tick
  try {
    pendingBinarySnapshot = dbInstance.export();
  } catch (err) {
    console.warn('Could not export SQLite binary:', err);
    return;
  }

  if (isFlushScheduled) {
    return persistChain;
  }

  isFlushScheduled = true;
  persistChain = persistChain.then(async () => {
    try {
      while (pendingBinarySnapshot) {
        const snapshot = pendingBinarySnapshot;
        pendingBinarySnapshot = null;

        if (activeBackend === 'tauri-disk') {
          const tauriInvoke = getTauriInvoke();
          if (tauriInvoke) {
            try {
              const savedPath = (await tauriInvoke('save_sqlite_blob_native', {
                base64Data: encodeBytesToBase64(snapshot),
              })) as string;
              if (typeof savedPath === 'string' && savedPath) {
                nativeDiskFilePath = savedPath;
              }
              continue;
            } catch (err) {
              console.warn('Tauri disk write failed, falling back to IndexedDB:', err);
              activeBackend = isIndexedDBAvailable() ? 'indexeddb' : 'localstorage';
            }
          }
        }

        if (activeBackend === 'indexeddb' && isIndexedDBAvailable()) {
          try {
            await writeBinaryToIDB(snapshot);
            continue;
          } catch (err) {
            console.warn('IndexedDB write failed, falling back to localStorage:', err);
            activeBackend = 'localstorage';
          }
        }

        try {
          writeBinaryToLocalStorage(snapshot);
        } catch (err) {
          console.warn('Could not persist SQLite to localStorage:', err);
        }
      }
    } finally {
      isFlushScheduled = false;
    }
  });

  return persistChain;
}

function querySingleCount(db: Database, table: string): number {
  try {
    const res = db.exec(`SELECT COUNT(*) FROM ${table};`);
    if (res.length && res[0].values.length) {
      return Number(res[0].values[0][0]) || 0;
    }
  } catch {
    // ignore missing table errors
  }
  return 0;
}

export async function getStorageInfo(): Promise<SQLiteStorageInfo> {
  const db = await initSQLite();
  const dbBytes = db.export().byteLength;

  let usageBytes: number | undefined;
  let quotaBytes: number | undefined;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usageBytes = est.usage;
      if (typeof est.quota === 'number') quotaBytes = est.quota;
    } catch {
      // Storage estimate unavailable
    }
  }

  return {
    backend: activeBackend,
    ...(nativeDiskFilePath ? { diskPath: nativeDiskFilePath } : {}),
    dbBytes,
    usageBytes,
    quotaBytes,
    tableCounts: {
      projects: querySingleCount(db, 'projects'),
      components: querySingleCount(db, 'components'),
      materials: querySingleCount(db, 'materials'),
      maintenance_tasks: querySingleCount(db, 'maintenance_tasks'),
      expenses: querySingleCount(db, 'expenses'),
      citations: querySingleCount(db, 'citations'),
      global_skills: querySingleCount(db, 'global_skills'),
      instruction_profiles: querySingleCount(db, 'instruction_profiles'),
    },
  };
}

export function exportDatabaseBinary(): Uint8Array {
  if (!dbInstance) throw new Error('Database not initialized');
  return dbInstance.export();
}

export async function importDatabaseBinary(data: Uint8Array): Promise<void> {
  const SQL = await loadSqlJs();
  dbInstance = new SQL.Database(data);
  createTables(dbInstance);
  isInitialized = true;
  await persistDatabase();
}

export async function saveProjectToSQLite(project: Project): Promise<void> {
  const db = await initSQLite();

  db.run(
    `INSERT OR REPLACE INTO projects (
      id, name, category, description, location, timezone, hemisphere,
      climate_zone, dimensions, environment_conditions, primary_medium, is_seasonal,
      created_at, updated_at, summary, construction_guide, completed_guide_steps, tips_pitfalls,
      layout_json, timeline_json, budget_config_json, work_photos_json, risks_json, ideas_json, research_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      project.id,
      project.name,
      project.category,
      project.description,
      project.location,
      project.timezone,
      project.hemisphere,
      project.hardinessZoneOrClimate || '',
      project.dimensions,
      project.environmentConditions || '',
      project.primaryMedium || '',
      project.isSeasonal ? 1 : 0,
      project.createdAt,
      new Date().toISOString(),
      project.summary,
      JSON.stringify(project.constructionGuide || []),
      project.completedGuideSteps && project.completedGuideSteps.length > 0
        ? JSON.stringify(project.completedGuideSteps)
        : null,
      JSON.stringify(project.tipsAndPitfalls || []),
      project.layout ? JSON.stringify(project.layout) : null,
      project.timeline ? JSON.stringify(project.timeline) : null,
      project.budgetConfig ? JSON.stringify(normalizeBudgetConfig(project.budgetConfig)) : null,
      project.workPhotos && project.workPhotos.length > 0 ? JSON.stringify(project.workPhotos) : null,
      project.risks && project.risks.length > 0 ? JSON.stringify(project.risks) : null,
      project.ideas && project.ideas.length > 0 ? JSON.stringify(project.ideas) : null,
      project.researchDocs && project.researchDocs.length > 0 ? JSON.stringify(project.researchDocs) : null,
    ]
  );

  // Clear existing child records for this project
  db.run(`DELETE FROM components WHERE project_id = ?;`, [project.id]);
  db.run(`DELETE FROM materials WHERE project_id = ?;`, [project.id]);
  db.run(`DELETE FROM maintenance_tasks WHERE project_id = ?;`, [project.id]);
  db.run(`DELETE FROM citations WHERE project_id = ?;`, [project.id]);
  db.run(`DELETE FROM expenses WHERE project_id = ?;`, [project.id]);

  const componentsToSave = project.components || project.plants || [];

  for (const comp of componentsToSave) {
    db.run(
      `INSERT INTO components (id, project_id, name, type, primary_window, secondary_window, maintenance_window, specifications, spacing_quantity, notes, is_ready)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        comp.id,
        project.id,
        comp.name,
        comp.type,
        comp.primaryWindowOrPhase || (comp as any).indoorSowWindow || '',
        comp.secondaryWindowOrPhase || (comp as any).directSowWindow || '',
        comp.maintenanceWindow || (comp as any).harvestOrBloomWindow || '',
        comp.specifications || (comp as any).sunlight || '',
        comp.spacingOrQuantity || (comp as any).spacing || '',
        comp.notes || '',
        comp.isReadyOrInstalled || (comp as any).isPlanted ? 1 : 0,
      ]
    );
  }

  for (const mat of project.materials || []) {
    db.run(
      `INSERT INTO materials (id, project_id, item, category, quantity, estimated_cost, purchased, supplier_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        mat.id,
        project.id,
        mat.item,
        mat.category,
        mat.quantity,
        mat.estimatedCost,
        mat.purchased ? 1 : 0,
        mat.supplierOrSource || '',
      ]
    );
  }

  for (const task of project.maintenanceTasks || []) {
    const resolvedStatus = getTaskStatus(task);
    db.run(
      `INSERT INTO maintenance_tasks (id, project_id, title, season, frequency, instructions, completed, status, priority, target_month)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        task.id,
        project.id,
        task.title,
        task.season,
        task.frequency,
        task.instructions,
        resolvedStatus === 'completed' ? 1 : 0,
        resolvedStatus,
        task.priority,
        task.targetMonth || '',
      ]
    );
  }

  for (const cit of project.citations || []) {
    db.run(
      `INSERT INTO citations (project_id, title, url, snippet, source_engine)
       VALUES (?, ?, ?, ?, ?);`,
      [
        project.id,
        cit.title,
        cit.url,
        cit.snippet || '',
        cit.sourceEngine || 'Web Search',
      ]
    );
  }

  for (const exp of project.expenses || []) {
    db.run(
      `INSERT INTO expenses (
        id, project_id, material_id, title, category, amount, currency,
        exchange_rate_to_base, date, vendor, receipt_ref, payment_method, notes, receipt_image, work_photo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        exp.id,
        project.id,
        exp.materialId || null,
        String(exp.title || '').slice(0, 200),
        String(exp.category || 'Other').slice(0, 100),
        Number.isFinite(Number(exp.amount)) ? Math.max(0, Number(exp.amount)) : 0,
        isSupportedCurrency(exp.currency) ? exp.currency : 'USD',
        Number.isFinite(Number(exp.exchangeRateToBase)) && Number(exp.exchangeRateToBase) > 0
          ? Number(exp.exchangeRateToBase)
          : 1,
        isValidIsoDate(exp.date) ? exp.date : toLocalIsoDate(),
        exp.vendor ? String(exp.vendor).slice(0, 140) : '',
        exp.receiptRef ? String(exp.receiptRef).slice(0, 80) : '',
        exp.paymentMethod ? String(exp.paymentMethod).slice(0, 60) : '',
        exp.notes ? String(exp.notes).slice(0, 500) : '',
        exp.receiptImageUrl ? String(exp.receiptImageUrl) : null,
        exp.workPhotoUrl ? String(exp.workPhotoUrl) : null,
      ]
    );
  }

  await persistDatabase();
}

export async function getAllProjectsFromSQLite(): Promise<Project[]> {
  const db = await initSQLite();
  return readProjectsFromDbInstance(db);
}

export async function inspectProjectsFromBinary(bytes: Uint8Array): Promise<Project[]> {
  const SQL = await loadSqlJs();
  const tempDb = new SQL.Database(bytes);
  try {
    return readProjectsFromDbInstance(tempDb);
  } finally {
    tempDb.close();
  }
}

function readGlobalDataFromDbInstance(db: Database): {
  globalSkills: ResearchGuide[];
  profiles: LocalInstructionProfile[];
  activeProfileId: string | null;
} {
  const globalSkills: ResearchGuide[] = [];
  const profiles: LocalInstructionProfile[] = [];
  let activeProfileId: string | null = null;

  try {
    const skillRes = db.exec(`SELECT doc_json FROM global_skills ORDER BY updated_at DESC;`);
    if (skillRes.length && skillRes[0].values) {
      for (const row of skillRes[0].values) {
        try {
          const parsed = JSON.parse(String(row[0] || ''));
          if (parsed && typeof parsed.id === 'string' && typeof parsed.title === 'string') {
            globalSkills.push(parsed as ResearchGuide);
          }
        } catch {
          // ignore malformed row
        }
      }
    }
  } catch {
    // Older backup without global_skills table
  }

  try {
    const profRes = db.exec(`SELECT profile_json, is_active FROM instruction_profiles ORDER BY id ASC;`);
    if (profRes.length && profRes[0].values) {
      for (const row of profRes[0].values) {
        try {
          const parsed = JSON.parse(String(row[0] || ''));
          if (parsed && typeof parsed.id === 'string' && typeof parsed.name === 'string') {
            profiles.push(parsed as LocalInstructionProfile);
            if (Number(row[1]) === 1) {
              activeProfileId = parsed.id;
            }
          }
        } catch {
          // ignore malformed row
        }
      }
    }
  } catch {
    // Older backup without instruction_profiles table
  }

  return { globalSkills, profiles, activeProfileId };
}

export async function inspectGlobalDataFromBinary(bytes: Uint8Array): Promise<{
  globalSkills: ResearchGuide[];
  profiles: LocalInstructionProfile[];
  activeProfileId: string | null;
}> {
  const SQL = await loadSqlJs();
  const tempDb = new SQL.Database(bytes);
  try {
    return readGlobalDataFromDbInstance(tempDb);
  } finally {
    tempDb.close();
  }
}

export async function getGlobalSkillsFromSQLite(): Promise<ResearchGuide[]> {
  const db = await initSQLite();
  return readGlobalDataFromDbInstance(db).globalSkills;
}

export async function saveGlobalSkillToSQLite(doc: ResearchGuide): Promise<void> {
  const db = await initSQLite();
  db.run(
    `INSERT OR REPLACE INTO global_skills (id, doc_json, updated_at) VALUES (?, ?, ?);`,
    [doc.id, JSON.stringify(doc), doc.updatedAt || new Date().toISOString()],
  );
  await persistDatabase();
}

export async function deleteGlobalSkillFromSQLite(docId: string): Promise<void> {
  const db = await initSQLite();
  db.run(`DELETE FROM global_skills WHERE id = ?;`, [docId]);
  await persistDatabase();
}

export async function getInstructionProfilesFromSQLite(): Promise<{
  profiles: LocalInstructionProfile[];
  activeProfileId: string | null;
}> {
  const db = await initSQLite();
  const { profiles, activeProfileId } = readGlobalDataFromDbInstance(db);
  return { profiles, activeProfileId };
}

export async function saveInstructionProfilesToSQLite(
  profiles: LocalInstructionProfile[],
  activeProfileId: string,
): Promise<void> {
  const db = await initSQLite();
  db.run(`DELETE FROM instruction_profiles;`);
  for (const prof of profiles) {
    db.run(
      `INSERT OR REPLACE INTO instruction_profiles (id, profile_json, is_active, updated_at) VALUES (?, ?, ?, ?);`,
      [prof.id, JSON.stringify(prof), prof.id === activeProfileId ? 1 : 0, prof.updatedAt || new Date().toISOString()],
    );
  }
  await persistDatabase();
}

function readProjectsFromDbInstance(db: Database): Project[] {
  const res = db.exec(`SELECT * FROM projects ORDER BY created_at DESC;`);
  if (!res.length || !res[0].values.length) {
    return [];
  }

  const columns = res[0].columns;
  const rows = res[0].values;
  const projects: Project[] = [];

  for (const row of rows) {
    const projectObj: any = {};
    columns.forEach((col, idx) => {
      projectObj[col] = row[idx];
    });

    const projectId = projectObj.id;

    const compRes = db.exec(`SELECT * FROM components WHERE project_id = ?;`, [projectId]);
    const materialsRes = db.exec(`SELECT * FROM materials WHERE project_id = ?;`, [projectId]);
    const tasksRes = db.exec(`SELECT * FROM maintenance_tasks WHERE project_id = ?;`, [projectId]);
    const citationsRes = db.exec(`SELECT * FROM citations WHERE project_id = ?;`, [projectId]);
    const expensesRes = db.exec(`SELECT * FROM expenses WHERE project_id = ? ORDER BY date DESC, id DESC;`, [projectId]);

    const components: ProjectComponent[] = (compRes.length && compRes[0].values ? compRes[0].values : []).map((cRow) => {
      const cCols = compRes[0].columns;
      const cObj: any = {};
      cCols.forEach((c, idx) => (cObj[c] = cRow[idx]));
      return {
        id: cObj.id,
        name: cObj.name,
        type: cObj.type,
        primaryWindowOrPhase: cObj.primary_window,
        secondaryWindowOrPhase: cObj.secondary_window,
        maintenanceWindow: cObj.maintenance_window,
        specifications: cObj.specifications,
        spacingOrQuantity: cObj.spacing_quantity,
        notes: cObj.notes,
        isReadyOrInstalled: Boolean(cObj.is_ready),
      };
    });

    const materials: MaterialItem[] = (materialsRes.length && materialsRes[0].values ? materialsRes[0].values : []).map((mRow) => {
      const mCols = materialsRes[0].columns;
      const mObj: any = {};
      mCols.forEach((c, idx) => (mObj[c] = mRow[idx]));
      return {
        id: mObj.id,
        item: mObj.item,
        category: mObj.category,
        quantity: mObj.quantity,
        estimatedCost: Number(mObj.estimated_cost),
        purchased: Boolean(mObj.purchased),
        supplierOrSource: mObj.supplier_source,
      };
    });

    const tasks: MaintenanceTask[] = (tasksRes.length && tasksRes[0].values ? tasksRes[0].values : []).map((tRow) => {
      const tCols = tasksRes[0].columns;
      const tObj: any = {};
      tCols.forEach((c, idx) => (tObj[c] = tRow[idx]));
      const resolvedStatus = getTaskStatus({
        status: tObj.status,
        completed: Boolean(tObj.completed),
      });
      return {
        id: tObj.id,
        title: tObj.title,
        season: tObj.season,
        frequency: tObj.frequency,
        instructions: tObj.instructions,
        completed: resolvedStatus === 'completed',
        status: resolvedStatus,
        priority: tObj.priority,
        targetMonth: tObj.target_month,
      };
    });

    const citations: Citation[] = (citationsRes.length && citationsRes[0].values ? citationsRes[0].values : []).map((cRow) => {
      const cCols = citationsRes[0].columns;
      const cObj: any = {};
      cCols.forEach((c, idx) => (cObj[c] = cRow[idx]));
      return {
        title: cObj.title,
        url: cObj.url,
        snippet: cObj.snippet,
        sourceEngine: cObj.source_engine,
      };
    });

    const expenses: ExpenseEntry[] = (expensesRes.length && expensesRes[0].values ? expensesRes[0].values : []).map((eRow) => {
      const eCols = expensesRes[0].columns;
      const eObj: any = {};
      eCols.forEach((c, idx) => (eObj[c] = eRow[idx]));
      const rawAmt = Number(eObj.amount);
      const rawRate = Number(eObj.exchange_rate_to_base);
      return {
        id: String(eObj.id),
        ...(eObj.material_id ? { materialId: String(eObj.material_id) } : {}),
        title: String(eObj.title || 'Expense'),
        category: String(eObj.category || 'Other'),
        amount: Number.isFinite(rawAmt) ? Math.max(0, rawAmt) : 0,
        currency: isSupportedCurrency(eObj.currency) ? eObj.currency : 'USD',
        exchangeRateToBase: Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 1,
        date: isValidIsoDate(eObj.date) ? eObj.date : toLocalIsoDate(),
        vendor: eObj.vendor ? String(eObj.vendor) : undefined,
        receiptRef: eObj.receipt_ref ? String(eObj.receipt_ref) : undefined,
        paymentMethod: eObj.payment_method ? String(eObj.payment_method) : undefined,
        notes: eObj.notes ? String(eObj.notes) : undefined,
        receiptImageUrl: eObj.receipt_image ? String(eObj.receipt_image) : undefined,
        workPhotoUrl: eObj.work_photo ? String(eObj.work_photo) : undefined,
      };
    });

    let constructionGuide: string[] = [];
    let completedGuideSteps: number[] = [];
    let tipsAndPitfalls: string[] = [];
    let layout: ProjectLayout | undefined;
    let timeline: ProjectTimeline | undefined;
    let budgetConfig: ProjectBudgetConfig | undefined;
    let workPhotos: ProjectWorkPhoto[] = [];
    let risks: ProjectRisk[] = [];
    let ideas: ProjectIdea[] = [];
    let researchDocs: ResearchGuide[] = [];
    try {
      constructionGuide = JSON.parse(projectObj.construction_guide || '[]');
      if (projectObj.completed_guide_steps) {
        const parsedSteps = JSON.parse(projectObj.completed_guide_steps);
        if (Array.isArray(parsedSteps)) {
          completedGuideSteps = parsedSteps.filter((n) => Number.isInteger(n) && n >= 0);
        }
      }
      tipsAndPitfalls = JSON.parse(projectObj.tips_pitfalls || '[]');
      if (projectObj.layout_json) {
        const parsed = JSON.parse(projectObj.layout_json);
        if (parsed && typeof parsed.cols === 'number' && typeof parsed.rows === 'number' && Array.isArray(parsed.markers)) {
          layout = parsed;
        }
      }
      if (projectObj.timeline_json) {
        const parsed = JSON.parse(projectObj.timeline_json);
        if (parsed && typeof parsed.anchorDate === 'string' && Array.isArray(parsed.items)) {
          timeline = parsed;
        }
      }
      if (projectObj.budget_config_json) {
        const parsed = JSON.parse(projectObj.budget_config_json);
        if (parsed && typeof parsed === 'object') {
          budgetConfig = normalizeBudgetConfig(parsed);
        }
      }
      if (projectObj.work_photos_json) {
        const parsed = JSON.parse(projectObj.work_photos_json);
        if (Array.isArray(parsed)) {
          workPhotos = parsed;
        }
      }
      if (projectObj.risks_json) {
        const parsed = JSON.parse(projectObj.risks_json);
        if (Array.isArray(parsed)) {
          risks = parsed;
        }
      }
      if (projectObj.ideas_json) {
        const parsed = JSON.parse(projectObj.ideas_json);
        if (Array.isArray(parsed)) {
          ideas = parsed;
        }
      }
      if (projectObj.research_json) {
        const parsed = JSON.parse(projectObj.research_json);
        if (Array.isArray(parsed)) {
          researchDocs = parsed;
        }
      }
    } catch {
      // fallback
    }

    projects.push({
      id: projectObj.id,
      name: projectObj.name,
      category: projectObj.category,
      description: projectObj.description,
      location: projectObj.location,
      timezone: projectObj.timezone,
      hemisphere: projectObj.hemisphere,
      hardinessZoneOrClimate: projectObj.climate_zone,
      dimensions: projectObj.dimensions,
      environmentConditions: projectObj.environment_conditions,
      primaryMedium: projectObj.primary_medium,
      isSeasonal: Boolean(projectObj.is_seasonal),
      createdAt: projectObj.created_at,
      updatedAt: projectObj.updated_at,
      summary: projectObj.summary,
      constructionGuide,
      ...(completedGuideSteps.length > 0 ? { completedGuideSteps } : {}),
      tipsAndPitfalls,
      components,
      plants: components,
      materials,
      maintenanceTasks: tasks,
      expenses,
      ...(risks.length > 0 ? { risks } : {}),
      ...(layout ? { layout } : {}),
      ...(timeline ? { timeline } : {}),
      ...(budgetConfig ? { budgetConfig } : {}),
      ...(workPhotos.length > 0 ? { workPhotos } : {}),
      citations,
      ideas,
      ...(researchDocs.length > 0 ? { researchDocs } : {}),
    });
  }

  return projects;
}

export async function deleteProjectFromSQLite(projectId: string): Promise<void> {
  const db = await initSQLite();
  db.run(`DELETE FROM projects WHERE id = ?;`, [projectId]);
  db.run(`DELETE FROM components WHERE project_id = ?;`, [projectId]);
  db.run(`DELETE FROM materials WHERE project_id = ?;`, [projectId]);
  db.run(`DELETE FROM maintenance_tasks WHERE project_id = ?;`, [projectId]);
  db.run(`DELETE FROM citations WHERE project_id = ?;`, [projectId]);
  db.run(`DELETE FROM expenses WHERE project_id = ?;`, [projectId]);
  await persistDatabase();
}

export async function executeRawQuery(sql: string): Promise<{ columns: string[]; values: any[][] }[]> {
  const db = await initSQLite();
  const results = db.exec(sql);
  await persistDatabase();
  return results;
}
