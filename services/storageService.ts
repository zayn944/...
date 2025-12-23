import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SavedReport, DisputeRecord, CloudConfig } from '../types';

const STORAGE_KEY = 'dispute_delta_history_v1';
const CLOUD_CONFIG_KEY = 'dispute_delta_cloud_config';

// Safety declaration
declare const process: any;

const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

// --- CLIENT MANAGEMENT ---

let supabaseInstance: SupabaseClient | null = null;
let currentConfigKey = '';

export const getCloudConfig = (): CloudConfig | null => {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (raw) {
      const config = JSON.parse(raw);
      if (config && config.enabled && config.url && config.key) return config;
    }
  } catch (e) {}
  return null;
};

const getSupabaseClient = (forceRefresh: boolean = false): SupabaseClient | null => {
  const config = getCloudConfig();
  if (!config || !config.enabled) return null;

  const configKey = `${config.url}|${config.key}`;
  if (forceRefresh || !supabaseInstance || currentConfigKey !== configKey) {
    try {
      // Standard direct client creation
      supabaseInstance = createClient(config.url.trim(), config.key.trim());
      currentConfigKey = configKey;
    } catch (e) {
      console.error("Supabase Setup Error:", e);
      return null;
    }
  }
  return supabaseInstance;
};

// --- DIAGNOSTICS ---

export const testConnection = async (): Promise<{ success: boolean; message: string }> => {
  const config = getCloudConfig();
  if (!config) return { success: false, message: "No database settings found." };

  if (!config.url.includes('supabase.co')) {
    return { success: false, message: "Project URL must be a valid Supabase URL." };
  }

  const client = getSupabaseClient(true);
  if (!client) return { success: false, message: "Client initialization failed." };

  try {
    const { error, status } = await client
      .from(config.tableName)
      .select('id')
      .limit(1);

    if (error) {
      if (error.code === '42P01') return { success: false, message: "Table 'disputes' does not exist in your Supabase project." };
      if (error.message.includes('API key')) return { success: false, message: "Invalid API Key provided." };
      return { success: false, message: `Database Error: ${error.message}` };
    }

    if (status >= 400) return { success: false, message: `Connection failed with status ${status}` };

    return { success: true, message: "Connected successfully" };
  } catch (e: any) {
    return { success: false, message: e.message || "Network Error. Check your internet and URL." };
  }
};

export const getSetupInstructions = () => {
  return `
-- STEP 1: OPEN SUPABASE SQL EDITOR
-- STEP 2: PASTE AND RUN THE FOLLOWING:

CREATE TABLE IF NOT EXISTS disputes (
  id TEXT PRIMARY KEY,
  doc JSONB NOT NULL,
  created_at BIGINT
);

-- DISABLE SECURITY FOR EASY PORTAL ACCESS
ALTER TABLE disputes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow All" ON disputes;
CREATE POLICY "Allow All" ON disputes FOR ALL USING (true) WITH CHECK (true);
  `;
};

// --- DATA OPERATIONS ---

export const saveCloudConfig = (config: CloudConfig) => {
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  supabaseInstance = null; 
  window.dispatchEvent(new Event('storage'));
};

export const clearCloudConfig = () => {
  localStorage.removeItem(CLOUD_CONFIG_KEY);
  supabaseInstance = null;
  window.dispatchEvent(new Event('storage'));
};

export const saveReport = async (
  name: string,
  baseFileName: string,
  newFileName: string,
  anomalies: DisputeRecord[],
  aiAnalysis: string | null
): Promise<SavedReport | null> => {
  
  const totalValue = anomalies.reduce((acc, curr) => {
    const val = Number(String(curr.transactionAmount).replace(/[^0-9.-]+/g, ""));
    return acc + (isNaN(val) ? 0 : val);
  }, 0);

  // DATA PRESERVATION: Keep every single field from the "large xcel file"
  const newReport: SavedReport = {
    id: generateId(),
    timestamp: Date.now(),
    name: name || `Import ${new Date().toLocaleDateString()}`,
    baseFileName,
    newFileName,
    anomalies: anomalies, 
    aiAnalysis: aiAnalysis, 
    summaryStats: { count: anomalies.length, totalValue }
  };

  const client = getSupabaseClient();
  const config = getCloudConfig();

  if (client && config) {
    try {
      const { error } = await client
        .from(config.tableName)
        .upsert({ 
          id: newReport.id, 
          doc: newReport, 
          created_at: newReport.timestamp 
        });
      if (!error) return newReport;
      console.error("Cloud Save Failed:", error.message);
    } catch (e) {
      console.error("Supabase error:", e);
    }
  }

  // Always fallback to Local Storage
  const raw = localStorage.getItem(STORAGE_KEY);
  const existing = raw ? JSON.parse(raw) : [];
  const updated = [newReport, ...existing].slice(0, 50);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return newReport;
};

export const getSavedReports = async (): Promise<SavedReport[]> => {
  const client = getSupabaseClient();
  const config = getCloudConfig();
  
  if (client && config) {
    try {
      const { data, error } = await client
        .from(config.tableName)
        .select('doc')
        .order('created_at', { ascending: false });
      
      if (!error && data) return data.map((r: any) => r.doc);
    } catch (e) {}
  }

  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
};

export const deleteReport = async (id: string): Promise<SavedReport[]> => {
  const client = getSupabaseClient();
  const config = getCloudConfig();

  if (client && config) {
    try { await client.from(config.tableName).delete().eq('id', id); } catch (e) {}
  }

  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const filtered = JSON.parse(raw).filter((r: any) => r.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  }
  return getSavedReports();
};

export const renameReport = async (id: string, newName: string): Promise<SavedReport[]> => {
  const reports = await getSavedReports();
  const report = reports.find(r => r.id === id);
  if (report) {
    report.name = newName;
    const client = getSupabaseClient();
    const config = getCloudConfig();
    if (client && config) {
      await client.from(config.tableName).update({ doc: report }).eq('id', id);
    } else {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const updated = JSON.parse(raw).map((r: any) => r.id === id ? { ...r, name: newName } : r);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      }
    }
  }
  return getSavedReports();
};

export const clearAllReports = async (): Promise<SavedReport[]> => {
  const client = getSupabaseClient();
  const config = getCloudConfig();
  localStorage.removeItem(STORAGE_KEY);
  if (client && config) {
    try { await client.from(config.tableName).delete().neq('id', '---'); } catch (e) {}
  }
  return [];
};

export const restoreBackup = async (): Promise<SavedReport[]> => {
  const backup = localStorage.getItem('dispute_delta_history_backup_v1');
  if (backup) {
    localStorage.setItem(STORAGE_KEY, backup);
    return JSON.parse(backup);
  }
  return [];
};

export const checkBackupExists = (): boolean => !!localStorage.getItem('dispute_delta_history_backup_v1');

export const mergeExternalHistory = (jsonStr: string): SavedReport[] => {
  const imported = JSON.parse(jsonStr);
  const raw = localStorage.getItem(STORAGE_KEY);
  const current = raw ? JSON.parse(raw) : [];
  const merged = [...current, ...imported].sort((a: any, b: any) => b.timestamp - a.timestamp);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged.slice(0, 100)));
  return merged;
};
