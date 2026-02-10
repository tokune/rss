import { Hono } from 'hono';
import { login, logout, validateToken, AUTH_COOKIE_NAME, AUTH_TOKEN_TTL } from '@/services/auth';
import type { Env } from '@/types';

const auth = new Hono<{ Bindings: Env }>();

// POST /api/auth/login
auth.post('/login', async (c) => {
  const password = c.env.AUTH_PASSWORD;
  const salt = c.env.AUTH_SALT || 'folo-next-default-salt';
  
  if (!password) {
    return c.json({ success: true, message: 'No password configured' });
  }
  
  try {
    const body = await c.req.json();
    const inputPassword = body.password;
    
    if (!inputPassword) {
      return c.json({ error: 'Password required' }, 400);
    }
    
    const result = await login(c, inputPassword, password, salt);
    
    if (!result.success) {
      return c.json({ error: result.error }, 401);
    }
    
    // Set cookie with 30-day expiration
    // SameSite=None required for cross-origin requests (pages.dev -> workers.dev)
    const cookie = `${AUTH_COOKIE_NAME}=${result.token}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${AUTH_TOKEN_TTL}`;
    
    return c.json(
      { success: true, message: 'Logged in successfully' },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (error) {
    console.error('Login error:', error);
    return c.json({ error: 'Login failed' }, 500);
  }
});

// POST /api/auth/logout
auth.post('/logout', async (c) => {
  const cookieHeader = c.req.header('Cookie') || '';
  const cookies = Object.fromEntries(
    cookieHeader.split(';').map(cookie => {
      const [key, ...val] = cookie.trim().split('=');
      return [key, val.join('=')];
    })
  );
  
  const token = cookies[AUTH_COOKIE_NAME];
  
  if (token) {
    await logout(c.env.KV, token);
  }
  
  // Clear cookie
  const cookie = `${AUTH_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0`;
  
  return c.json(
    { success: true, message: 'Logged out' },
    200,
    { 'Set-Cookie': cookie }
  );
});

// GET /api/auth/status
auth.get('/status', async (c) => {
  const password = c.env.AUTH_PASSWORD;
  
  // If no password configured, auth is disabled
  if (!password) {
    return c.json({ authenticated: true, authRequired: false });
  }
  
  const cookieHeader = c.req.header('Cookie') || '';
  const cookies = Object.fromEntries(
    cookieHeader.split(';').map(cookie => {
      const [key, ...val] = cookie.trim().split('=');
      return [key, val.join('=')];
    })
  );
  
  const token = cookies[AUTH_COOKIE_NAME] || c.req.header('Authorization')?.replace('Bearer ', '');
  const isValid = token ? await validateToken(c.env.KV, token) : false;
  
  return c.json({ 
    authenticated: isValid, 
    authRequired: true 
  });
});

export { auth };
