import rateLimit from 'express-rate-limit';
import { normalizePhone } from '@tradebook/shared';

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const rawPhone = typeof req.body?.phone === 'string' ? normalizePhone(req.body.phone) : 'unknown';
    return `${req.ip}:${rawPhone}`;
  },
  message: {
    error: 'RATE_LIMITED',
    message: 'Too many login attempts. Please wait 15 minutes and try again.',
  },
});

export const resetRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'RATE_LIMITED',
    message: 'Too many password reset requests. Please try again later.',
  },
});

export const signupRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'RATE_LIMITED',
    message: 'Too many accounts created from this network. Please try again later.',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'RATE_LIMITED',
    message: 'Too many requests. Please slow down.',
  },
});
