// Local API server. On Vercel, api/index.js serves the same Express app as a serverless function.
import 'dotenv/config';
import app from './app.js';
import { getDb } from './db.js';

// API_PORT, not PORT: tools that launch `npm run dev` often set PORT for the web server.
const port = Number(process.env.API_PORT) || 3001;
await getDb();
app.listen(port, () => console.log(`[api] http://localhost:${port}`));
