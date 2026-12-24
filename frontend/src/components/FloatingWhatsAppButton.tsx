import React from 'react';
import { motion } from 'motion/react';
import { MessageCircle } from 'lucide-react';
import { CHOREO_EASE } from './ScrollReveal';

const WHATSAPP_PREFILL_URL = `https://wa.me/919597683160?text=${encodeURIComponent(
  "Hi GUNA Rent A Car, I'm looking for a self-drive car in Trichy.",
)}`;

/**
 * Sticky floating WhatsApp quick-chat button anchored bottom-left,
 * opposite FloatingAiAssistant (bottom-right) so they never overlap on mobile or desktop.
 */
export function FloatingWhatsAppButton() {
  return (
    <motion.a
      href={WHATSAPP_PREFILL_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with GUNA Rent A Car on WhatsApp"
      initial={{ opacity: 0, y: 12, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, delay: 0.5, ease: CHOREO_EASE }}
      whileHover={{ y: -2, scale: 1.03 }}
      whileTap={{ scale: 0.96 }}
      className="fixed bottom-4 left-4 sm:bottom-5 sm:left-5 z-40 group inline-flex items-center justify-center gap-2.5 h-12 w-12 p-0 sm:h-auto sm:w-auto sm:px-4 sm:py-2.5 rounded-full bg-[#0E130F]/95 border border-[#25D366]/45 hover:border-[#25D366] text-[#FAF7F2] shadow-[0_10px_30px_-8px_rgba(37,211,102,0.45),0_4px_14px_rgba(0,0,0,0.65)] backdrop-blur-md transition-colors"
    >
      <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-[#25D366] text-[#052611] shrink-0">
        <MessageCircle className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
      </span>
      <span className="hidden sm:inline text-xs font-semibold tracking-wide text-[#FAF7F2] whitespace-nowrap">
        WhatsApp
      </span>
    </motion.a>
  );
}
