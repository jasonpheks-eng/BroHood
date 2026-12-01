import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

function getCliArgValue(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flag && args[i + 1] && !args[i + 1].startsWith('-')) {
      return args[i + 1];
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

const isDevFlag = process.argv.includes('--dev');
const cliPort = Number(getCliArgValue('--port'));
const envPort = Number(process.env.PORT);
const PORT =
  Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : isDevFlag && envPort === 8080
      ? 3000
      : Number.isFinite(envPort) && envPort > 0
        ? envPort
        : 3000;
const HOST = getCliArgValue('--host') || '0.0.0.0';
const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const MAX_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB
const CHUNK_LIMIT_BYTES = 4 * 1024 * 1024; // 4 MB chunks stay well under Cloud Run's 32 MiB limit

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Clean up abandoned partial uploads older than 2 hours
try {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const entry of fs.readdirSync(UPLOADS_DIR)) {
    if (entry.startsWith('.tmp_')) {
      const full = path.join(UPLOADS_DIR, entry);
      const st = fs.statSync(full);
      if (st.mtimeMs < cutoff) {
        fs.unlinkSync(full);
      }
    }
  }
} catch {
  // Ignore startup cleanup warnings
}

const MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.3gp': 'video/3gpp',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
};

const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-m4v': '.m4v',
  'video/ogg': '.ogv',
  'video/3gpp': '.3gp',
  'video/x-matroska': '.mkv',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'image/avif': '.avif',
  'image/heic': '.heic',
  'image/heif': '.heif',
};

