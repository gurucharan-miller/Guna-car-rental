import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  MessageSquare,
  PhoneCall,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { BUSINESS_INFO } from '../data/fleetPresets';
import { apiUrl } from '../lib/api';
import { formatINR } from '../utils/rental';

interface SavedEnquiryCardData {
  referenceCode: string;
  vehicleLabel: string;
  packageSummary: string;
  estimatedTotal: number;
  platformFeeAmount: number;
  totalPayableOnline: number;
  includedKm: number;
  pickupDateTime: string;
  dropoffDateTime: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  savedEnquiry?: SavedEnquiryCardData;
}

const STARTER_PROMPTS = [
  'Which cars are available right now?',
  'Any 7-seater free today?',
  '24-hr rates & extra km charges?',
  'Book a car enquiry for me',
];

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'model',
  text: 'Hi! I am the GUNA Self Drive AI Assistant. Ask me which cars are available right now (or after a specific time), check 24-hour rates, or share your name, mobile number, and dates so I can save your booking enquiry automatically.',
};

interface FloatingAiAssistantProps {
  onGoToBooking?: () => void;
}

export function FloatingAiAssistant({ onGoToBooking }: FloatingAiAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      });
    }
  }, [messages, isOpen, sending]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 180);
    }
  }, [isOpen]);

  function getLocalDateTimeString(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setErrorText(null);
    setSending(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch(apiUrl('/api/ai/car-assistant'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          currentLocalDateTime: getLocalDateTimeString(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        savedEnquiry?: SavedEnquiryCardData;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        setErrorText(
          data.error ||
            'Could not reach GUNA AI right now. You can call Vijay directly at 95976 83160.',
        );
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply!,
          savedEnquiry: data.savedEnquiry,
        },
      ]);
    } catch {
      setErrorText(
        'Network error while contacting GUNA AI. Please try again or call 95976 83160.',
      );
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleReset() {
    setMessages([WELCOME_MESSAGE]);
    setErrorText(null);
    setInput('');
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[390px] h-[540px] max-h-[78vh] bg-[#111216] border border-white/15 rounded-2xl shadow-[0_28px_80px_-16px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden"
            role="dialog"
            aria-label="GUNA Self Drive AI Availability Assistant"
          >
            {/* Header */}
            <div className="px-4 py-3.5 bg-[#17181e] border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#d9620b] to-[#E5B45F] flex items-center justify-center shrink-0">
                  <Bot className="w-4.5 h-4.5 text-[#090b10]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    GUNA Live Availability Bot
                  </h3>
                  <p className="text-[11px] text-emerald-400 font-medium truncate">
                    Live fleet status · Auto-saves enquiries
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  title="New conversation"
                  aria-label="Start new conversation"
                  className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close AI chat"
                  className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 text-sm"
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap text-[13px] ${
                      msg.role === 'user'
                        ? 'bg-[#E8761A] text-white rounded-br-sm'
                        : 'bg-[#1c1d24] text-zinc-100 border border-white/10 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {msg.savedEnquiry && (
                    <div className="mt-2 w-[92%] bg-emerald-950/60 border border-emerald-400/35 rounded-xl p-3 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Auto-Enquiry Saved · {msg.savedEnquiry.referenceCode}</span>
                      </div>
                      <p className="text-white font-semibold">
                        {msg.savedEnquiry.vehicleLabel} ({msg.savedEnquiry.packageSummary})
                      </p>
                      <p className="text-zinc-300 tabular-nums">
                        Rent:{' '}
                        <strong className="text-[#FACC15]">
                          {formatINR(msg.savedEnquiry.estimatedTotal)}
                        </strong>{' '}
                        · Online with fee: {formatINR(msg.savedEnquiry.totalPayableOnline)} ·{' '}
                        {msg.savedEnquiry.includedKm} km
                      </p>
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        {onGoToBooking && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              onGoToBooking();
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#E8761A] hover:bg-[#d16510] rounded-lg cursor-pointer"
                          >
                            Pay Online Now
                          </button>
                        )}
                        <a
                          href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 bg-white/10 hover:bg-white/15 rounded-lg"
                        >
                          <PhoneCall className="w-3 h-3" aria-hidden="true" />
                          <span>Call Vijay</span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Starter Prompt Chips on initial view */}
              {messages.length === 1 && !sending && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="px-2.5 py-1.5 text-xs text-amber-200 bg-[#E8761A]/15 hover:bg-[#E8761A]/25 border border-[#E8761A]/30 rounded-lg text-left transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-zinc-400 bg-[#1c1d24] border border-white/10 rounded-xl px-3 py-2 w-fit">
                  <Loader2 className="w-3.5 h-3.5 text-[#E8761A] animate-spin" aria-hidden="true" />
                  <span>Checking live fleet availability...</span>
                </div>
              )}

              {errorText && (
                <div
                  role="alert"
                  className="text-xs text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-2.5 space-y-1.5"
                >
                  <p>{errorText}</p>
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#FACC15] hover:underline"
                  >
                    <PhoneCall className="w-3 h-3" aria-hidden="true" />
                    <span>Call {BUSINESS_INFO.phones[0]}</span>
                  </a>
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleFormSubmit}
              className="p-3 bg-[#15161c] border-t border-white/10 flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask availability, rates, or book..."
                maxLength={500}
                disabled={sending}
                className="flex-1 h-10 px-3.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 bg-[#0b0b0d] border border-white/15 rounded-xl focus:outline-none focus:border-[#E8761A]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="w-10 h-10 inline-flex items-center justify-center text-white bg-gradient-to-r from-[#d9620b] to-[#E8761A] hover:brightness-110 disabled:opacity-45 rounded-xl shrink-0 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button */}
      <motion.button
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? 'Close GUNA AI assistant' : 'Open GUNA AI availability assistant'}
        className="inline-flex items-center gap-2.5 px-4 py-3 text-xs sm:text-sm font-bold text-[#090b10] bg-gradient-to-r from-[#F0C97E] via-[#E5B45F] to-[#E8761A] hover:brightness-110 rounded-full shadow-[0_14px_36px_-6px_rgba(232,118,26,0.7)] transition-all cursor-pointer"
      >
        {isOpen ? (
          <X className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span className="whitespace-nowrap">
          {isOpen ? 'Close Chat' : 'Ask AI · Live Availability'}
        </span>
      </motion.button>
    </div>
  );
}
