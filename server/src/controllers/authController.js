import { supabaseAdmin } from '../config/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';

export async function registerCustomer(req, res) {
  const { email, password, fullName, phone, address } = req.body;

  if (!email || !email.trim()) {
    throw new HttpError(400, 'Email is required');
  }
  if (!password || password.length < 6) {
    throw new HttpError(400, 'Password must be at least 6 characters');
  }

  const cleanEmail = email.trim().toLowerCase();

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: cleanEmail,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: (fullName || '').trim(),
      phone: (phone || '').trim(),
      address: (address || '').trim(),
    },
  });

  if (error) {
    if (error.message?.toLowerCase().includes('already')) {
      throw new HttpError(409, 'An account with this email already exists. Please sign in.');
    }
    throw new HttpError(400, error.message || 'Registration failed');
  }

  res.status(201).json({
    user: {
      id: data.user.id,
      email: data.user.email,
    },
  });
}
