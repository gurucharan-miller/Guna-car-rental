import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import {
  COMPLIANCE_ROUTES,
  CompliancePolicyBody,
  getComplianceMeta,
  type CompliancePageType,
} from './CompliancePage';

export type PolicyDocumentType = CompliancePageType;

interface PolicyModalProps {
  activePolicy: PolicyDocumentType | null;
  onClose: () => void;
  onOpenFullPage?: (path: string) => void;
}

export function PolicyModal({ activePolicy, onClose, onOpenFullPage }: PolicyModalProps) {
  const meta = activePolicy ? getComplianceMeta(activePolicy) : null;

  return (
    <AnimatePresence>
      {activePolicy && meta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={meta.title}
            className="w-full max-w-2xl max-h-[82vh] bg-[#141418] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 bg-[#1a1a21] border-b border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#E8761A] shrink-0" aria-hidden="true" />
                <h2 className="text-base sm:text-lg font-bold text-white truncate">{meta.title}</h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={COMPLIANCE_ROUTES[activePolicy]}
                  onClick={(e) => {
                    if (
                      onOpenFullPage &&
                      !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
                    ) {
                      e.preventDefault();
                      onClose();
                      onOpenFullPage(COMPLIANCE_ROUTES[activePolicy]);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-[#FDE6B0] bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 rounded-lg transition-colors"
                >
                  <span>Direct Link</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close policy dialog"
                  className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto">
              <CompliancePolicyBody type={activePolicy} />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
