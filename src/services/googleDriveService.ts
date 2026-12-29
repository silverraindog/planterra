import { getAccessToken } from './authService';
import { exportDatabaseBinary, importDatabaseBinary } from './sqliteService';
import { LocalInstructionProfile, Project, ResearchGuide } from '../types/project';
import {
  generateMarkdownReport,
  defaultExportOptions,
  ReportCurrencyContext,
} from './reportExportService';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink?: string;
  size?: string;
}

const FOLDER_NAME = 'PlanTerra Projects';

// Get or create the dedicated PlanTerra folder in Google Drive
export async function getOrCreatePlanTerraFolder(): Promise<string> {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated with Google');

  // Search for existing folder
  const query = encodeURIComponent(`name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id, name)`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!searchRes.ok) {
    throw new Error(`Failed to query Google Drive: ${searchRes.statusText}`);
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Create folder if not found
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    throw new Error(`Failed to create PlanTerra folder in Google Drive: ${createRes.statusText}`);
  }

  const folderData = await createRes.json();
  return folderData.id;
}

// List all files in the PlanTerra folder
export async function listPlanTerraDriveFiles(): Promise<DriveFileItem[]> {
  const token = await getAccessToken();
  if (!token) return [];

  try {
    const folderId = await getOrCreatePlanTerraFolder();
    const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id, name, mimeType, modifiedTime, webViewLink, size)&orderBy=modifiedTime desc`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!res.ok) throw new Error('Failed to fetch files from Google Drive');
    const data = await res.json();
    return data.files || [];
  } catch (err) {
    console.warn('Could not list PlanTerra Drive files:', err);
    return [];
  }
}

// Sync the SQLite Database binary to Google Drive (Multipart Upload)
export async function uploadSQLiteToGoogleDrive(fileName = 'planterra_backup.sqlite'): Promise<DriveFileItem> {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated with Google');

  const folderId = await getOrCreatePlanTerraFolder();
  const dbBytes = exportDatabaseBinary();

  // Check if file already exists in folder to update or create
  const query = encodeURIComponent(`name = '${fileName}' and '${folderId}' in parents and trashed = false`);
  const existingRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id, name)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const existingData = await existingRes.json();
  const existingFileId = existingData.files && existingData.files.length > 0 ? existingData.files[0].id : null;

  // Use multipart upload to send metadata + binary content in one request
  const metadata = {
    name: fileName,
    mimeType: 'application/x-sqlite3',
    ...(!existingFileId ? { parents: [folderId] } : {}),
  };

  const boundary = '-------PlanTerraBoundary' + Math.random().toString(36).substring(2);
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadataPart = `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`;
  const mediaPartHeader = `${delimiter}Content-Type: application/x-sqlite3\r\nContent-Transfer-Encoding: binary\r\n\r\n`;

  const metaEncoder = new TextEncoder();
  const metaHeaderBytes = metaEncoder.encode(metadataPart + mediaPartHeader);
  const closeDelimiterBytes = metaEncoder.encode(closeDelimiter);

  // Combine into a single Uint8Array
  const combinedLength = metaHeaderBytes.length + dbBytes.length + closeDelimiterBytes.length;
  const combined = new Uint8Array(combinedLength);
  combined.set(metaHeaderBytes, 0);
  combined.set(dbBytes, metaHeaderBytes.length);
  combined.set(closeDelimiterBytes, metaHeaderBytes.length + dbBytes.length);

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink,size`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink,size`;

  const uploadRes = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: combined,
  });

  if (!uploadRes.ok) {
    const errorBody = await uploadRes.text();
    throw new Error(`Google Drive upload failed (${uploadRes.status}): ${errorBody}`);
  }

  return await uploadRes.json();
}

// Upload human-readable Project Plan Markdown report to Google Drive (currency, expenses, risks & photos aware)
export async function uploadProjectReportToDrive(
  project: Project,
  currencyCtx?: ReportCurrencyContext
): Promise<DriveFileItem> {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated with Google');

  const folderId = await getOrCreatePlanTerraFolder();
  const fileName = `${project.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_Plan.md`;

  const markdownContent = generateMarkdownReport(project, defaultExportOptions, currencyCtx);

  // Search if exists
  const query = encodeURIComponent(`name = '${fileName}' and '${folderId}' in parents and trashed = false`);
  const existingRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id, name)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const existingData = await existingRes.json();
  const existingFileId = existingData.files && existingData.files.length > 0 ? existingData.files[0].id : null;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media&fields=id,name,mimeType,modifiedTime,webViewLink,size`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=media&fields=id,name,mimeType,modifiedTime,webViewLink,size`;

  // For plain text/markdown
  let fileId = existingFileId;
  if (!existingFileId) {
    // Create metadata first
    const metaRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: fileName,
        mimeType: 'text/markdown',
        parents: [folderId],
      }),
    });
    const meta = await metaRes.json();
    fileId = meta.id;
  }

  // Upload markdown text content
  const contentRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'text/markdown; charset=UTF-8',
    },
    body: markdownContent,
  });

  return await contentRes.json();
}

// Restore / Download SQLite database binary from Google Drive
export async function fetchDriveSQLiteBinary(fileId: string): Promise<Uint8Array> {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated with Google');

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) throw new Error('Failed to download database from Google Drive');
  const buffer = await res.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function downloadSQLiteFromDrive(fileId: string): Promise<void> {
  const bytes = await fetchDriveSQLiteBinary(fileId);
  await importDatabaseBinary(bytes);
}

export async function inspectDriveSQLiteBackup(fileId: string): Promise<Project[]> {
  const { inspectProjectsFromBinary } = await import('./sqliteService');
  const bytes = await fetchDriveSQLiteBinary(fileId);
  return await inspectProjectsFromBinary(bytes);
}

export async function inspectDriveSQLiteBackupFull(fileId: string): Promise<{
  projects: Project[];
  globalSkills: ResearchGuide[];
  profiles: LocalInstructionProfile[];
  activeProfileId: string | null;
}> {
  const { inspectProjectsFromBinary, inspectGlobalDataFromBinary } = await import('./sqliteService');
  const bytes = await fetchDriveSQLiteBinary(fileId);
  const [projects, globalData] = await Promise.all([
    inspectProjectsFromBinary(bytes),
    inspectGlobalDataFromBinary(bytes),
  ]);
  return {
    projects,
    globalSkills: globalData.globalSkills,
    profiles: globalData.profiles,
    activeProfileId: globalData.activeProfileId,
  };
}

export const AUTO_BACKUP_STORAGE_KEY = 'planterra_drive_auto_backup';
export const LAST_BACKUP_STORAGE_KEY = 'planterra_drive_last_backup_at';

export function loadAutoBackupEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_BACKUP_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAutoBackupEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function loadLastBackupAt(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveLastBackupAt(iso: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_STORAGE_KEY, iso);
  } catch {
    // ignore storage errors
  }
}

export type BackupDiffStatus = 'remote_only' | 'local_only' | 'remote_newer' | 'local_newer' | 'unchanged';
export type BackupMergeChoice = 'keep_local' | 'use_remote' | 'keep_both';

export interface BackupDiffEntry {
  projectId: string;
  name: string;
  status: BackupDiffStatus;
  local?: Project;
  remote?: Project;
  localUpdatedAt?: string;
  remoteUpdatedAt?: string;
  localSummary?: string;
  remoteSummary?: string;
  defaultChoice: BackupMergeChoice;
}

function summarizeProject(p: Project): string {
  const matCount = p.materials?.length || 0;
  const taskCount = p.maintenanceTasks?.length || 0;
  const expCount = p.expenses?.length || 0;
  const skillCount = p.researchDocs?.length || 0;
  return `${matCount} mat · ${taskCount} tasks · ${expCount} exp${skillCount > 0 ? ` · ${skillCount} skills` : ''}`;
}

function projectFingerprint(p: Project): string {
  return JSON.stringify({
    name: p.name,
    category: p.category,
    description: p.description,
    updatedAt: p.updatedAt,
    components: p.components?.length || 0,
    materials: p.materials?.length || 0,
    tasks: p.maintenanceTasks?.length || 0,
    expenses: p.expenses?.length || 0,
    risks: p.risks?.length || 0,
    guide: p.constructionGuide?.length || 0,
    photos: p.workPhotos?.length || 0,
    ideas: p.ideas?.length || 0,
    researchDocs: p.researchDocs?.length || 0,
  });
}

export function computeBackupDiff(localProjects: Project[], remoteProjects: Project[]): BackupDiffEntry[] {
  const localMap = new Map(localProjects.map((p) => [p.id, p]));
  const remoteMap = new Map(remoteProjects.map((p) => [p.id, p]));
  const allIds = Array.from(new Set([...localMap.keys(), ...remoteMap.keys()]));

  const entries: BackupDiffEntry[] = allIds.map((id) => {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (!local && remote) {
      return {
        projectId: id,
        name: remote.name,
        status: 'remote_only',
        remote,
        remoteUpdatedAt: remote.updatedAt,
        remoteSummary: summarizeProject(remote),
        defaultChoice: 'use_remote',
      };
    }

    if (local && !remote) {
      return {
        projectId: id,
        name: local.name,
        status: 'local_only',
        local,
        localUpdatedAt: local.updatedAt,
        localSummary: summarizeProject(local),
        defaultChoice: 'keep_local',
      };
    }

    // Both exist
    const loc = local!;
    const rem = remote!;
    if (projectFingerprint(loc) === projectFingerprint(rem)) {
      return {
        projectId: id,
        name: loc.name,
        status: 'unchanged',
        local: loc,
        remote: rem,
        localUpdatedAt: loc.updatedAt,
        remoteUpdatedAt: rem.updatedAt,
        localSummary: summarizeProject(loc),
        remoteSummary: summarizeProject(rem),
        defaultChoice: 'keep_local',
      };
    }

    const locMs = Date.parse(loc.updatedAt || loc.createdAt || '') || 0;
    const remMs = Date.parse(rem.updatedAt || rem.createdAt || '') || 0;
    const status: BackupDiffStatus = remMs > locMs ? 'remote_newer' : 'local_newer';

    return {
      projectId: id,
      name: loc.name || rem.name,
      status,
      local: loc,
      remote: rem,
      localUpdatedAt: loc.updatedAt,
      remoteUpdatedAt: rem.updatedAt,
      localSummary: summarizeProject(loc),
      remoteSummary: summarizeProject(rem),
      defaultChoice: status === 'remote_newer' ? 'use_remote' : 'keep_local',
    };
  });

  const order: Record<BackupDiffStatus, number> = {
    remote_newer: 0,
    local_newer: 1,
    remote_only: 2,
    local_only: 3,
    unchanged: 4,
  };
  return entries.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
}

export function applyBackupMerge(
  entries: BackupDiffEntry[],
  choices: Record<string, BackupMergeChoice>,
): { toSave: Project[]; mergedAll: Project[]; importedCount: number } {
  const toSave: Project[] = [];
  const mergedAll: Project[] = [];
  let importedCount = 0;

  for (const entry of entries) {
    const choice = choices[entry.projectId] || entry.defaultChoice;
    if (entry.status === 'unchanged' && entry.local) {
      mergedAll.push(entry.local);
      continue;
    }

    if (choice === 'keep_local') {
      if (entry.local) mergedAll.push(entry.local);
    } else if (choice === 'use_remote') {
      if (entry.remote) {
        toSave.push(entry.remote);
        mergedAll.push(entry.remote);
        importedCount += 1;
      }
    } else if (choice === 'keep_both') {
      if (entry.local) mergedAll.push(entry.local);
      if (entry.remote) {
        const clone: Project = {
          ...entry.remote,
          id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: `${entry.remote.name} (Drive copy)`,
          updatedAt: new Date().toISOString(),
        };
        toSave.push(clone);
        mergedAll.push(clone);
        importedCount += 1;
      }
    }
  }

  return { toSave, mergedAll, importedCount };
}