function buildStoredFileName(rawName: string, contentType: string): string {
  const safeBase = path.basename(rawName || 'media').replace(/[^a-zA-Z0-9._-]/g, '_') || 'media';
  const normalizedType = String(contentType || '').split(';')[0].trim().toLowerCase();
  const existingExt = path.extname(safeBase).toLowerCase();
  const inferredExt = existingExt || EXT_BY_MIME[normalizedType] || '';
  const baseWithoutExt = existingExt ? safeBase.slice(0, -existingExt.length) : safeBase;
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${baseWithoutExt}${inferredExt}`;
}

function isSafeUploadId(uploadId: string): boolean {
  return /^[a-zA-Z0-9_-]{6,80}$/.test(uploadId);
}

async function startServer() {
  const app = express();

  // Universal CORS middleware for cross-origin iframes, preview domains, and mobile devices
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, HEAD');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Single-request upload (fast path for files <= 4MB; also works up to 150MB locally)
  app.post(
    '/api/upload-media',
    express.raw({
      type: '*/*',
      limit: '150mb',
    }),
    (req: Request, res: Response) => {
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: 'No media payload received.' });
          return;
        }

        const rawNameHeader = req.headers['x-file-name'];
        const rawName = typeof rawNameHeader === 'string' ? decodeURIComponent(rawNameHeader) : 'media';
        const contentType = String(req.headers['content-type'] || '');
        const fileName = buildStoredFileName(rawName, contentType);

        const targetPath = path.join(UPLOADS_DIR, fileName);
        fs.writeFileSync(targetPath, body);

        res.json({ url: `/uploads/${fileName}` });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Failed to store uploaded media.' });
      }
    }
  );

  // Lightweight health endpoint for admin upload diagnostics
  app.get('/api/upload-media-health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      chunkLimitBytes: CHUNK_LIMIT_BYTES,
    });
  });

  // Resolve an idb:// file name to an existing server upload file if present
  app.get('/api/resolve-idb', (req: Request, res: Response) => {
    try {
      const rawName = String(req.query.name || req.query.key || '').trim();
      if (!rawName) {
        res.status(400).json({ error: 'Missing name or key' });
        return;
      }
      const safeSearch = path.basename(rawName).replace(/^idb:\/\/(vid|img)_\d+_/, '').toLowerCase();
      if (!safeSearch) {
        res.status(404).json({ error: 'No matching file' });
        return;
      }
      const files = fs.readdirSync(UPLOADS_DIR);
      const matched = files.find((f) => !f.startsWith('.tmp_') && f.toLowerCase().includes(safeSearch));
      if (matched) {
        res.json({ url: `/uploads/${matched}` });
        return;
      }
      res.status(404).json({ error: 'Not found on server' });
    } catch {
      res.status(500).json({ error: 'Failed to search uploads' });
    }
  });

  // Server-side Gemini AI garment & color matcher for Community Fits
  app.post(
    '/api/ai/match-garments',
    express.json({ limit: '15mb' }),
    async (req: Request, res: Response) => {
      try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          res.status(503).json({
            error:
              'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to use AI garment color linking.',
          });
          return;
        }

        const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
        const rawProducts = Array.isArray(req.body?.products) ? req.body.products : [];
        const catalog: Array<{ id: string; name: string; category: string }> = rawProducts
          .filter(
            (p: unknown): p is { id: string; name: string; category?: string } =>
              Boolean(
                p &&
                  typeof p === 'object' &&
                  typeof (p as { id?: unknown }).id === 'string' &&
                  typeof (p as { name?: unknown }).name === 'string'
              )
          )
          .map((p: { id: string; name: string; category?: string }) => ({
            id: p.id,
            name: p.name.trim(),
            category: typeof p.category === 'string' ? p.category.trim() : '',
          }));

        if (!imageUrl) {
          res.status(400).json({ error: 'Missing imageUrl to analyze.' });
          return;
        }
        if (catalog.length === 0) {
          res.json({ matchedProductIds: [], detectedItems: [], summary: 'No catalog products available.' });
          return;
        }

        let mimeType = 'image/jpeg';
        let base64Data = '';

        if (imageUrl.startsWith('data:')) {
          const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
          if (!match) {
            res.status(400).json({ error: 'Invalid base64 image data URL.' });
            return;
          }
          mimeType = match[1].toLowerCase();
          base64Data = match[2];
        } else if (imageUrl.startsWith('/assets/') || imageUrl.startsWith('/src/assets/')) {
          const relPath = imageUrl.replace(/^\/+/, '');
          const candidate = imageUrl.startsWith('/assets/')
            ? path.resolve(ROOT_DIR, 'public', relPath)
            : path.resolve(ROOT_DIR, relPath);
          const allowedRoot = imageUrl.startsWith('/assets/')
            ? path.resolve(ROOT_DIR, 'public')
            : ROOT_DIR;
          if (!candidate.startsWith(allowedRoot) || !fs.existsSync(candidate)) {
            res.status(404).json({ error: 'Local image asset not found.' });
            return;
          }
          const ext = path.extname(candidate).toLowerCase();
          mimeType = MIME_BY_EXT[ext] || 'image/jpeg';
          base64Data = fs.readFileSync(candidate).toString('base64');
        } else if (imageUrl.startsWith('/uploads/')) {
          const safeFile = path.basename(imageUrl);
          const candidate = path.join(UPLOADS_DIR, safeFile);
          if (!fs.existsSync(candidate)) {
            res.status(404).json({ error: 'Uploaded media file not found.' });
            return;
          }
          const ext = path.extname(candidate).toLowerCase();
          mimeType = MIME_BY_EXT[ext] || 'image/jpeg';
          base64Data = fs.readFileSync(candidate).toString('base64');
        } else if (/^https?:\/\//i.test(imageUrl)) {
          const upstream = await fetch(imageUrl);
          if (!upstream.ok) {
            res.status(400).json({ error: `Could not fetch remote image (${upstream.status}).` });
            return;
          }
          const headerType = upstream.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
          if (headerType && headerType.startsWith('image/')) {
            mimeType = headerType;
          }
          const buf = Buffer.from(await upstream.arrayBuffer());
          base64Data = buf.toString('base64');
        } else {
          res.status(400).json({ error: 'Unsupported media URL format for AI image analysis.' });
          return;
        }

        if (!mimeType.startsWith('image/')) {
          res.status(400).json({ error: 'Only still image files can be analyzed for garment matching.' });
          return;
        }

        const { GoogleGenAI, Type } = await import('@google/genai');
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const catalogListText = catalog
          .map((p: { id: string; name: string; category: string }) => `- id: "${p.id}" | name: "${p.name}" | category: "${p.category || 'APPAREL'}"`)
          .join('\n');

        const prompt = [
          'Inspect this streetwear outfit photo carefully and detect every visible shirt/t-shirt/long sleeve/hoodie/cap/hat worn by the person(s).',
          'Match the worn garment colors and types strictly against the BROTHERHOOD catalog below:',
          catalogListText,
          '',
          'Rules:',
          '1. Match by garment type AND exact color (for example: if you see a white t-shirt link "WHITE T", if pink t-shirt link "Pink T", if black t-shirt link "BLACK T", if brown t-shirt link "Brown t", if red cap link "RED CAP", if pink cap link "Pink cap", if black cap link "Black cap").',
          '2. Multiple items can match if someone is wearing both a matching cap and a matching shirt (or two people in one frame).',
          '3. Only return product IDs that clearly and accurately match what is visible in the photo. If no catalog product matches the color/item worn (for example a yellow shirt when no yellow shirt is in the catalog), return an empty matchedProductIds array.',
        ].join('\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matchedProductIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Exact catalog product IDs worn in the photo.',
                },
                detectedItems: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Short labels of visible garments and colors detected, e.g. "White T-Shirt", "Black Cap".',
                },
                summary: {
                  type: Type.STRING,
                  description: 'Brief 1-sentence editorial description of the worn outfit.',
                },
              },
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim()) as {
          matchedProductIds?: string[];
          detectedItems?: string[];
          summary?: string;
        };

        const validIdSet = new Set(catalog.map((p: { id: string }) => p.id));
        const matchedProductIds = Array.isArray(parsed.matchedProductIds)
          ? Array.from(new Set(parsed.matchedProductIds.filter((id) => validIdSet.has(id))))
          : [];

        res.json({
          matchedProductIds,
          detectedItems: Array.isArray(parsed.detectedItems) ? parsed.detectedItems : [],
          summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        });
      } catch (err) {
        console.error('AI garment match error:', err);
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to analyze outfit image with Gemini AI.',
        });
      }
    }
  );

  // Chunked upload Step 1: Initialize session (bypasses Cloud Run 32 MiB single-request body limit)
  app.post('/api/upload-media-init', express.json({ limit: '32kb' }), (req: Request, res: Response) => {
    try {
      const rawName = typeof req.body?.fileName === 'string' ? req.body.fileName : 'media.mp4';
      const contentType = typeof req.body?.contentType === 'string' ? req.body.contentType : 'video/mp4';
      const totalBytes = Number(req.body?.totalBytes) || 0;

      if (totalBytes > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'File exceeds the 150MB maximum upload size.' });
        return;
      }

      const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const finalFileName = buildStoredFileName(rawName, contentType);
      const partPath = path.join(UPLOADS_DIR, `.tmp_${uploadId}.part`);
      const metaPath = path.join(UPLOADS_DIR, `.tmp_${uploadId}.meta.json`);

      fs.writeFileSync(partPath, Buffer.alloc(0));
      fs.writeFileSync(
        metaPath,
        JSON.stringify({ finalFileName, totalBytes, createdAt: Date.now() }),
        'utf8'
      );

      res.json({
        uploadId,
        chunkBytes: CHUNK_LIMIT_BYTES,
        maxUploadBytes: MAX_UPLOAD_BYTES,
      });
    } catch (err) {
      console.error('Chunk init error:', err);
      res.status(500).json({ error: 'Failed to initialize media upload.' });
    }
  });

  // Chunked upload Step 2: Receive binary slice at byte offset
  app.post(
    '/api/upload-media-chunk',
    express.raw({
      type: '*/*',
      limit: '10mb',
    }),
    async (req: Request, res: Response) => {
      try {
        const uploadId = String(req.headers['x-upload-id'] || '');
        const offsetHeader = req.headers['x-chunk-offset'];
        const offset = Number(offsetHeader);

        if (!isSafeUploadId(uploadId) || !Number.isFinite(offset) || offset < 0) {
          res.status(400).json({ error: 'Invalid upload session or chunk offset.' });
          return;
        }

        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: 'Empty media chunk received.' });
          return;
        }

        if (offset + body.length > MAX_UPLOAD_BYTES) {
          res.status(413).json({ error: 'Upload exceeds 150MB limit.' });
          return;
        }

        const partPath = path.join(UPLOADS_DIR, `.tmp_${uploadId}.part`);
        if (!fs.existsSync(partPath)) {
          res.status(404).json({ error: 'Upload session not found or expired.' });
          return;
        }

        const handle = await fs.promises.open(partPath, 'r+');
        try {
          await handle.write(body, 0, body.length, offset);
        } finally {
          await handle.close();
        }

        res.json({ ok: true, received: body.length, offset });
      } catch (err) {
        console.error('Chunk write error:', err);
        res.status(500).json({ error: 'Failed to write media chunk.' });
      }
    }
  );

  // Chunked upload Step 3: Finalize temp file into playable /uploads/:filename
  app.post('/api/upload-media-complete', express.json({ limit: '16kb' }), (req: Request, res: Response) => {
    try {
      const uploadId = String(req.body?.uploadId || '');
      if (!isSafeUploadId(uploadId)) {
        res.status(400).json({ error: 'Invalid uploadId.' });
        return;
      }

      const partPath = path.join(UPLOADS_DIR, `.tmp_${uploadId}.part`);
      const metaPath = path.join(UPLOADS_DIR, `.tmp_${uploadId}.meta.json`);
      if (!fs.existsSync(partPath) || !fs.existsSync(metaPath)) {
        res.status(404).json({ error: 'Upload session not found.' });
        return;
      }

      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { finalFileName: string };
      const finalName = path.basename(meta.finalFileName);
      const finalPath = path.join(UPLOADS_DIR, finalName);

      fs.renameSync(partPath, finalPath);
      fs.unlinkSync(metaPath);

      res.json({ url: `/uploads/${finalName}` });
    } catch (err) {
      console.error('Chunk complete error:', err);
      res.status(500).json({ error: 'Failed to finalize uploaded media.' });
    }
  });

  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName || safeName.startsWith('.tmp_')) {
      res.status(404).end('Media not found');
      return;
    }

    let filePath = path.join(UPLOADS_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      // 1. Fallback: match by stripped base name in UPLOADS_DIR
      const stripped = safeName.replace(/^\d+_[a-z0-9]+_/, '').toLowerCase();
      const files = fs.readdirSync(UPLOADS_DIR);
      const matched = files.find(
        (f) => !f.startsWith('.tmp_') && f.toLowerCase().includes(stripped)
      );
      if (matched) {
        filePath = path.join(UPLOADS_DIR, matched);
      } else {
        // 2. Fallback: check public/assets/aistudio
        const publicMatch = path.join(ROOT_DIR, 'public', 'assets', 'aistudio', safeName);
        if (fs.existsSync(publicMatch)) {
          filePath = publicMatch;
        } else {
          res.status(404).end('Media not found');
          return;
        }
      }
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const ua = String(req.headers['user-agent'] || '');
    const isAppleSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/i.test(ua);
    const contentType =
      ext === '.mov' && !isAppleSafari
        ? 'video/mp4'
        : MIME_BY_EXT[ext] || 'application/octet-stream';
    const range = req.headers.range;

    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  const httpServer = http.createServer(app);

  const isDev =
    isDevFlag ||
    (process.env.NODE_ENV !== 'production' && !fs.existsSync(path.join(DIST_DIR, 'index.html')));

  if (isDev) {
    const vitePromise = (async () => {
      const { createServer } = await import('vite');
      return createServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        },
        appType: 'spa',
      });
    })();

    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
