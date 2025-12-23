import React, { useRef } from 'react';
import { Upload, FileSpreadsheet, CheckCircle } from 'lucide-react';

interface FileUploadProps {
  label: string;
  file: File | null;
  onFileSelect: (file: File) => void;
  accept?: string;
}

export const FileUpload: React.FC<FileUploadProps> = ({ 
  label, 
  file, 
  onFileSelect,
  accept = ".xlsx, .xls"
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClick = () => {
    inputRef.current?.click();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelect(e.target.files[0]);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-semibold text-slate-700">{label}</label>
      <div 
        onClick={handleClick}
        className={`
          relative border-2 border-dashed rounded-lg p-6 cursor-pointer transition-all duration-200
          flex flex-col items-center justify-center text-center gap-3 h-32
          ${file 
            ? 'border-indigo-500 bg-indigo-50' 
            : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
          }
        `}
      >
        <input 
          ref={inputRef}
          type="file" 
          className="hidden" 
          accept={accept}
          onChange={handleChange}
        />
        
        {file ? (
          <>
            <div className="bg-indigo-100 p-2 rounded-full">
              <CheckCircle className="w-6 h-6 text-indigo-600" />
            </div>
            <p className="text-sm font-medium text-indigo-900 truncate max-w-full px-4">
              {file.name}
            </p>
          </>
        ) : (
          <>
            <div className="bg-slate-100 p-2 rounded-full">
              <Upload className="w-6 h-6 text-slate-500" />
            </div>
            <p className="text-sm text-slate-500">
              Click to upload Excel file
            </p>
          </>
        )}
      </div>
    </div>
  );
};
