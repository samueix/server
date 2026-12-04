import React from 'react';

interface ServerPanelLogoProps {
  compact?: boolean;
  className?: string;
}

export const ServerPanelLogo: React.FC<ServerPanelLogoProps> = ({ 
  compact = false, 
  className = '' 
}) => {
  return (
    <div className={`flex items-center gap-2 sm:gap-2.5 select-none min-w-0 ${className}`}>
      {/* Ubuntu Circle of Friends Roundel */}
      <div className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#FF5A36] glass:bg-white/[0.12] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.24] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[0_4px_14px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.28)] flex items-center justify-center shrink-0 p-1.5 transition-all duration-300 hover:rotate-6">
        <svg 
          viewBox="0 0 16 16" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full text-white"
        >
          <path fill="currentColor" d="M2.273 9.53a2.273 2.273 0 1 0 0-4.546 2.273 2.273 0 0 0 0 4.547Zm9.467-4.984a2.273 2.273 0 1 0 0-4.546 2.273 2.273 0 0 0 0 4.546M7.4 13.108a5.54 5.54 0 0 1-3.775-2.88 3.27 3.27 0 0 1-1.944.24 7.4 7.4 0 0 0 5.328 4.465c.53.113 1.072.169 1.614.166a3.25 3.25 0 0 1-.666-1.9 6 6 0 0 1-.557-.091m3.828 2.285a2.273 2.273 0 1 0 0-4.546 2.273 2.273 0 0 0 0 4.546m3.163-3.108a7.44 7.44 0 0 0 .373-8.726 3.3 3.3 0 0 1-1.278 1.498 5.57 5.57 0 0 1-.183 5.535 3.26 3.26 0 0 1 1.088 1.693M2.098 3.998a3.3 3.3 0 0 1 1.897.486 5.54 5.54 0 0 1 4.464-2.388c.037-.67.277-1.313.69-1.843a7.47 7.47 0 0 0-7.051 3.745"/>
        </svg>
      </div>

      {!compact && (
        <div className="flex flex-col leading-tight min-w-0">
          <span className="text-xs sm:text-sm font-bold font-title text-[#1A1A2E] glass:text-[#F3F4F6] tracking-tight truncate">
            Ubuntu Server
          </span>
          <span className="text-[10px] sm:text-[11px] font-mono font-medium text-[#4A4A68] glass:text-[#A1A7B3] truncate">
            samuelserver
          </span>
        </div>
      )}
    </div>
  );
};
