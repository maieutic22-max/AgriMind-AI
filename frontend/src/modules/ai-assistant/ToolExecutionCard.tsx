import React, { useState } from 'react';
import { Wrench, ChevronDown, ChevronRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ToolExecution } from './types';

interface ToolExecutionCardProps {
  tool: ToolExecution;
}

export const ToolExecutionCard: React.FC<ToolExecutionCardProps> = ({ tool }) => {
  const [expanded, setExpanded] = useState(false);

  const isSuccess = tool.status === 'SUCCESS';
  const notice = tool.result?.notice || tool.result?.source;

  return (
    <div className="mt-2.5 rounded-xl border border-slate-200/90 bg-white/95 overflow-hidden text-xs shadow-xs">
      <div
        onClick={() => setExpanded(!expanded)}
        className="p-2.5 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors select-none"
      >
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Wrench className="w-3 h-3" />
          </div>
          <span className="font-mono font-semibold text-slate-800 text-[11px]">
            {tool.tool}
          </span>
          {isSuccess ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-medium">
              <CheckCircle2 className="w-2.5 h-2.5" /> Executed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full font-medium">
              <AlertTriangle className="w-2.5 h-2.5" /> Failed
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-slate-400">
          {notice && (
            <span className="text-[9px] text-amber-700 bg-amber-50/80 px-1.5 py-0.5 rounded font-mono hidden sm:inline">
              Mock Adapter
            </span>
          )}
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </div>
      </div>

      {expanded && (
        <div className="p-3 border-t border-slate-100 bg-slate-50/80 space-y-2 text-[11px]">
          {tool.parameters && Object.keys(tool.parameters).length > 0 && (
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Arguments</div>
              <pre className="p-2 bg-white rounded-lg border border-slate-200/70 font-mono text-[10px] text-slate-700 overflow-x-auto">
                {JSON.stringify(tool.parameters, null, 2)}
              </pre>
            </div>
          )}

          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 mb-1 flex items-center justify-between">
              <span>Observation Output</span>
              {notice && <span className="text-amber-700 normal-case font-medium">{notice}</span>}
            </div>
            <pre className="p-2 bg-white rounded-lg border border-slate-200/70 font-mono text-[10px] text-slate-700 overflow-x-auto max-h-48">
              {JSON.stringify(tool.result, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
