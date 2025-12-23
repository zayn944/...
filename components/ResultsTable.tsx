import React, { useState } from 'react';
import { ComparisonResult } from '../types';
import { Download, Table as TableIcon, Search, X } from 'lucide-react';
import * as XLSX from 'xlsx';

interface ResultsTableProps {
  data: ComparisonResult;
  idPrefix?: string;
}

export const ResultsTable: React.FC<ResultsTableProps> = ({ data, idPrefix = 'table' }) => {
  const [searchTerm, setSearchTerm] = useState('');

  if (data.rows.length === 0) return null;

  // Filter rows based on search term
  const filteredRows = data.rows.filter(row => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase().trim();
    return data.headers.some(header => {
      const cellValue = row[header];
      return String(cellValue || '').toLowerCase().includes(term);
    });
  });

  const handleExport = () => {
    // Create a new workbook
    const wb = XLSX.utils.book_new();

    // Sheet 1: Matches (using the currently filtered view)
    const wsMatches = XLSX.utils.json_to_sheet(filteredRows);
    XLSX.utils.book_append_sheet(wb, wsMatches, "Matches");

    // Sheet 2: Unmatched Rows
    if (data.unmatchedRows && data.unmatchedRows.length > 0) {
      const wsUnmatched = XLSX.utils.json_to_sheet(data.unmatchedRows);
      XLSX.utils.book_append_sheet(wb, wsUnmatched, "Unmatched");
    }

    XLSX.writeFile(wb, "reconciled_data.xlsx");
  };

  const searchInputId = `${idPrefix}-search-input`;
  const tableHeadingId = `${idPrefix}-table-heading`;

  return (
    <div className="w-full bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden animate-fade-in flex flex-col h-[75vh]">
      {/* Table Toolbar */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 flex-shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 rounded-lg" aria-hidden="true">
            <TableIcon className="w-5 h-5 text-indigo-700" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-lg" id={tableHeadingId}>
              Linked Data Results
            </h3>
            <p className="text-sm text-slate-500" role="status" aria-live="polite">
              Found <span className="font-semibold text-slate-900">{filteredRows.length}</span> matches by Authcode
            </p>
          </div>
        </div>
        
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
          {/* Search Input */}
          <div className="relative flex-1 sm:flex-initial">
            <label htmlFor={searchInputId} className="sr-only">Search by VPS Authcode</label>
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden="true">
              <Search className="w-4 h-4" />
            </div>
            <input
              id={searchInputId}
              type="text"
              placeholder="Search by VPS Authcode..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:w-64 pl-9 pr-8 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-shadow"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            onClick={handleExport}
            className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900"
            aria-label="Download results as Excel file"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Download Excel</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      </div>

      {/* Scrollable Table Container - Focusable for keyboard users */}
      <div 
        className="flex-1 overflow-auto relative bg-slate-50 scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500"
        tabIndex={0}
        role="region"
        aria-labelledby={tableHeadingId}
      >
        <table className="w-full text-left text-sm border-collapse">
          <thead className="bg-slate-50 sticky top-0 z-20 shadow-sm">
            <tr>
              {/* Sticky First Column Header */}
              <th 
                scope="col"
                className="sticky left-0 z-30 px-4 py-3 border-b border-r border-slate-200 bg-slate-100 w-16 text-center font-semibold text-slate-500 uppercase tracking-wider text-xs shadow-[1px_0_0_0_rgba(0,0,0,0.05)]"
              >
                <span className="sr-only">Row Number</span>
                #
              </th>
              {data.headers.map((header) => (
                <th 
                  key={header} 
                  scope="col"
                  className="px-6 py-3 border-b border-r border-slate-200 last:border-r-0 whitespace-nowrap bg-slate-50 font-semibold text-slate-600 uppercase tracking-wider text-xs min-w-[150px]"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {filteredRows.length > 0 ? (
              filteredRows.map((row, rowIndex) => (
                <tr 
                  key={rowIndex} 
                  className="group hover:bg-indigo-50/20 transition-colors odd:bg-white even:bg-slate-50"
                >
                  {/* Sticky First Column Cell */}
                  <td 
                    className="sticky left-0 z-10 px-4 py-3 text-xs font-mono text-slate-400 text-center border-r border-slate-200 bg-inherit group-hover:bg-indigo-50/20 shadow-[1px_0_0_0_rgba(0,0,0,0.05)]"
                    aria-hidden="true"
                  >
                    {rowIndex + 1}
                  </td>
                  
                  {data.headers.map((header) => {
                    const cellValue = row[header];
                    return (
                      <td 
                        key={`${rowIndex}-${header}`} 
                        className="px-6 py-3 border-r border-slate-100 last:border-r-0 whitespace-nowrap text-slate-700 font-medium"
                      >
                        {cellValue}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={data.headers.length + 1} className="px-6 py-12 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <Search className="w-8 h-8 text-slate-300" aria-hidden="true" />
                    <p>No results found for "{searchTerm}"</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};