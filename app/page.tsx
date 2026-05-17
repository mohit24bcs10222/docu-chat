"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

type Source = {
  index: number;
  source: string | null;
  page: number | null;
  chunkIndex: number | null;
  preview: string;
};

type RagMeta = {
  originalQuery: string;
  rewrittenQuery: string;
  variants: string[];
  retrieved: number;
  kept: number;
  dropped: number;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  rag?: RagMeta;
};

type DocumentInfo = {
  documentId: string;
  fileName: string;
  chunkCount: number;
  pages: number | null;
  sizeKB: number | null;
};

const SUGGESTIONS = [
  "Summarise this document in five bullet points.",
  "What are the key claims and the evidence behind them?",
  "What questions does this document leave unanswered?",
];

export default function Home() {
  const [doc, setDoc] = useState<DocumentInfo | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [asking, setAsking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadError(null);
    setMessages([]);
    setDoc(null);

    const fd = new FormData();
    fd.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setDoc({ ...data, sizeKB: Math.round(file.size / 102.4) / 10 });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function ask(query: string) {
    if (!query.trim() || !doc || asking) return;
    const userMsg: Message = { role: "user", content: query };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setAsking(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: doc.documentId, query }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Chat failed");
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: data.answer,
          sources: data.sources,
          rag: data.rag,
        },
      ]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content:
            "Error: " + (err instanceof Error ? err.message : "request failed"),
        },
      ]);
    } finally {
      setAsking(false);
    }
  }

  function reset() {
    setDoc(null);
    setMessages([]);
    setUploadError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <main className="min-h-screen text-ink">
      <div className="max-w-6xl mx-auto px-6 py-10 grid gap-8 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-6 lg:sticky lg:top-10 self-start">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-7 h-7 rounded-md bg-accent text-cream grid place-items-center font-bold text-sm">
                D
              </div>
              <span className="serif text-2xl font-semibold">DocuChat</span>
            </div>
            <p className="text-sm text-muted">
              Upload a document. Ask grounded questions. Get cited answers.
            </p>
          </div>

          {!doc ? (
            <form
              onSubmit={handleUpload}
              className="rounded-2xl border border-line bg-paper p-5 space-y-3"
            >
              <label className="text-xs uppercase tracking-wider text-muted font-medium">
                Step 1 · Upload
              </label>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                required
                className="block w-full text-sm text-ink file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-accent file:text-cream file:font-medium hover:file:bg-accent/90 file:cursor-pointer"
              />
              <button
                type="submit"
                disabled={uploading}
                className="w-full bg-ink text-cream font-medium px-4 py-2.5 rounded-md hover:bg-ink/85 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                {uploading ? "Indexing…" : "Upload & index"}
              </button>
              {uploadError && (
                <p className="text-xs text-red-700">{uploadError}</p>
              )}
              <p className="text-[11px] text-muted leading-relaxed pt-1">
                PDF or plain text up to 8 MB. Files are chunked with a recursive
                splitter (1200 / 200) and embedded with text-embedding-3-small.
              </p>
            </form>
          ) : (
            <div className="rounded-2xl border border-line bg-paper p-5 space-y-3">
              <div className="text-xs uppercase tracking-wider text-muted font-medium">
                Loaded document
              </div>
              <div className="serif text-base font-semibold break-words">
                {doc.fileName}
              </div>
              <dl className="text-xs space-y-1 text-muted">
                <div className="flex justify-between">
                  <dt>Chunks</dt>
                  <dd className="text-ink font-medium">{doc.chunkCount}</dd>
                </div>
                {doc.pages != null && (
                  <div className="flex justify-between">
                    <dt>Pages</dt>
                    <dd className="text-ink font-medium">{doc.pages}</dd>
                  </div>
                )}
                {doc.sizeKB != null && (
                  <div className="flex justify-between">
                    <dt>Size</dt>
                    <dd className="text-ink font-medium">{doc.sizeKB} KB</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt>Doc ID</dt>
                  <dd className="font-mono text-[10px] text-ink">
                    {doc.documentId.slice(0, 10)}…
                  </dd>
                </div>
              </dl>
              <button
                onClick={reset}
                className="w-full mt-2 text-xs border border-line bg-cream px-3 py-2 rounded-md hover:bg-sand"
              >
                Load a different document
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-line bg-cream p-5 text-xs text-muted leading-relaxed">
            <div className="text-ink font-medium mb-2">How it works</div>
            <ol className="list-decimal pl-4 space-y-1">
              <li>Extract text from the file.</li>
              <li>Chunk it (recursive splitter, 1200 / 200).</li>
              <li>Embed with OpenAI; store in Qdrant.</li>
              <li>Retrieve top-4 chunks for each question.</li>
              <li>Generate a grounded answer with citations.</li>
            </ol>
          </div>
        </aside>

        <section className="rounded-2xl border border-line bg-paper min-h-[80vh] flex flex-col">
          {!doc ? (
            <div className="flex-1 grid place-items-center dot-grid rounded-2xl">
              <div className="text-center max-w-md px-6">
                <h1 className="serif text-3xl font-semibold mb-3">
                  Talk to your document.
                </h1>
                <p className="text-sm text-muted leading-relaxed">
                  Drop a PDF or text file in the panel on the left. Once it&apos;s
                  indexed, ask questions and get answers cited from the source —
                  not from the model&apos;s general knowledge.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 px-6 py-6 space-y-6 overflow-y-auto">
                {messages.length === 0 && (
                  <div>
                    <p className="text-sm text-muted mb-3">
                      Try one of these to get started:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          onClick={() => ask(s)}
                          className="text-xs bg-cream border border-line rounded-full px-3 py-1.5 hover:bg-sand text-ink"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m, i) => (
                  <div key={i} className="space-y-2">
                    <div className="text-[10px] uppercase tracking-wider text-muted font-medium">
                      {m.role === "user" ? "You asked" : "DocuChat"}
                    </div>
                    <div
                      className={
                        m.role === "user"
                          ? "serif text-lg leading-snug text-ink"
                          : "text-[15px] text-ink prose-chat"
                      }
                    >
                      {m.role === "user" ? (
                        m.content
                      ) : (
                        <ReactMarkdown>{m.content}</ReactMarkdown>
                      )}
                    </div>
                    {m.role === "assistant" && m.rag && (
                      <RagBadges rag={m.rag} />
                    )}
                    {m.sources && m.sources.length > 0 && (
                      <details className="text-xs">
                        <summary className="cursor-pointer text-accent hover:text-accent/80 font-medium">
                          Show {m.sources.length} retrieved chunk
                          {m.sources.length === 1 ? "" : "s"}
                        </summary>
                        <ul className="mt-2 space-y-2">
                          {m.sources.map((s) => (
                            <li
                              key={s.index}
                              className="border border-line rounded-md p-3 bg-cream"
                            >
                              <div className="text-muted mb-1 font-medium">
                                Chunk {s.index}
                                {s.page != null && ` · page ${s.page}`}
                                {s.chunkIndex != null && ` · #${s.chunkIndex}`}
                              </div>
                              <div className="text-ink/80 whitespace-pre-wrap leading-relaxed">
                                {s.preview}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                ))}

                {asking && (
                  <div className="text-sm text-muted flex items-center gap-2">
                    <span className="inline-block w-2 h-2 bg-accent rounded-full animate-pulse" />
                    Reading the document…
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(input);
                }}
                className="border-t border-line p-4 flex gap-2 bg-cream rounded-b-2xl"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask anything about this document…"
                  className="flex-1 bg-paper border border-line rounded-md px-3 py-2.5 text-sm focus:outline-none focus:border-accent"
                  disabled={asking}
                />
                <button
                  type="submit"
                  disabled={asking || !input.trim()}
                  className="bg-accent text-cream font-medium px-5 py-2.5 rounded-md hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                >
                  Ask
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      <footer className="text-center text-xs text-muted pb-8">
        DocuChat · Next.js · LangChain · OpenAI · Qdrant · CRAG
      </footer>
    </main>
  );
}

function RagBadges({ rag }: { rag: RagMeta }) {
  const rewritten =
    rag.rewrittenQuery &&
    rag.originalQuery &&
    rag.rewrittenQuery.trim().toLowerCase() !==
      rag.originalQuery.trim().toLowerCase();

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      {rewritten && (
        <span
          className="rounded-full bg-accent/10 border border-accent/30 text-accent px-2.5 py-0.5"
          title={`Original: ${rag.originalQuery}`}
        >
          rewritten → &ldquo;{rag.rewrittenQuery}&rdquo;
        </span>
      )}
      {rag.variants?.length > 0 && (
        <span
          className="rounded-full bg-cream border border-line text-muted px-2.5 py-0.5"
          title={rag.variants.join(" · ")}
        >
          +{rag.variants.length} query variants
        </span>
      )}
      {typeof rag.retrieved === "number" && (
        <span className="rounded-full bg-sand border border-line text-ink px-2.5 py-0.5">
          judge kept {rag.kept}/{rag.retrieved} chunks
        </span>
      )}
    </div>
  );
}
