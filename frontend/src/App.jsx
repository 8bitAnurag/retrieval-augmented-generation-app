import { useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  FileText,
  Send,
  Settings2,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';

const DEFAULT_API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const SAMPLE_DOC_NAME = 'rag-architecture-notes.txt';
const SAMPLE_DOC_TEXT = `Spring AI Retrieval-Augmented Generation (RAG) Architecture

1. Document Ingestion Pipeline:
Uploaded documents (PDF, DOCX, TXT) are parsed using Apache Tika (TikaDocumentReader) and segmented using TokenTextSplitter with a target chunk size of 300 tokens and minimum chunk length of 100 tokens. Each chunk preserves its source filename in metadata so queries can be scoped to a single uploaded document.

2. Vector Storage & Retrieval:
Text chunks are embedded into 3072-dimensional vectors and stored in PostgreSQL with the pgvector extension using an HNSW index (spring.ai.vectorstore.pgvector.index-type=HNSW). During chat, SearchRequest retrieves the top 4 semantically matching chunks filtered by metadata expression: source == '<filename>'.

3. Local LLM Inference:
ChatService injects the retrieved document context into the prompt and queries Ollama running llama3.2 locally at http://localhost:11434, keeping document data private and grounded.`;

function splitChunks(text, chunkWords = 55) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks = [];
  for (let i = 0; i < words.length; i += chunkWords) {
    chunks.push(words.slice(i, i + chunkWords).join(' '));
  }
  return chunks;
}

