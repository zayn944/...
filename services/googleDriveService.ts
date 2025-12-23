
import { RawRow } from '../types';

/**
 * Service to handle Google Drive and Folder Polling integrations.
 */

export const getDriveFileUrl = (input: string): string => {
  if (!input) return '';
  const trimmed = input.trim();
  
  if (trimmed.includes('/pub?output=xlsx') || trimmed.includes('export?format=xlsx') || trimmed.includes('/exec')) {
    return trimmed;
  }
  
  const idMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (idMatch) {
    return `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=xlsx`;
  }
  
  if (/^[a-zA-Z0-9-_]+$/.test(trimmed)) {
    return `https://docs.google.com/spreadsheets/d/${trimmed}/export?format=xlsx`;
  }

  return trimmed;
};

export const fetchDriveFile = async (input: string, fileName: string = 'cloud_sync.xlsx'): Promise<{file: File, timestamp: number} | null> => {
  if (!input) return null;
  
  const url = getDriveFileUrl(input);
  const isBridge = url.includes('/exec');

  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-cache'
    });
    
    if (!response.ok) {
      throw new Error(`Sync failed (Status ${response.status})`);
    }

    if (isBridge) {
      const result = await response.json();
      if (result.error) throw new Error(result.error);
      
      const byteCharacters = atob(result.data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: result.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      return {
        file: new File([blob], result.name || fileName, { type: blob.type }),
        timestamp: result.updated || Date.now()
      };
    }

    const blob = await response.blob();
    return {
      file: new File([blob], fileName, { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      }),
      timestamp: Date.now()
    };
  } catch (error: any) {
    console.error("Cloud Fetch Error:", error);
    throw error;
  }
};

export interface DriveConfig {
  baseFileId: string;
  autoSync: boolean;
  autoProcess: boolean; // Added for zero-touch mode
  
  // Base File Watcher
  lastBaseTimestamp?: number;

  // Opayo Watcher
  opayoBridgeUrl: string;
  opayoFolderName: string;
  lastOpayoTimestamp?: number;

  // Batch Watcher (Renamed contextually to New Chargebacks)
  batchBridgeUrl: string;
  batchFolderName: string;
  lastBatchTimestamp?: number;
}

const DRIVE_CONFIG_KEY = 'dispute_delta_drive_config_v11';

export const saveDriveConfig = (config: DriveConfig) => {
  localStorage.setItem(DRIVE_CONFIG_KEY, JSON.stringify(config));
};

export const getDriveConfig = (): DriveConfig => {
  const raw = localStorage.getItem(DRIVE_CONFIG_KEY);
  return raw ? JSON.parse(raw) : { 
    baseFileId: '',
    autoSync: true,
    autoProcess: true,
    opayoBridgeUrl: '',
    opayoFolderName: 'opayo_exports',
    batchBridgeUrl: '',
    batchFolderName: 'new_chargebacks'
  };
};

export const getBridgeScriptCode = (folderName: string) => `
/**
 * DISPUTE DELTA - AUTOMATIC FOLDER WATCHER BRIDGE
 * 1. Create a folder in Drive named "${folderName}"
 * 2. Deploy this as a Web App (Access: Anyone)
 */
function doGet() {
  try {
    const folderName = "${folderName}";
    const folders = DriveApp.getFoldersByName(folderName);
    
    if (!folders.hasNext()) {
      return createResponse({ error: "Folder '" + folderName + "' not found." });
    }
    
    const folder = folders.next();
    const files = folder.getFiles();
    let latestFile = null;
    
    while (files.hasNext()) {
      const file = files.next();
      const name = file.getName().toLowerCase();
      if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
        if (!latestFile || file.getLastUpdated() > latestFile.getLastUpdated()) {
          latestFile = file;
        }
      }
    }
    
    if (!latestFile) {
      return createResponse({ error: "No Excel files found in folder." });
    }
    
    const blob = latestFile.getBlob();
    const base64 = Utilities.base64Encode(blob.getBytes());
    
    return createResponse({
      name: latestFile.getName(),
      data: base64,
      type: latestFile.getMimeType(),
      updated: latestFile.getLastUpdated().getTime()
    });
  } catch (e) {
    return createResponse({ error: e.toString() });
  }
}

function createResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
