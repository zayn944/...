import React, { useState } from 'react';
import { HistoryItem } from '../types';
import { ResultsTable } from './ResultsTable';
import { ChevronDown, ChevronRight, Clock, Trash2, FileText, Database } from 'lucide-react';

interface HistoryListProps {
  history: HistoryItem[];
  onDelete: (id: string) => void;
}

export const HistoryList: React.FC<HistoryListProps> = ({ history, onDelete }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (history.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-slate-400">
        <div className="bg-slate-100 p-4 rounded-full mb-4">
          <Clock className="w-10 h-10 text-slate-300" />
        </div>
        <p className="text-lg font-medium text-slate-600">No history available</p>
        <p className="text-sm text-slate-400 mt-1">Previous reconciliations will appear here.</p>
      </div>
    );
  }

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <div className="bg-indigo-100 p-2 rounded-lg">
          <Database className="w-6 h-6 text-indigo-600" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Reconciliation History</h2>
          <p className="text-slate-500 text-sm">Review your past data links and exports</p>
        </div>
      </div>

      <div className="space-y-4">
        {history.map((item) => (
          <div 
            key={item.id} 
            className={`bg-white border rounded-xl overflow-hidden shadow-sm transition-all duration-300 ${expandedId === item.id ? 'ring-2 ring-indigo-500/20 border-indigo-200' : 'border-slate-200 hover:border-indigo-300'}`}
          >
            <div
              onClick={() => toggleExpand(item.id)}
              className="flex items-center justify-between p-5 cursor-pointer hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-4">
                <button className="text-slate-400 hover:text-indigo-600 transition-colors">
                  {expandedId === item.id ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                </button>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                     <Clock className="w-3.5 h-3.5 text-indigo-500" />
                     {formatDate(item.timestamp)}
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 text-xs text-slate-500 mt-1.5">
                     <span className="flex items-center gap-1">
                       <FileText className="w-3 h-3" />
                       {item.fileName1}
                     </span>
                     <span className="hidden sm:inline text-slate-300">|</span>
                     <span className="flex items-center gap-1">
                       <FileText className="w-3 h-3" />
                       {item.fileName2}
                     </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                 <div className="text-right hidden sm:block">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                      {item.result.matchCount} Matches
                    </span>
                 </div>
                 <button
                   onClick={(e) => {
                     e.stopPropagation();
                     onDelete(item.id);
                   }}
                   className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-red-500"
                   aria-label="Delete history item"
                   title="Delete"
                 >
                   <Trash2 className="w-4 h-4" />
                 </button>
              </div>
            </div>
            
            {/* Expanded Content */}
            <div 
              className={`transition-all duration-300 ease-in-out ${expandedId === item.id ? 'max-h-[1200px] opacity-100' : 'max-h-0 opacity-0 overflow-hidden'}`}
            >
              <div className="border-t border-slate-200 p-4 bg-slate-50/50">
                <ResultsTable data={item.result} idPrefix={`history-${item.id}`} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};