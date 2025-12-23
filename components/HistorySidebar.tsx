
import React, { useState, useMemo, useEffect } from 'react';
import { 
  LayoutGrid, 
  Search, 
  X as XIcon, 
  History,
  Archive,
  Grid,
  List,
  Trash2,
  Wifi,
  Database,
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  CheckCircle,
  RotateCcw,
  Loader2,
  AlertOctagon,
  FolderSync,
  Clock,
  Zap,
  ChevronDown,
  HelpCircle,
  AlertCircle,
  FileSpreadsheet,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';
import { SavedReport, DisputeRecord } from '../types';
import { ResultTable } from './ResultTable';
import { DisputeCard } from './DisputeCard';
import { getCloudConfig, saveCloudConfig, clearCloudConfig, testConnection, getSetupInstructions } from '../services/storageService';
import { getDriveConfig, saveDriveConfig, getBridgeScriptCode } from '../services/googleDriveService';

interface HistorySidebarProps {
  isOpen: boolean;
  toggleSidebar: () => void;
  reports: SavedReport[];
  currentReportId: string | null;
  onLoad: (report: SavedReport) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onClearAll: () => void;
  canRestore?: boolean;
  onRestore?: () => void;
  onImport?: (file: File) => void;
  onTriggerDriveSync?: () => void;
  syncError?: string | null;
}

export const HistorySidebar: React.FC<HistorySidebarProps> = ({
  isOpen,
  toggleSidebar,
  reports,
  onClearAll,
  onTriggerDriveSync,
  syncError,
  onRestore,
  canRestore,
  onLoad
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showCloudSettings, setShowCloudSettings] = useState(false);
  const [showDriveSettings, setShowDriveSettings] = useState(false);
  const [activeWatcherTab, setActiveWatcherTab] = useState<'opayo' | 'batch'>('opayo');
  
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [scriptCopied, setScriptCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [selectedRecord, setSelectedRecord] = useState<DisputeRecord | null>(null);

  // Cloud Config State
  const [dbUrl, setDbUrl] = useState('');
  const [dbKey, setDbKey] = useState('');
  const [isDbEnabled, setIsDbEnabled] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{success: boolean, message: string} | null>(null);

  // Watcher States
  const [opayoBridgeUrl, setOpayoBridgeUrl] = useState('');
  const [opayoFolderName, setOpayoFolderName] = useState('opayo_exports');
  const [batchBridgeUrl, setBatchBridgeUrl] = useState('');
  const [batchFolderName, setBatchFolderName] = useState('new_chargebacks');
  const [autoProcess, setAutoProcess] = useState(true);

  const [confirmClear, setConfirmClear] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    const cloudConfig = getCloudConfig();
    if (cloudConfig) {
      setDbUrl(cloudConfig.url);
      setDbKey(cloudConfig.key);
      setIsDbEnabled(cloudConfig.enabled);
    }
    const driveConfig = getDriveConfig();
    setOpayoBridgeUrl(driveConfig.opayoBridgeUrl || '');
    setOpayoFolderName(driveConfig.opayoFolderName || 'opayo_exports');
    setBatchBridgeUrl(driveConfig.batchBridgeUrl || '');
    setBatchFolderName(driveConfig.batchFolderName || 'new_chargebacks');
    setAutoProcess(driveConfig.autoProcess !== false);
  }, [showCloudSettings, showDriveSettings]);

  const handleConnectSupabase = async () => {
    if (!dbUrl || !dbKey) return;
    setIsTesting(true);
    setTestResult(null);
    saveCloudConfig({ url: dbUrl.trim(), key: dbKey.trim(), tableName: 'disputes', enabled: true });
    const result = await testConnection();
    setIsTesting(false);
    setTestResult(result);
    if (result.success) {
      setIsDbEnabled(true);
      setTimeout(() => setShowCloudSettings(false), 1500);
    }
  };

  const handleSaveDrive = () => {
    const current = getDriveConfig();
    saveDriveConfig({ 
      ...current,
      opayoBridgeUrl: opayoBridgeUrl.trim(),
      opayoFolderName: opayoFolderName,
      batchBridgeUrl: batchBridgeUrl.trim(),
      batchFolderName: batchFolderName,
      autoSync: true,
      autoProcess: autoProcess
    });
    if (onTriggerDriveSync) onTriggerDriveSync();
    setShowDriveSettings(false);
  };

  const allMasterRecords = useMemo(() => {
    return reports.flatMap(report => 
      report.anomalies.map(record => ({
        ...record,
        importDate: new Date(report.timestamp).toLocaleString(),
        sourceReport: report.name,
        _ts: report.timestamp 
      }))
    ).sort((a, b) => (b._ts || 0) - (a._ts || 0));
  }, [reports]);

  const filteredHistory = useMemo(() => {
    if (!searchTerm) return allMasterRecords;
    const lowerSearch = searchTerm.toLowerCase();
    return allMasterRecords.filter(r => 
      r.caseReference.toLowerCase().includes(lowerSearch) || 
      r.merchant.toLowerCase().includes(lowerSearch)
    );
  }, [allMasterRecords, searchTerm]);

  return (
    <>
      <div className="fixed top-0 left-0 h-full w-20 bg-white border-r border-gray-200 flex flex-col items-center py-8 z-50 shadow-sm">
        <div className="mb-10">
          <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg">
            <LayoutGrid size={24} />
          </div>
        </div>

        <div className="flex flex-col gap-6 items-center">
          <button onClick={toggleSidebar} className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all ${isOpen ? 'bg-indigo-100 text-indigo-700' : 'text-slate-400 hover:bg-slate-50'}`} title="Archives">
            <History size={24} />
          </button>
          <button onClick={() => { setShowDriveSettings(!showDriveSettings); setShowCloudSettings(false); }} className={`w-12 h-12 flex items-center justify-center rounded-xl transition-all border-2 relative ${(opayoBridgeUrl || batchBridgeUrl) ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg' : 'text-slate-400 border-transparent hover:bg-slate-50'}`} title="Folder Watcher">
            <FolderSync size={24} />
            {(opayoBridgeUrl || batchBridgeUrl) && <span className="absolute top-1 right-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white"></span>}
          </button>
          <button onClick={() => { setShowCloudSettings(!showCloudSettings); setShowDriveSettings(false); }} className={`w-12 h-12 flex items-center justify-center rounded-xl transition-all border-2 relative ${showCloudSettings ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg' : 'text-slate-400 border-transparent hover:bg-slate-50'}`} title="Cloud Database">
            <Wifi size={24} />
            {isDbEnabled && <span className="absolute top-1 right-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white"></span>}
          </button>
        </div>

        <div className="mt-auto flex flex-col gap-6 mb-8 items-center">
           {canRestore && (
             <button onClick={async () => { setIsRestoring(true); await onRestore?.(); setIsRestoring(false); }} className="w-10 h-10 flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50">
               {isRestoring ? <Loader2 size={20} className="animate-spin" /> : <RotateCcw size={20} />}
             </button>
           )}
           <button onClick={() => setConfirmClear(!confirmClear)} className={`w-12 h-12 flex items-center justify-center rounded-xl transition-all ${confirmClear ? 'bg-red-500 text-white scale-110 shadow-lg' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}>
             {confirmClear ? <AlertOctagon size={24} /> : <Trash2 size={24} />}
           </button>
        </div>
      </div>

      {showCloudSettings && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border-2 border-slate-200 overflow-hidden animate-bounce-in">
            <div className="p-8">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-indigo-50 rounded-xl text-indigo-700"><Database size={24} /></div>
                  <h2 className="text-2xl font-black text-slate-900 tracking-tight">Cloud Database</h2>
                </div>
                <button onClick={() => setShowCloudSettings(false)} className="text-slate-400 hover:text-slate-900 p-2 rounded-full hover:bg-slate-50"><XIcon size={28}/></button>
              </div>
              <div className="space-y-6">
                <input type="text" placeholder="Project URL" value={dbUrl} onChange={e => setDbUrl(e.target.value)} className="w-full px-4 py-4 bg-white border-2 border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:border-indigo-600 outline-none" />
                <input type="password" placeholder="API Key" value={dbKey} onChange={e => setDbKey(e.target.value)} className="w-full px-4 py-4 bg-white border-2 border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:border-indigo-600 outline-none" />
                <button onClick={handleConnectSupabase} disabled={isTesting} className="w-full py-5 bg-indigo-600 text-white rounded-xl font-black text-sm uppercase tracking-widest flex items-center justify-center gap-3">{isTesting ? <Loader2 size={24} className="animate-spin" /> : <Wifi size={24} />} Connect</button>
                {testResult && <div className={`p-4 rounded-xl border-2 font-bold text-sm ${testResult.success ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-900'}`}>{testResult.message}</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {showDriveSettings && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border-2 border-slate-200 overflow-hidden animate-bounce-in">
            <div className="p-8 pb-0">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-indigo-600 text-white rounded-xl"><FolderSync size={24} /></div>
                  <h2 className="text-2xl font-black text-slate-900 tracking-tight">Live Folder Watchers</h2>
                </div>
                <button onClick={() => setShowDriveSettings(false)} className="text-slate-400 hover:text-slate-900 p-2 rounded-full hover:bg-slate-50"><XIcon size={28}/></button>
              </div>

              <div className="flex gap-2 p-1 bg-slate-100 rounded-xl mb-8">
                 <button onClick={() => setActiveWatcherTab('opayo')} className={`flex-1 py-3 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${activeWatcherTab === 'opayo' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>Opayo Context</button>
                 <button onClick={() => setActiveWatcherTab('batch')} className={`flex-1 py-3 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${activeWatcherTab === 'batch' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>New Chargebacks</button>
              </div>
            </div>

            <div className="p-8 pt-0 space-y-6">
              {activeWatcherTab === 'opayo' ? (
                <div className="space-y-6 animate-fade-in">
                  <div className="space-y-4">
                    <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-xl text-xs text-indigo-900 font-bold flex gap-3"><Zap size={18} /> Automatically syncs Opayo database exports.</div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-900 uppercase tracking-widest block ml-1">FOLDER NAME</label>
                      <input type="text" value={opayoFolderName} onChange={e => setOpayoFolderName(e.target.value)} className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:border-indigo-600 outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-900 uppercase tracking-widest block ml-1">BRIDGE URL</label>
                      <input type="text" placeholder="https://script.google.com/..." value={opayoBridgeUrl} onChange={e => setOpayoBridgeUrl(e.target.value)} className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:border-indigo-600 outline-none" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6 animate-fade-in">
                  <div className="space-y-4">
                    <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl text-xs text-emerald-900 font-bold flex gap-3"><FileSpreadsheet size={18} /> Automatically loads the latest incoming chargeback batch.</div>
                    
                    {/* Auto Process Toggle */}
                    <div className="flex items-center justify-between p-4 bg-slate-50 border-2 border-slate-200 rounded-xl cursor-pointer" onClick={() => setAutoProcess(!autoProcess)}>
                       <div className="flex items-center gap-3">
                          <Zap size={18} className={autoProcess ? "text-emerald-500" : "text-slate-400"} />
                          <div>
                            <p className="text-xs font-black uppercase tracking-widest text-slate-900">Zero-Touch Autopilot</p>
                            <p className="text-[10px] font-bold text-slate-500">Auto-analyze when new files land in Drive</p>
                          </div>
                       </div>
                       {autoProcess ? <ToggleRight className="text-indigo-600" size={32} /> : <ToggleLeft className="text-slate-300" size={32} />}
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-900 uppercase tracking-widest block ml-1">FOLDER NAME</label>
                      <input type="text" value={batchFolderName} onChange={e => setBatchFolderName(e.target.value)} className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:border-emerald-600 outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-900 uppercase tracking-widest block ml-1">BRIDGE URL</label>
                      <input type="text" placeholder="https://script.google.com/..." value={batchBridgeUrl} onChange={e => setBatchBridgeUrl(e.target.value)} className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:border-emerald-600 outline-none" />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-4 pt-4 border-t border-slate-100">
                <button onClick={() => { navigator.clipboard.writeText(getBridgeScriptCode(activeWatcherTab === 'opayo' ? opayoFolderName : batchFolderName)); setScriptCopied(true); setTimeout(() => setScriptCopied(false), 2000); }} className="flex-1 py-4 text-xs font-black uppercase tracking-widest bg-white border-2 border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 flex items-center justify-center gap-2">
                  {scriptCopied ? <CheckCircle size={20} className="text-emerald-500" /> : <Copy size={20} />}
                  {scriptCopied ? 'Copied' : 'Get Script'}
                </button>
                <button onClick={handleSaveDrive} className="flex-[1.5] py-4 bg-indigo-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-indigo-700 shadow-xl transition-all">Enable Sync</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isOpen && (
        <div className="fixed inset-0 left-20 z-40 bg-slate-50 animate-fade-in overflow-hidden flex flex-col">
          <div className="h-20 bg-white border-b border-gray-200 px-8 flex items-center justify-between shrink-0 sticky top-0 z-50">
            <div className="flex items-center gap-5">
              <div className="bg-indigo-50 p-2.5 rounded-xl text-indigo-600 border border-indigo-100"><Archive size={24} /></div>
              <div>
                <h1 className="text-xl font-black text-slate-900 tracking-tight">Archive Explorer</h1>
                <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.2em]">{filteredHistory.length} Total Records</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-6 pr-6 py-3 bg-slate-100 border-2 border-transparent rounded-xl text-sm font-bold text-slate-900 w-96 outline-none focus:bg-white focus:border-indigo-500 transition-all shadow-sm" />
              <button onClick={toggleSidebar} className="bg-slate-100 p-2.5 rounded-xl text-slate-600 hover:bg-slate-200"><XIcon size={24} /></button>
            </div>
          </div>
          <div className="flex-1 overflow-auto p-10 bg-slate-50/50">
             <div className="max-w-[1700px] mx-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-8">
                  {filteredHistory.map((record, i) => (
                    <DisputeCard key={i} record={record} isCloudActive={isDbEnabled} onClick={() => setSelectedRecord(record)} />
                  ))}
                </div>
             </div>
          </div>
        </div>
      )}

      {selectedRecord && (
        <div className="fixed inset-0 z-[100] bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setSelectedRecord(null)}>
          <div className="w-full max-w-md animate-bounce-in" onClick={e => e.stopPropagation()}>
            <DisputeCard record={selectedRecord} isCloudActive={isDbEnabled} className="shadow-2xl scale-110" />
          </div>
        </div>
      )}
    </>
  );
};
