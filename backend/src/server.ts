/**
 * HTTP server entry point.
 */

import app from './app';
import { env } from './config/env';

app.listen(env.port, () => {
  console.log(`ReturnDesk API running on http://localhost:${env.port}`);
});

export default app;
