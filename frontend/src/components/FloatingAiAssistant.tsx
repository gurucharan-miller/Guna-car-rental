import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
import { CHOREO_EASE, useIsDesktop } from './ScrollReveal';

interface SavedEnquiryCardData {
  referenceCode: string;
  vehicleLabel: string;
  packageSummary: string;
  estimatedTotal: number;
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
  const [launcherReady, setLauncherReady] = useState(false);

  const isDesktop = useIsDesktop();
  const prefersReducedMotion = useReducedMotion();

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Mobile-safe delayed reveal so launcher never overlaps Hero bottom strip at 390px
  useEffect(() => {
    if (isOpen || prefersReducedMotion) {
      setLauncherReady(true);
      return;
    }

    let rafPending = false;
    const evaluateScroll = () => {
      rafPending = false;
      const threshold = isDesktop ? 120 : 180;
      if (window.scrollY > threshold) {
        setLauncherReady(true);
      } else if (!isDesktop) {
        setLauncherReady(false);
      }
    };

    const onScroll = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(evaluateScroll);
    };

    evaluateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    let desktopTimer: number | undefined;
    if (isDesktop) {
      desktopTimer = window.setTimeout(() => setLauncherReady(true), 1150);
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (desktopTimer !== undefined) window.clearTimeout(desktopTimer);
    };
  }, [isDesktop, isOpen, prefersReducedMotion]);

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

      const res = await fetch(apiUrl('/api/chat'), {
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
            `Could not reach GUNA AI right now. You can call Vijay directly at ${BUSINESS_INFO.phones.join(' / ')}.`,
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
        `Network error while contacting GUNA AI. Please try again or call ${BUSINESS_INFO.phones.join(' / ')}.`,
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

  const showLauncher = isOpen || launcherReady;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.24, ease: CHOREO_EASE }}
            className="mb-3 w-[calc(100vw-2rem)] sm:w-[390px] h-[540px] max-h-[75svh] sm:max-h-[78vh] obsidian-bento-glow rounded-3xl flex flex-col overflow-hidden"
            role="dialog"
            aria-label="GUNA Self Drive AI Availability Assistant"
          >
            {/* Header */}
            <div className="px-4 py-3.5 bg-[#140E0A]/92 border-b border-[#FF8A2B]/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#FF9D42] via-[#F26B1D] to-[#C94808] flex items-center justify-center shrink-0 shadow-[0_6px_18px_-4px_rgba(242,107,29,0.75)]">
                  <Bot className="w-4.5 h-4.5 text-white" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#FAF7F2] truncate">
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
                  className="p-1.5 text-[#A89E96] hover:text-[#FAF7F2] rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close AI chat"
                  className="p-1.5 text-[#A89E96] hover:text-[#FAF7F2] rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 text-sm bg-[#0A0806]/85"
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
                        ? 'bg-gradient-to-r from-[#F26B1D] to-[#C94808] text-white rounded-br-sm shadow-[0_8px_20px_-6px_rgba(242,107,29,0.65)]'
                        : 'bg-[#16100C] text-[#FAF7F2] border border-[#FF8A2B]/20 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {msg.savedEnquiry && (
                    <div className="mt-2 w-[92%] bg-emerald-950/60 border border-emerald-400/35 rounded-2xl p-3 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Auto-Enquiry Saved · {msg.savedEnquiry.referenceCode}</span>
                      </div>
                      <p className="text-[#FAF7F2] font-semibold">
                        {msg.savedEnquiry.vehicleLabel} ({msg.savedEnquiry.packageSummary})
                      </p>
                      <p className="text-[#D6CBC0] tabular-nums">
                        Rent:{' '}
                        <strong className="text-[#FFB86C]">
                          {formatINR(msg.savedEnquiry.estimatedTotal)}
                        </strong>{' '}
                        (Pay at Pickup) · {msg.savedEnquiry.includedKm} km
                      </p>
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        {onGoToBooking && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              onGoToBooking();
                            }}
                            className="btn-amber-pill px-3 py-1 text-[11px] font-semibold cursor-pointer"
                          >
                            Complete Booking
                          </button>
                        )}
                        <a
                          href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                          className="btn-obsidian-pill inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold"
                        >
                          <PhoneCall className="w-3 h-3 text-[#FF8A2B]" aria-hidden="true" />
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
                      className="px-3 py-1.5 text-xs text-[#FFD1A1] bg-[#FF8A2B]/14 hover:bg-[#FF8A2B]/24 border border-[#FF8A2B]/32 rounded-full text-left transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-[#A89E96] bg-[#16100C] border border-[#FF8A2B]/20 rounded-xl px-3 py-2 w-fit">
                  <Loader2 className="w-3.5 h-3.5 text-[#FF8A2B] animate-spin" aria-hidden="true" />
                  <span>Checking live fleet availability...</span>
                </div>
              )}

              {errorText && (
                <div
                  role="alert"
                  className="text-xs text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded-2xl px-3 py-2.5 space-y-1.5"
                >
                  <p>{errorText}</p>
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#FFB86C] hover:underline"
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
              className="p-3 bg-[#140E0A]/92 border-t border-[#FF8A2B]/18 flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask availability, rates, or book..."
                maxLength={500}
                disabled={sending}
                className="obsidian-input flex-1 h-10 px-3.5 text-xs sm:text-sm rounded-full"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="btn-amber-pill w-11 h-11 sm:w-10 sm:h-10 inline-flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button — scroll-aware entrance + subtle GPU pulse ring */}
      <AnimatePresence>
        {showLauncher && (
          <motion.div
            key="guna-ai-launcher"
            initial={{ opacity: 0, y: 16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.92 }}
            transition={{ duration: 0.42, ease: CHOREO_EASE }}
            className="relative"
          >
            {!isOpen && !prefersReducedMotion && (
              <span
                aria-hidden="true"
                className="ai-pulse-ring pointer-events-none absolute inset-0 rounded-full border border-[#FF9D42]/65"
              />
            )}
            <motion.button
              whileHover={isDesktop ? { scale: 1.03 } : undefined}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              aria-label={isOpen ? 'Close GUNA AI assistant' : 'Open GUNA AI availability assistant'}
              className="relative btn-amber-pill inline-flex items-center justify-center gap-2.5 h-12 w-12 p-0 sm:h-auto sm:w-auto sm:px-5 sm:py-3 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {isOpen ? (
                <X className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              ) : (
                <MessageSquare className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline whitespace-nowrap">
                {isOpen ? 'Close Chat' : 'Ask AI · Live Availability'}
              </span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
