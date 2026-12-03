import { verifyToken } from '../auth/token.js';

/**
 * Create Express middleware that authenticates `Authorization: Bearer <token>` headers.
 */
export function createRequireAuth({ usersStore, jwtSecret }) {
  return function requireAuth(req, res, next) {
    const header = req.get('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyToken(token, jwtSecret);
    if (!payload || typeof payload.sub !== 'string') {
      return res.status(401).json({ error: 'Invalid or expired token.' });
    }

    const user = usersStore.getById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired token.' });
    }

    req.user = user;
    return next();
  };
}
