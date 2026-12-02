import express from 'express';
import { requireAuth } from './auth.js';
import { errorHandler } from './http.js';
import { authRouter, meRouter } from './routes/auth.js';
import outingsRouter from './routes/outings.js';
import groupsRouter from './routes/groups.js';
import { friendsRouter, placesRouter, safetyRouter, usersRouter } from './routes/people.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Everything except /api/auth/* requires a signed-in user.
app.use('/api/auth', authRouter);
app.use('/api', meRouter);
app.use('/api/outings', requireAuth, outingsRouter);
app.use('/api/groups', requireAuth, groupsRouter);
app.use('/api/users', requireAuth, usersRouter);
app.use('/api/friends', requireAuth, friendsRouter);
app.use('/api/places', requireAuth, placesRouter);
app.use('/api', requireAuth, safetyRouter);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

export default app;
