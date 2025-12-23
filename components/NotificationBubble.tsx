import React from 'react';
import { X, Info } from 'lucide-react';

interface NotificationBubbleProps {
  isOpen: boolean;
  onClose: () => void;
  message: string;
}

export const NotificationBubble: React.FC<NotificationBubbleProps> = ({ isOpen, onClose, message }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed bottom-8 right-8 z-50 animate-bounce-in">
      <div className="bg-white border-l-4 border-green-500 shadow-xl rounded-r-lg p-4 max-w-sm flex items-start gap-3">
        <Info className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-sm text-slate-800 font-medium">{message}</p>
        </div>
        <button 
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
