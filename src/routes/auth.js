import { Router } from 'express';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { signToken } from '../auth/token.js';
import { toPublicUser } from '../store/usersStore.js';

function validateCredentials(body, { isRegistration }) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  if (typeof body.username !== 'string' || body.username.trim().length === 0) {
    return { error: 'Field "username" must be a non-empty string.' };
  }
  const username = body.username.trim();
  if (isRegistration && (username.length < 3 || username.length > 50)) {
    return { error: 'Field "username" must be between 3 and 50 characters.' };
  }

  if (typeof body.password !== 'string' || body.password.length === 0) {
    return { error: 'Field "password" must be a non-empty string.' };
  }
  if (isRegistration && body.password.length < 8) {
    return { error: 'Field "password" must be at least 8 characters long.' };
  }

  return { data: { username, password: body.password } };
}

/**
 * Build the Express router for `/api/auth` endpoints.
 */
export function createAuthRouter({ usersStore, jwtSecret, tokenTtlSeconds, requireAuth }) {
  const router = Router();

  function issueToken(user) {
    return signToken(
      { sub: user.id, username: user.username },
      jwtSecret,
      { expiresInSeconds: tokenTtlSeconds },
    );
  }

  router.post('/register', (req, res) => {
    const { error, data } = validateCredentials(req.body, { isRegistration: true });
    if (error) {
      return res.status(400).json({ error });
    }

    if (usersStore.findByUsername(data.username)) {
      return res.status(409).json({ error: 'Username already exists.' });
    }

    const user = usersStore.create({
      username: data.username,
      passwordHash: hashPassword(data.password),
    });

    return res.status(201).json({
      user,
      token: issueToken(user),
    });
  });

  router.post('/login', (req, res) => {
    const { error, data } = validateCredentials(req.body, { isRegistration: false });
    if (error) {
      return res.status(400).json({ error });
    }

    const existing = usersStore.findByUsername(data.username);
    if (!existing || !verifyPassword(data.password, existing.passwordHash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = toPublicUser(existing);
    return res.json({
      user,
      token: issueToken(user),
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
