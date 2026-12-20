import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { loadSession } from '../auth/session';

// Production uses the dashboard's fixed Vercel rewrite to avoid cross-origin preflight.
const endpoint = import.meta.env.DEV ? (import.meta.env.VITE_CHAT_URL || 'http://localhost:8090') : window.location.origin;
const labels = { get_business_summary: 'Business report', find_sales: 'Sales', find_purchases: 'Purchases', rank_buyers: 'Buyer ranking · Sales' };

async function ask(question, messages, token) {
  if (!endpoint) throw new Error('The shop AI service URL has not been configured.');
  if (!token) throw new Error('Please sign in again.');
  const history = messages.slice(-12).map(({ role, content }) => ({ role, content: content.slice(0, 1000) }));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 160000);
  try {
    const res = await fetch(endpoint.replace(/\/$/, '') + '/api/chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.answer) throw new Error(data.message || 'Shop AI is unavailable. Please retry.');
    const sources = (data.sources || []).map(s => s.tool === 'read_records'
      ? 'Database · ' + s.table.replace(/_/g, ' ') + ' · Page ' + (s.page + 1)
      : labels[s.tool] + ' · ' + s.from + ' – ' + s.to);
    return { role: 'assistant', content: data.answer, blocks: data.blocks, source: [...new Set(sources)].join('\n') || 'No shop report used' };
  } finally {
    clearTimeout(timer);
  }
}

const prompts = ['What were sales today?', 'Show purchases this month', 'Compare profit this month and last month'];

export default function ShopChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const scroll = useRef(null);

  async function send(text) {
    const question = text.trim();
    if (!question || pending) return;
    setPending(question);
    setError('');
    setDraft('');
    try {
      const answer = await ask(question, messages, loadSession()?.token);
      setMessages([...messages.slice(-38), { role: 'user', content: question }, answer]);
    } catch (err) {
      setError(err.name === 'AbortError' ? 'Request timed out. Please retry.' : err.message);
      setDraft(question);
    } finally {
      setPending('');
    }
  }

  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [open, messages, pending]);

  if (!open) return (
    <button onClick={() => setOpen(true)} className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-3 font-semibold text-white shadow-lg hover:bg-indigo-700 print:hidden">
      <MessageCircle size={20} /> Shop AI
    </button>
  );

  return (
    <section aria-label="Shop AI" onKeyDown={e => e.key === 'Escape' && setOpen(false)}
      className="fixed bottom-3 right-3 z-40 flex h-[min(560px,calc(100dvh-24px))] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border bg-white text-sm text-slate-800 shadow-2xl print:hidden">
      <header className="flex items-center justify-between bg-indigo-700 px-4 py-3 text-white">
        <strong>Shop AI</strong>
        <button aria-label="Close chat" onClick={() => setOpen(false)}><X /></button>
      </header>
      <div ref={scroll} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
        {!messages.length && !pending && <>
          <p>Ask about your sales, purchases or profit.</p>
          {prompts.map(p => <button key={p} onClick={() => send(p)} className="block rounded-xl border bg-white p-3 text-left text-indigo-700 hover:border-indigo-400">{p}</button>)}
        </>}
        {messages.map((m, i) => <div key={i} className={'w-fit max-w-[92%] whitespace-pre-wrap break-words rounded-xl p-3 ' + (m.role === 'user' ? 'ml-auto bg-indigo-600 text-white' : 'border bg-white')}>
          {m.blocks?.length ? <div className="space-y-3 [overflow-wrap:anywhere]">
            {m.blocks.map((block, j) => block.fields ? (
              <article key={j} className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
                <h4 className="flex items-start gap-2 font-semibold text-indigo-950">
                  {block.rank && <span className="rounded-md bg-indigo-600 px-2 text-xs leading-6 text-white">#{block.rank}</span>}
                  <span className="min-w-0">{block.title}</span>
                </h4>
                <dl className="mt-2 divide-y divide-indigo-100">
                  {block.fields.map(([label, value], k) => (
                    <div key={k} className="grid grid-cols-[36%_1fr] gap-2 py-1.5">
                      <dt className="text-xs leading-5 text-slate-500">{label}</dt>
                      <dd className={'min-w-0 text-right tabular-nums ' + (value.includes('₹') ? 'font-bold text-indigo-700' : 'font-medium')}>{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ) : <p key={j} className={j === 0 && m.blocks.length > 1 ? 'font-semibold' : ''}>{block.text}</p>)}
          </div> : m.content}
          {m.source && <small className="mt-2 block border-t pt-2 text-slate-500">{m.source}</small>}
        </div>)}
        {pending && <><p className="break-words text-right">{pending}</p><p>Checking…</p></>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </div>
      <form className="flex gap-2 border-t p-3" onSubmit={e => { e.preventDefault(); send(draft); }}>
        <input autoFocus aria-label="Question" className="min-w-0 flex-1 rounded-lg border p-2" placeholder="Ask about your shop…" maxLength={2000} value={draft} onChange={e => setDraft(e.target.value)} readOnly={!!pending} />
        <button aria-label="Send" disabled={!!pending || !draft.trim()} className="rounded-lg bg-indigo-600 p-3 text-white disabled:opacity-50"><Send size={18} /></button>
      </form>
    </section>
  );
}
