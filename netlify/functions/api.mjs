// Fonction Netlify : sert toutes les routes /api/* du journal de bord.
import { getStore } from '@netlify/blobs';
import { createApi } from '../lib/journal-core.mjs';

const handler = createApi({
  getStore: (name) => getStore({ name, consistency: 'strong' }),
  env: (key) => process.env[key],
});

export default (req, context) => handler(req, context);

export const config = { path: '/api/*' };
