import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env, isProd } from './config/env.js';
import { getFirebaseInitError, isFirebaseAdminReady } from './config/firebase.js';
import { isGeminiEnabled } from './services/geminiService.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.js';
import { tradesRouter } from './routes/trades.js';
import { journalRouter } from './routes/journal.js';
import { watchlistRouter } from './routes/watchlist.js';
import { mistakesRouter } from './routes/mistakes.js';
import { psychologyRouter } from './routes/psychology.js';
import { analyticsRouter } from './routes/analytics.js';
import { reportsRouter } from './routes/reports.js';
import { notificationsRouter } from './routes/notifications.js';
import { settingsRouter } from './routes/settings.js';
import { adminRouter } from './routes/admin.js';
import { platformRouter } from './routes/platform.js';
import { brokersRouter } from './routes/brokers.js';

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

const allowedOrigins = env.FRONTEND_ORIGIN.split(',').map((o) => o.trim());
const isLocalDevOrigin = (origin: string) =>
  !isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || isLocalDevOrigin(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: '2mb' }));
app.use('/api', apiRateLimiter);

app.get('/api/health', (_req, res) => {
  const ready = isFirebaseAdminReady();
  res.json({
    status: 'ok',
    service: 'Trade Book API',
    firebaseAdminReady: ready,
    geminiEnabled: isGeminiEnabled(),
    ...(ready ? {} : { firebaseSetupNote: getFirebaseInitError() }),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/platform', platformRouter);
app.use('/api/auth', authRouter);
app.use('/api/trades', tradesRouter);
app.use('/api/journal', journalRouter);
app.use('/api/watchlist', watchlistRouter);
app.use('/api/mistakes', mistakesRouter);
app.use('/api/psychology', psychologyRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/brokers', brokersRouter);
app.use('/api/admin', adminRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'API route not found.' });
});

app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`🚀 Trade Book API running on http://localhost:${env.PORT}`);
  if (!isFirebaseAdminReady()) {
    console.warn(`⚠️  ${getFirebaseInitError()}`);
  } else {
    console.log(`✅ Firebase Admin SDK connected to project: ${env.FIREBASE_PROJECT_ID}`);
  }
});
