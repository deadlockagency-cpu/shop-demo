import { supabaseAdmin } from '../config/supabase.js';

async function resolveUserFromHeader(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !authData?.user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, email, phone, address, role')
    .eq('id', authData.user.id)
    .single();

  if (profileError || !profile) {
    return {
      id: authData.user.id,
      email: authData.user.email,
      role: 'customer',
      profile: null,
    };
  }

  return {
    id: authData.user.id,
    email: authData.user.email || profile.email,
    role: profile.role || 'customer',
    profile,
  };
}

export async function requireAuth(req, res, next) {
  try {
    const user = await resolveUserFromHeader(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req, res, next) {
  try {
    req.user = await resolveUserFromHeader(req.headers.authorization);
    next();
  } catch {
    req.user = null;
    next();
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}`,
      });
    }
    next();
  };
}
