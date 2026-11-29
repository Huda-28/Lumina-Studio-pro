import 'dotenv/config';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '25mb' }));

  const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
  ]);

  app.get('/api/health', (_req, res) => {
    const geminiConfigured =
      Boolean(process.env.GEMINI_API_KEY) &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';
    res.json({
      status: 'ok',
      service: 'lumina-studio-pro',
      geminiConfigured,
    });
  });

  app.post('/api/analyze-photo', async (req, res) => {
    try {
      const { imageBase64, mimeType, fileName } = req.body ?? {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing imageBase64 payload' });
        return;
      }

      if (imageBase64.length > 30_000_000) {
        res.status(413).json({ error: 'Image payload exceeds 20MB limit' });
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())
          ? mimeType.toLowerCase()
          : 'image/jpeg';
      const safeFileName =
        typeof fileName === 'string' ? fileName.replace(/[\r\n]/g, ' ').slice(0, 180) : 'photo';

      if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: cleanBase64,
              },
            },
            {
              text: `You are a master photographic colorist and studio lighting technician inspecting "${safeFileName}". Many photos are shot in poor or mixed lighting with bluish, cyan-green, or fluorescent casts and backlight flare. Analyze lighting, mixed color casts, lens flare / veiling glare, shadow noise, dynamic range, and resolution sharpness. Return precise tuning values to neutralize any blue or green cast into pure 5600K high-CRI white studio lighting.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sceneCategory: {
                type: Type.STRING,
                description:
                  'Brief scene classification, e.g., Window-Lit Portrait, Mixed-Light Event, Twilight Architecture, Alpine Landscape',
              },
              lightingDiagnosis: {
                type: Type.STRING,
                description:
                  'Concise 1-sentence technical assessment of lighting, bluish/greenish casts, lens flare/glare, and shadows.',
              },
              recommendedWhiteStudioLight: {
                type: Type.INTEGER,
                description:
                  'Pure 5600K White Studio Light normalization strength between 70 and 98 to remove bluish/greenish casts.',
              },
              recommendedExposure: {
                type: Type.INTEGER,
                description: 'Exposure adjustment between -35 and 35',
              },
              recommendedShadows: {
                type: Type.INTEGER,
                description: 'Shadow recovery between 0 and 85',
              },
              recommendedHighlights: {
                type: Type.INTEGER,
                description: 'Highlight recovery between 0 and 80',
              },
              recommendedDeflare: {
                type: Type.INTEGER,
                description: 'Lens flare, veiling glare, and specular halo suppression between 15 and 95',
              },
              recommendedContrast: {
                type: Type.INTEGER,
                description: 'Contrast adjustment between -20 and 35',
              },
              recommendedTemperature: {
                type: Type.INTEGER,
                description: 'Color temperature shift between -35 and 40 (positive removes bluish cast)',
              },
              recommendedTint: {
                type: Type.INTEGER,
                description:
                  'Green-Magenta tint shift between -35 and 40 (positive removes greenish fluorescent cast)',
              },
              recommendedVibrance: {
                type: Type.INTEGER,
                description: 'Vibrance boost between 0 and 60',
              },
              recommendedClarity: {
                type: Type.INTEGER,
                description: 'Optical micro-contrast clarity between 15 and 70',
              },
              recommendedDenoise: {
                type: Type.INTEGER,
                description: 'Shadow chroma denoising strength between 15 and 90',
              },
            },
            required: [
              'sceneCategory',
              'lightingDiagnosis',
              'recommendedWhiteStudioLight',
              'recommendedExposure',
              'recommendedShadows',
              'recommendedHighlights',
              'recommendedDeflare',
              'recommendedContrast',
              'recommendedTemperature',
              'recommendedTint',
              'recommendedVibrance',
              'recommendedClarity',
              'recommendedDenoise',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error: any) {
      console.error('Gemini photo analysis error:', error?.message || error);
      res.status(500).json({
        error: 'Failed to analyze image with Gemini AI Scene Colorist.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lumina Studio Pro server running on http://localhost:${PORT}`);
  });
}

startServer();
