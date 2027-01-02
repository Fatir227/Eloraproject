import jwt from 'jsonwebtoken';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET is not set. Add a long random value to the server environment.');
  }
  return secret;
}

export function signToken(admin) {
  return jwt.sign({ id: admin.id, email: admin.email, role: 'admin' }, getJwtSecret(), { expiresIn: '7d' });
}

export function signUserToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: 'user' }, getJwtSecret(), { expiresIn: '30d' });
}

function readBearer(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

export function requireUserAuth(req, res, next) {
  const token = readBearer(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (payload.role !== 'user') return res.status(401).json({ error: 'Invalid session.' });
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }
}

// Attaches req.user when a valid customer token is present; never blocks the request.
export function optionalUserAuth(req, _res, next) {
  const token = readBearer(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (payload.role === 'user') req.user = payload;
  } catch {
    // ignore invalid token for guest flows
  }
  return next();
}

// Attaches req.admin or req.user when a valid Bearer token is present; never blocks the request.
export function optionalSessionAuth(req, _res, next) {
  const token = readBearer(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (payload.role === 'admin') req.admin = payload;
    else if (payload.role === 'user') req.user = payload;
  } catch {
    // invalid token treated as anonymous; protected logic handles rejection
  }
  return next();
}

export function requireAuth(req, res, next) {
  const token = readBearer(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (payload.role !== 'admin') return res.status(401).json({ error: 'Invalid session.' });
    req.admin = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }
}
