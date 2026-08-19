import { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, User, ChevronDown, ChevronUp, Loader2, History, Plus, Trash2, MessageSquare } from 'lucide-react';
import { genaiApi, ChatMessage, SourceChunk, ConversationSummary } from '../../../services/genaiApi';
import { useNavigate } from 'react-router-dom';

function ArtifactMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dimensions = size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-7 h-7' : 'w-9 h-9';
  const iconSize = size === 'lg' ? 20 : size === 'sm' ? 11 : 14;
  return (
    <div className={`relative ${dimensions} flex-shrink-0`} aria-label="Artifact AI">
      <div className="absolute inset-[2px] rotate-6 rounded-[28%] bg-gradient-to-br from-cyan-400/30 via-blue-500/30 to-violet-500/40 blur-[1px]" />
      <div className="absolute inset-0 -rotate-6 rounded-[30%] border border-cyan-400/30 bg-gradient-to-br from-gray-800 via-blue-950 to-violet-950 shadow-[0_0_22px_rgba(59,130,246,0.18)]" />
      <div className="absolute inset-0 flex items-center justify-center">
        <Sparkles size={iconSize} className="text-cyan-300" strokeWidth={1.8} />
      </div>
      <span className="absolute right-0 top-0 h-1.5 w-1.5 rounded-full bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.9)]" />
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SourcesList({ sources }: { sources: SourceChunk[] }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (sources.length === 0) return null;
  return (
    <div className="mt-2 border border-gray-800 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-[10px] text-gray-500 hover:bg-gray-800/60 transition-colors"
      >
        <span>{sources.length} source{sources.length > 1 ? 's' : ''}</span>
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>
      {open && (
        <div className="divide-y divide-gray-800">
          {sources.map((s, i) => (
            <button key={i} onClick={() => s.document_id && navigate(`/genai/knowledge-base/${s.document_id}${s.chunk_id ? `?chunk=${encodeURIComponent(s.chunk_id)}` : ''}`)} className="block w-full bg-gray-950 px-3 py-2 text-left hover:bg-gray-900">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-mono text-blue-400">{s.filename}</span>
                <span className="text-[9px] text-gray-600">score: {s.score.toFixed(2)}</span>
              </div>
              <p className="text-[10px] text-gray-500 leading-relaxed line-clamp-3">{s.text}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceChunk[];
  model?: string;
  error?: boolean;
  metadata?: string;
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function ChatTab() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string>();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string>();
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const streamRef = useRef<AbortController>();

  useEffect(() => () => streamRef.current?.abort(), []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const refreshConversations = async () => {
    try {
      const result = await genaiApi.listConversations();
      setConversations(result.conversations);
    } catch {
      // Chat remains usable when history storage is temporarily unavailable.
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    refreshConversations();
  }, []);

  const startNewConversation = () => {
    setConversationId(undefined);
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  const openConversation = async (id: string) => {
    if (openingId || loading) return;
    setOpeningId(id);
    try {
      const conversation = await genaiApi.getConversation(id);
      setConversationId(conversation.conversation_id);
      setMessages(conversation.messages.map(message => ({
        role: message.role,
        content: message.content,
        sources: message.sources,
        model: message.model ?? undefined,
      })));
    } finally {
      setOpeningId(undefined);
    }
  };

  const deleteConversation = async (id: string) => {
    await genaiApi.deleteConversation(id);
    setConversations(previous => previous.filter(item => item.conversation_id !== id));
    if (conversationId === id) startNewConversation();
  };

  const send = async () => {
    const question = input.trim();
    if (!question || loading) return;

    const userMessage: Message = { role: 'user', content: question };
    const history: Message[] = [...messages, userMessage];
    setMessages(history);
    setInput('');
    setLoading(true);

    const assistantIndex = history.length;
    setMessages(prev => [...prev, { role: 'assistant', content: '' }]);
    const controller = new AbortController();
    streamRef.current = controller;
    try {
      const apiMessages: ChatMessage[] = history.filter(message => !message.error).map(message => ({ role: message.role, content: message.content }));
      await genaiApi.chatStream(apiMessages, event => {
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'complete' && event.conversation_id) setConversationId(event.conversation_id);
        setMessages(prev => prev.map((message, index) => {
          if (index !== assistantIndex) return message;
          if (event.type === 'token') return { ...message, content: message.content + event.content };
          const usage = [event.input_tokens != null ? `${event.input_tokens} in` : '', event.output_tokens != null ? `${event.output_tokens} out` : ''].filter(Boolean).join(' · ');
          const latency = event.latency != null ? `${event.latency.toFixed(2)}s` : '';
          const cost = event.estimated_cost != null ? `~$${event.estimated_cost.toFixed(6)}` : '';
          const request = event.request_id ? `request ${event.request_id.slice(0,8)}` : '';
          return { ...message, sources: event.sources, model: event.model, metadata: [usage, latency, cost, request].filter(Boolean).join(' · ') };
        }));
      }, controller.signal, 5, conversationId);
      await refreshConversations();
    } catch (error) {
      if (controller.signal.aborted) return;
      const detail = error instanceof Error ? error.message : 'The AI service failed to respond.';
      setMessages(prev => prev.map((message, index) => index === assistantIndex ? { ...message, content: detail, error: true } : message));
    } finally {
      streamRef.current = undefined;
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-64 flex-shrink-0 flex-col border-r border-gray-800 bg-gray-950/50 md:flex">
        <div className="flex items-center justify-between border-b border-gray-800 px-4 py-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-gray-400">
            <History size={14} /> Conversations
          </div>
          <button onClick={startNewConversation} className="rounded-lg border border-gray-700 p-1.5 text-gray-500 transition-colors hover:border-cyan-500/40 hover:text-cyan-400" title="New conversation">
            <Plus size={14} />
          </button>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {historyLoading && <div className="flex justify-center py-8"><Loader2 size={15} className="animate-spin text-gray-600" /></div>}
          {!historyLoading && conversations.length === 0 && <p className="px-3 py-8 text-center text-[11px] text-gray-600">Your conversations will appear here.</p>}
          {conversations.map(conversation => (
            <div key={conversation.conversation_id} className={`group flex items-center rounded-lg border transition-colors ${conversationId === conversation.conversation_id ? 'border-cyan-500/30 bg-cyan-500/10' : 'border-transparent hover:bg-gray-900'}`}>
              <button onClick={() => openConversation(conversation.conversation_id)} className="min-w-0 flex-1 px-3 py-2.5 text-left">
                <div className="flex items-center gap-2">
                  {openingId === conversation.conversation_id ? <Loader2 size={12} className="animate-spin text-cyan-400" /> : <MessageSquare size={12} className="flex-shrink-0 text-gray-600" />}
                  <p className="truncate text-xs text-gray-300">{conversation.title}</p>
                </div>
                <p className="mt-1 pl-5 text-[9px] text-gray-600">{conversation.message_count} messages · {new Date(conversation.updated_at).toLocaleDateString()}</p>
              </button>
              <button onClick={() => deleteConversation(conversation.conversation_id)} className="mr-2 rounded p-1 text-gray-700 opacity-0 transition-all hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100" title="Delete conversation">
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-800 flex-shrink-0">
        <ArtifactMark />
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-gray-100">Artifact</h1>
            <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-cyan-400">AI</span>
          </div>
          <p className="text-xs text-gray-500">Understand knowledge now · take actions and run workflows next</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16">
            <div className="mb-4"><ArtifactMark size="lg" /></div>
            <p className="text-sm font-medium text-gray-300 mb-1">Ask Artifact</p>
            <p className="text-xs text-gray-500 max-w-xs">
              Ask anything about your uploaded documents. Upload files in the Documents tab first.
            </p>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="mt-0.5"><ArtifactMark size="sm" /></div>
            )}

            <div className={`max-w-[75%] ${msg.role === 'user' ? 'order-first' : ''}`}>
              <div
                className={`rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-600/20 border border-blue-500/30 text-blue-100 ml-auto'
                    : msg.error
                    ? 'bg-rose-600/10 border border-rose-500/30 text-rose-300'
                    : 'bg-gray-800/60 border border-gray-700 text-gray-200'
                }`}
              >
                {msg.content || (loading && i === messages.length - 1 ? <Loader2 size={14} className="animate-spin text-gray-400" /> : null)}
              </div>
              {msg.sources && <SourcesList sources={msg.sources} />}
              {(msg.model || msg.metadata) && (
                <p className="text-[9px] text-gray-600 mt-1 pl-1">{[msg.model, msg.metadata].filter(Boolean).join(' · ')}</p>
              )}
            </div>

            {msg.role === 'user' && (
              <div className="w-7 h-7 rounded-full bg-gray-700 border border-gray-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                <User size={13} className="text-gray-300" />
              </div>
            )}
          </div>
        ))}

        {loading && messages[messages.length - 1]?.role !== 'assistant' && (
          <div className="flex gap-3 justify-start">
            <ArtifactMark size="sm" />
            <div className="bg-gray-800/60 border border-gray-700 rounded-xl px-4 py-2.5">
              <Loader2 size={14} className="text-gray-400 animate-spin" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-800 px-6 py-4 flex-shrink-0">
        <div className="flex items-end gap-3">
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="Ask about your documents... (Enter to send, Shift+Enter for newline)"
            className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-200 placeholder-gray-600 resize-none focus:outline-none focus:border-blue-500/50 transition-colors"
            style={{ minHeight: '42px', maxHeight: '120px' }}
          />
          <button
            onClick={send}
            disabled={!input.trim() || loading}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex-shrink-0"
          >
            <Send size={15} className="text-white" />
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