function searchDemoChunks(chunks, query) {
  const terms = query
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2);
  const scored = chunks.map((chunk, idx) => {
    const lower = chunk.toLowerCase();
    const score = terms.reduce((acc, term) => acc + (lower.includes(term) ? 1 : 0), 0);
    return { chunk, idx, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 2).filter((s) => s.score > 0).length > 0
    ? scored.slice(0, 2)
    : scored.slice(0, 2);
}

export default function App() {
  const [apiBase, setApiBase] = useState(DEFAULT_API_BASE);
  const [showSettings, setShowSettings] = useState(false);

  const [selectedFile, setSelectedFile] = useState(null);
  const [activeFileName, setActiveFileName] = useState('');
  const [ingestStatus, setIngestStatus] = useState('');
  const [uploading, setUploading] = useState(false);

  const [demoMode, setDemoMode] = useState(false);
  const [demoChunks, setDemoChunks] = useState([]);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Upload a PDF or document above to ingest it into pgvector, then ask questions grounded in its content.',
    },
  ]);

  const fileInputRef = useRef(null);

  const apiUrl = (path) => (apiBase ? `${apiBase.replace(/\/+$/, '')}${path}` : path);

  const loadSampleDemo = () => {
    const chunks = splitChunks(SAMPLE_DOC_TEXT);
    setDemoMode(true);
    setDemoChunks(chunks);
    setActiveFileName(SAMPLE_DOC_NAME);
    setIngestStatus(
      `Demo mode active — loaded "${SAMPLE_DOC_NAME}" (${chunks.length} chunks). Connect your local Spring Boot + Ollama backend for full PDF & llama3.2 inference.`
    );
  };

  const handleUpload = async (fileToUpload) => {
    const file = fileToUpload || selectedFile;
    if (!file) return;

    setUploading(true);
    setIngestStatus('');

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(apiUrl('/api/docs/ingest'), {
        method: 'POST',
        body: formData,
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(text || `Upload failed (${res.status})`);
      }
      setDemoMode(false);
      setActiveFileName(file.name);
      setIngestStatus(text || `Processed ${file.name}`);
    } catch (err) {
      // If text-readable file and backend is offline, allow lightweight client preview
      if (file.type.startsWith('text/') || /\.(txt|md|json|csv)$/i.test(file.name)) {
        const content = await file.text();
        const chunks = splitChunks(content);
        setDemoMode(true);
        setDemoChunks(chunks);
        setActiveFileName(file.name);
        setIngestStatus(
          `Spring Boot backend unreachable — switched to client demo preview for "${file.name}" (${chunks.length} chunks).`
        );
      } else {
        setIngestStatus(
          `Backend unreachable (${err.message || 'network error'}). Run the Spring Boot + Docker backend locally, or click "Try Sample Doc" for an offline preview.`
        );
      }
    } finally {
      setUploading(false);
    }
  };

  const handleAsk = async (e, overridePrompt) => {
    if (e) e.preventDefault();
    const prompt = (overridePrompt ?? question).trim();
    if (!prompt || asking) return;

    setMessages((prev) => [...prev, { role: 'user', text: prompt }]);
    if (!overridePrompt) setQuestion('');
    setAsking(true);

    try {
      if (demoMode && demoChunks.length > 0) {
        const matches = searchDemoChunks(demoChunks, prompt);
        const answer = matches.length
          ? `[Demo Retrieval — ${activeFileName}]\n\n${matches.map((m) => `• ${m.chunk}`).join('\n\n')}`
          : 'No matching sections found in the sample document.';
        setMessages((prev) => [...prev, { role: 'assistant', text: answer }]);
        return;
      }

      const params = new URLSearchParams({ message: prompt });
      if (activeFileName) params.set('file', activeFileName);

      const res = await fetch(apiUrl(`/api/chat?${params.toString()}`));
      const text = await res.text();
      if (!res.ok) {
        throw new Error(text || `Chat failed (${res.status})`);
      }

      setMessages((prev) => [...prev, { role: 'assistant', text }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Could not reach /api/chat (${err.message || 'backend offline'}). Start Spring Boot + Ollama + pgvector locally, or click "Try Sample Doc" above.`,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-[#0a0a0a]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <h1 className="font-serif-display text-2xl tracking-tight text-white">
              RAG PDF Chat
            </h1>
            <span className="font-mono-tech hidden rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-400 sm:inline-flex">
              Spring AI · Ollama · pgvector
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadSampleDemo}
              className="font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:border-zinc-700 hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Try Sample Doc</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              title="Backend URL settings"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 transition-colors hover:border-zinc-700 hover:text-white"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="border-t border-zinc-800 bg-zinc-950 px-5 py-3">
            <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
              <label className="font-mono-tech text-xs text-zinc-400">Backend URL:</label>
              <input
                type="text"
                value={apiBase}
                onChange={(e) => setApiBase(e.target.value)}
                placeholder="Leave blank for /api proxy (http://localhost:8080)"
                className="font-mono-tech flex-1 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {/* Upload Card */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-medium text-white">Document Ingestion</h2>
                <p className="font-mono-tech text-[11px] text-zinc-400">
                  {activeFileName
                    ? `Active context: ${activeFileName}`
                    : 'POST /api/docs/ingest · Apache Tika + 300-token chunks'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md,.doc,.docx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setSelectedFile(f);
                    handleUpload(f);
                  }
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-medium text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? 'Ingesting...' : 'Upload PDF / Doc'}</span>
              </button>
            </div>
          </div>

          {ingestStatus && (
            <div className="font-mono-tech mt-3 flex items-start gap-2 rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-xs text-zinc-300">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{ingestStatus}</span>
            </div>
          )}
        </section>

        {/* Chat Area */}
        <section className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40">
          <div className="max-h-[420px] min-h-[300px] space-y-4 overflow-y-auto p-5">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-3 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-emerald-400">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-white text-zinc-950'
                      : 'border border-zinc-800 bg-zinc-950 text-zinc-200'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.role === 'user' && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-300">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
            ))}

            {asking && (
              <div className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-emerald-400">
                  <Bot className="h-3.5 w-3.5" />
                </div>
                <div className="font-mono-tech rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs text-zinc-400">
                  Retrieving chunks &amp; generating answer...
                </div>
              </div>
            )}
          </div>

          {/* Quick prompts + Input */}
          <div className="border-t border-zinc-800 bg-zinc-950/70 p-3">
            {activeFileName && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {['Summarize this document', 'How are vectors stored?', 'What LLM model is used?'].map(
                  (chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleAsk(null, chip)}
                      className="font-mono-tech cursor-pointer rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-400 transition-colors hover:border-zinc-700 hover:text-white"
                    >
                      {chip}
                    </button>
                  )
                )}
              </div>
            )}

            <form onSubmit={handleAsk} className="flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question about your uploaded document..."
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Ask</span>
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
