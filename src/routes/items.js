import { Router } from 'express';

/**
 * Validate and normalize an item request payload.
 * @param {unknown} body
 * @param {{ partial?: boolean }} [options]
 */
function validateItemPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const data = {};

  if (!partial || Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0) {
      return { error: 'Field "name" must be a non-empty string.' };
    }
    data.name = body.name.trim();
  }

  if (Object.hasOwn(body, 'description')) {
    if (typeof body.description !== 'string') {
      return { error: 'Field "description" must be a string.' };
    }
    data.description = body.description.trim();
  } else if (!partial) {
    data.description = '';
  }

  if (partial && Object.keys(data).length === 0) {
    return { error: 'Provide at least one updatable field: "name" or "description".' };
  }

  return { data };
}

/**
 * Build the Express router for `/api/items` CRUD endpoints.
 */
export function createItemsRouter(store) {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ items: store.list() });
  });

  router.get('/:id', (req, res) => {
    const item = store.getById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    return res.json({ item });
  });

  router.post('/', (req, res) => {
    const { error, data } = validateItemPayload(req.body);
    if (error) {
      return res.status(400).json({ error });
    }
    const item = store.create({
      ...data,
      createdBy: req.user?.id ?? null,
    });
    return res.status(201).json({ item });
  });

  function handleUpdate(req, res, { partial }) {
    const { error, data } = validateItemPayload(req.body, { partial });
    if (error) {
      return res.status(400).json({ error });
    }
    const item = store.update(req.params.id, data);
    if (!item) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    return res.json({ item });
  }

  router.put('/:id', (req, res) => handleUpdate(req, res, { partial: false }));
  router.patch('/:id', (req, res) => handleUpdate(req, res, { partial: true }));

  router.delete('/:id', (req, res) => {
    const deleted = store.remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    return res.status(204).send();
  });

  return router;
}
