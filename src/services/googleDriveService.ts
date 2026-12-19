import { getAccessToken } from './authService';
import { exportDatabaseBinary, importDatabaseBinary } from './sqliteService';
import { Project } from '../types/project';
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
export async function downloadSQLiteFromDrive(fileId: string): Promise<void> {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated with Google');

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) throw new Error('Failed to download database from Google Drive');
  const buffer = await res.arrayBuffer();
  await importDatabaseBinary(new Uint8Array(buffer));
}
