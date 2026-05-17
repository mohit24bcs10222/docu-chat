# DocuChat

Talk to any document. A **Corrective-RAG** chat app — drop in a PDF or text
file, and ask grounded questions cited straight from the source. Built as a
NotebookLM-style learning project.

```
upload → extract → chunk → embed → store
                                      ↓
query → rewrite → multi-query retrieve → dedupe → judge → generate
```

Stack: **Next.js 16 (App Router)** · **LangChain** · **OpenAI** (embeddings +
chat) · **Qdrant** (vector store) · Tailwind.

---

## Pipeline at a glance

| Stage      | Implementation                                                                |
| ---------- | ----------------------------------------------------------------------------- |
| Ingestion  | `pdf-parse` for PDFs, raw UTF-8 for `.txt` / `.md`                            |
| Chunking   | `RecursiveCharacterTextSplitter` — `chunkSize=1200`, `chunkOverlap=200`       |
| Embedding  | OpenAI `text-embedding-3-small` (1536-dim)                                    |
| Storage    | Qdrant Cloud — one collection per uploaded document (`doc_<id>`)              |
| Retrieval  | Multi-query (cleaned + 2 variants) · cosine similarity · top-`k=6` each       |
| Correction | Dedupe by content prefix · LLM-as-judge drops `irrelevant` chunks             |
| Generation | OpenAI `gpt-4o-mini`, `temperature=0.1`, strict context-only system prompt    |

### Corrective RAG (CRAG)

Retrieval is wrapped in a correction loop so the generator never sees noisy
chunks:

1. **Query rewriter** (`lib/queryRewriter.ts`) — `gpt-4o-mini` cleans typos and
   produces two paraphrase variants with vocabulary closer to the document.
2. **Multi-query retrieval** — top-`k=6` chunks per query, dedupe across.
3. **LLM-as-judge** (`lib/judge.ts`) — every chunk graded `relevant` /
   `ambiguous` / `irrelevant`. Irrelevant chunks are dropped.
4. **Corrective fallback** — if nothing survives, the API replies
   `"I couldn't find that in the document."` instead of hallucinating.
5. **Capped context** — at most 8 chunks make it to the generator.

The UI shows the CRAG telemetry as small chips under each answer: rewritten
query, variant count, and how many chunks the judge kept.

### Why a recursive splitter?

`RecursiveCharacterTextSplitter` walks a hierarchy of separators
(`\n\n` → `\n` → `. ` → `? ` → `! ` → space → empty). Paragraph and sentence
boundaries are preserved whenever possible, so a single chunk rarely splits a
sentence. The 200-character overlap stitches neighbours together — a fact that
straddles a chunk boundary still surfaces in retrieval.

`chunkSize=1200` is a sweet spot: dense enough that each chunk's embedding
stays semantically focused, generous enough that 4 retrieved chunks fit
comfortably in the prompt window with room for the answer.

### Grounding the model

The system prompt is strict and explicit:

- the model may only use the retrieved excerpts
- if the answer isn't there, it must reply: `"I couldn't find that in the document."`
- citations are inline as `[Chunk N · page X]`
- summary requests should produce bullet lists with one citation per bullet

Combined with `temperature=0.1`, this keeps answers from drifting into the
model's parametric knowledge.

---

## Run locally

Prerequisites:

- Node.js 20+
- An OpenAI API key
- A Qdrant instance — easiest with Docker:
  ```bash
  docker run -p 6333:6333 qdrant/qdrant
  ```

Setup:

```bash
npm install
cp .env.example .env.local      # set OPENAI_API_KEY, QDRANT_URL, QDRANT_API_KEY
npm run dev
```

Open <http://localhost:3000>, drop a file in the sidebar, ask away.

---

## Deploy to Vercel

Vercel functions need a publicly-reachable Qdrant — use
[Qdrant Cloud](https://cloud.qdrant.io) (free tier is plenty).

1. Create a Qdrant Cloud cluster; copy the URL + API key.
2. Push this repo to GitHub and import it on Vercel.
3. Add the env vars on the project (Production):
   - `OPENAI_API_KEY`
   - `QDRANT_URL`
   - `QDRANT_API_KEY`
4. Deploy.

`/api/upload` runs on the Node.js runtime with `maxDuration=300` to give larger
PDFs headroom while embeddings are generated.

---

## Project layout

```
app/
  page.tsx               Sidebar + chat UI
  layout.tsx
  globals.css
  api/
    upload/route.ts      POST — extract, chunk, embed, index
    chat/route.ts        POST — retrieve top-k, generate grounded answer
lib/
  rag.ts                 RAG primitives
```

---

## API

### `POST /api/upload`

Multipart form upload. `file` field accepts PDF / TXT / MD up to 8 MB.

```json
{
  "documentId": "a1b2c3d4e5f60718",
  "fileName": "paper.pdf",
  "chunkCount": 142,
  "pages": 38,
  "collectionName": "doc_a1b2c3d4e5f60718"
}
```

### `POST /api/chat`

```json
{
  "documentId": "a1b2c3d4e5f60718",
  "query": "What does the paper say about scaling laws?"
}
```

Returns the grounded answer plus the retrieved chunks:

```json
{
  "answer": "The paper argues …[Chunk 2 · page 14]…",
  "sources": [
    {
      "index": 1,
      "source": "paper.pdf",
      "page": 14,
      "chunkIndex": 23,
      "preview": "Performance scales as a power law in compute, data, and parameters…"
    }
  ]
}
```
