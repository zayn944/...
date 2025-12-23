
import React, { useState, useEffect, useRef } from 'react';
import { ArrowRightLeft, ShieldCheck, CheckCircle2, ArrowLeft, CreditCard, Sparkles, HardDrive, Wifi, Cloud, FolderSync, RefreshCw, AlertCircle, Save, Zap } from 'lucide-react';
import { DropZone } from './components/DropZone';
import { ResultTable } from './components/ResultTable';
import { DashboardStats } from './components/DashboardStats';
import { StatusBubble } from './components/StatusBubble';
import { HistorySidebar } from './components/HistorySidebar';
import { parseFile, normalizeData, parseOpayoData, parsePenairData } from './utils/excel';
import { findAnomalies, crossReferenceOpayo, crossReferencePenair } from './utils/comparator';
import { saveReport, getSavedReports, deleteReport, renameReport, clearAllReports, restoreBackup, checkBackupExists, mergeExternalHistory, getCloudConfig } from './services/storageService';
import { fetchDriveFile, getDriveConfig, saveDriveConfig } from './services/googleDriveService';
import { DisputeRecord, SavedReport } from './types';

function App() {
  const [baseFile, setBaseFile] = useState<File | null>(null);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [opayoFile, setOpayoFile] = useState<File | null>(null); 
  const [penairFile, setPenairFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [anomalies, setAnomalies] = useState<DisputeRecord[]>([]);
  const [hasCompared, setHasCompared] = useState(false);
  const [showNoChange, setShowNoChange] = useState(false);
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [currentReportId, setCurrentReportId] = useState<string | null>(null);
  const [backupAvailable, setBackupAvailable] = useState(false);
  const [isCloudSync, setIsCloudSync] = useState(false);

  const mainContentRef = useRef<HTMLDivElement>(null);
  const lastProcessedTimestamp = useRef<number>(0);

  const performAnalysis = async (master: File, batch: File, opayo: File | null, penair: File | null) => {
    setIsProcessing(true);
    setHasCompared(false);
    setShowNoChange(false);

    try {
      const [baseRaw, newRaw] = await Promise.all([parseFile(master), parseFile(batch)]);
      const baseRecords = normalizeData(baseRaw);
      const newRecords = normalizeData(newRaw);
      let foundAnomalies = findAnomalies(baseRecords, newRecords);

      if (opayo) {
        try {
          const opayoRaw = await parseFile(opayo);
          const opayoData = parseOpayoData(opayoRaw);
          foundAnomalies = crossReferenceOpayo(foundAnomalies, opayoData);
          if (penair) {
            try {
               const penairRaw = await parseFile(penair);
               const penairData = parsePenairData(penairRaw);
               foundAnomalies = crossReferencePenair(foundAnomalies, penairData);
            } catch (e) {}
          }
        } catch (e) {}
      }

      setAnomalies(foundAnomalies);
      setHasCompared(true);

      if (foundAnomalies.length === 0) {
        setShowNoChange(true);
      } else {
        const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        await saveReport(`Auto: ${batch.name} (${timestamp})`, master.name, batch.name, foundAnomalies, null);
        loadHistory();
      }
    } catch (error) {
      console.error("Analysis failed:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  const syncDriveSources = async (force: boolean = false) => {
    const config = getDriveConfig();
    const hasAnyConfig = config.opayoBridgeUrl || config.batchBridgeUrl || config.baseFileId;
    if (!hasAnyConfig) return;

    if (force) setIsSyncingDrive(true);
    setSyncError(null);
    
    try {
      let updatedOpayo = opayoFile;
      let updatedNewBatch = newFile;
      let updatedMaster = baseFile;
      let isAnyNew = false;

      // 1. Sync Opayo Context
      if (config.opayoBridgeUrl) {
        const result = await fetchDriveFile(config.opayoBridgeUrl, 'Opayo_Latest.xlsx');
        if (result) {
          if (force || !config.lastOpayoTimestamp || result.timestamp > config.lastOpayoTimestamp) {
            setOpayoFile(result.file);
            updatedOpayo = result.file;
            const updatedConfig = getDriveConfig();
            saveDriveConfig({ ...updatedConfig, lastOpayoTimestamp: result.timestamp });
          }
        }
      }

      // 2. Sync New Chargebacks Folder
      if (config.batchBridgeUrl) {
        const result = await fetchDriveFile(config.batchBridgeUrl, 'Chargebacks_Latest.xlsx');
        if (result) {
          if (force || !config.lastBatchTimestamp || result.timestamp > config.lastBatchTimestamp) {
            setNewFile(result.file);
            updatedNewBatch = result.file;
            isAnyNew = true;
            const updatedConfig = getDriveConfig();
            saveDriveConfig({ ...updatedConfig, lastBatchTimestamp: result.timestamp });
            
            // AUTOMATION TRIGGER
            if (config.autoProcess && result.timestamp > lastProcessedTimestamp.current) {
              lastProcessedTimestamp.current = result.timestamp;
              if (updatedMaster && updatedNewBatch) {
                console.log("Autopilot: New batch detected. Starting analysis...");
                performAnalysis(updatedMaster, updatedNewBatch, updatedOpayo, penairFile);
              }
            }
          }
        }
      }

      // 3. Sync Master DB if linked directly
      if (config.baseFileId) {
        const result = await fetchDriveFile(config.baseFileId, 'Master_DB_Latest.xlsx');
        if (result) {
          if (force || !config.lastBaseTimestamp || result.timestamp > config.lastBaseTimestamp) {
            setBaseFile(result.file);
            updatedMaster = result.file;
            const updatedConfig = getDriveConfig();
            saveDriveConfig({ ...updatedConfig, lastBaseTimestamp: result.timestamp });
          }
        }
      }
    } catch (err: any) {
      setSyncError(err.message || "Cloud Connection Issue");
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const loadHistory = async () => {
    const reports = await getSavedReports();
    setSavedReports(reports);
    setBackupAvailable(checkBackupExists());
    const config = getCloudConfig();
    setIsCloudSync(!!(config && config.enabled));
  };

  useEffect(() => {
    loadHistory();
    syncDriveSources(true);

    const drivePoll = setInterval(() => {
      const config = getDriveConfig();
      if (config.autoSync) {
        syncDriveSources(false);
      }
    }, 60000);

    return () => clearInterval(drivePoll);
  }, []);

  const handleReset = () => {
    setNewFile(null);
    setAnomalies([]);
    setHasCompared(false);
    setShowNoChange(false);
    setCurrentReportId(null);
  };

  const handlePromoteToMaster = () => {
    if (newFile) {
      setBaseFile(newFile);
      handleReset();
    }
  };

  const processFiles = () => {
    if (baseFile && newFile) {
       performAnalysis(baseFile, newFile, opayoFile, penairFile);
    }
  };

  const handleLoadReport = (report: SavedReport) => {
    setAnomalies(report.anomalies);
    setHasCompared(true);
    setCurrentReportId(report.id);
    setIsSidebarOpen(false);
  };

  const driveConfig = getDriveConfig();

  return (
    <div className="flex min-h-screen bg-transparent font-sans overflow-hidden">
      <HistorySidebar 
        isOpen={isSidebarOpen}
        toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        reports={savedReports}
        currentReportId={currentReportId}
        onLoad={handleLoadReport}
        onDelete={async (id) => { await deleteReport(id); loadHistory(); }}
        onRename={async (id, name) => { await renameReport(id, name); loadHistory(); }}
        onClearAll={async () => { await clearAllReports(); loadHistory(); }}
        canRestore={backupAvailable}
        onRestore={async () => { await restoreBackup(); loadHistory(); }}
        onImport={async (file) => {
          try {
            const text = await file.text();
            mergeExternalHistory(text);
            await loadHistory();
          } catch (err) {
            console.error("Import failed:", err);
            alert("Failed to import history file.");
          }
        }}
        onTriggerDriveSync={() => syncDriveSources(true)}
        syncError={syncError}
      />

      <div ref={mainContentRef} className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto ml-20 transition-all duration-300">
        <header className="glass-panel border-b border-white/20 sticky top-0 z-30 shadow-sm shrink-0">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="bg-gradient-to-br from-indigo-500 to-violet-600 p-2.5 rounded-xl shadow-lg shadow-indigo-500/20 cursor-pointer" onClick={handleReset}>
                <ShieldCheck className="text-white h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-black text-gray-900 tracking-tight cursor-pointer" onClick={handleReset}>
                  Dispute Delta <span className="text-indigo-600">Portal</span>
                </h1>
                <div className="flex items-center gap-2 mt-0.5">
                   <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Watcher Status:</p>
                   <span className="text-[10px] text-indigo-600 font-extrabold uppercase bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 flex items-center gap-1">
                      <FolderSync size={10} /> Active
                   </span>
                   {driveConfig.autoProcess && (
                     <span className="text-[10px] text-emerald-600 font-extrabold uppercase bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100 flex items-center gap-1 animate-pulse">
                        <Zap size={10} /> Autopilot
                     </span>
                   )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
               {isSyncingDrive && (
                 <div className="flex items-center gap-2 bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-xs font-bold animate-pulse border border-indigo-100">
                   <RefreshCw size={14} className="animate-spin" /> Checking Folders...
                 </div>
               )}
               <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-bold uppercase tracking-wide transition-colors ${isCloudSync ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-gray-100 text-gray-400 border-gray-200'}`}>
                 {isCloudSync ? <Wifi size={14} /> : <HardDrive size={14} />}
                 <span>{isCloudSync ? 'Cloud Sync Active' : 'Local History'}</span>
               </div>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
          {!hasCompared && !currentReportId && (
            <div className="glass-panel rounded-3xl shadow-xl border border-white/50 p-6 sm:p-10 transition-all duration-500 relative overflow-hidden">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative mb-10">
                <DropZone 
                  label="Master Database" 
                  file={baseFile} 
                  onFileSelect={setBaseFile} 
                  onClear={() => setBaseFile(null)} 
                  disabled={isProcessing} 
                  isDriveSynced={!!driveConfig.baseFileId} 
                  isSyncing={isSyncingDrive}
                />
                <DropZone 
                  label="New Chargebacks Batch" 
                  file={newFile} 
                  onFileSelect={setNewFile} 
                  onClear={() => setNewFile(null)} 
                  disabled={isProcessing}
                  isDriveSynced={!!driveConfig.batchBridgeUrl}
                  isSyncing={isSyncingDrive}
                  onOpenSettings={() => setIsSidebarOpen(true)}
                />
              </div>

              <div className="pt-8 border-t border-gray-100">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-[11px] font-black text-gray-400 uppercase tracking-[0.2em] flex items-center gap-2">
                    <CreditCard size={14} className="text-gray-300" /> Automatic Data Enrichment
                  </h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <DropZone 
                    label="Opayo Sync (Live Watcher)" 
                    file={opayoFile} 
                    onFileSelect={setOpayoFile} 
                    onClear={() => setOpayoFile(null)} 
                    disabled={isProcessing} 
                    isSecondary 
                    isDriveSynced={!!driveConfig.opayoBridgeUrl}
                    isSyncing={isSyncingDrive}
                    onOpenSettings={() => setIsSidebarOpen(true)}
                  />
                  <DropZone 
                    label="Penair Travel Context" 
                    file={penairFile} 
                    onFileSelect={setPenairFile} 
                    onClear={() => setPenairFile(null)} 
                    disabled={isProcessing} 
                    isSecondary 
                  />
                </div>
              </div>

              <div className="mt-12 flex justify-center">
                <button
                  onClick={processFiles}
                  disabled={!baseFile || !newFile || isProcessing}
                  className={`group px-12 py-5 rounded-2xl font-black text-white transition-all flex items-center gap-4 text-xl shadow-2xl ${!baseFile || !newFile || isProcessing ? 'bg-slate-300' : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-300/50 hover:scale-[1.02]'}`}
                >
                  {isProcessing ? <><RefreshCw className="animate-spin" /> Identifying Deltas...</> : <><ShieldCheck size={28} /> Start Analysis</>}
                </button>
              </div>
            </div>
          )}

          {(hasCompared || currentReportId) && (
             <div className="animate-fade-in space-y-10 pb-20">
               <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                  <div className="flex items-center gap-3">
                    <button onClick={handleReset} className="p-2 hover:bg-gray-100 rounded-xl transition-colors text-gray-500">
                      <ArrowLeft size={20} />
                    </button>
                    <span className="text-sm font-black text-gray-900 uppercase tracking-widest">Analysis Results</span>
                  </div>
                  {!currentReportId && hasCompared && (
                    <button 
                      onClick={handlePromoteToMaster}
                      className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-emerald-700 shadow-lg shadow-emerald-200 transition-all hover:scale-105"
                    >
                      <Save size={16} />
                      Commit Batch to Master
                    </button>
                  )}
               </div>
               <DashboardStats data={anomalies} />
               <ResultTable data={anomalies} onCaseRefClick={(rec) => {}} />
             </div>
          )}
        </main>
      </div>
      <StatusBubble show={showNoChange} onDismiss={() => setShowNoChange(false)} />
    </div>
  );
}

export default App;
