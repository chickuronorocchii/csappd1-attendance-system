import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Professor from '../models/Professor.js';
import { protectProfessor } from '../middleware/authMiddleware.js';

const router = express.Router();

function signToken(prof) {
  return jwt.sign(
    { id: prof._id, email: prof.email, fullName: prof.fullName },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  try {
    const { fullName, email, department, password } = req.body;
    if (!fullName || !email || !password) {
      return res.status(400).json({ message: 'Full name, email, and password are required.' });
    }

    const existing = await Professor.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'A professor account with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const professor = await Professor.create({
      fullName,
      email,
      department,
      password: hashedPassword,
    });

    const token = signToken(professor);
    res.status(201).json({
      token,
      professor: {
        id: professor._id,
        fullName: professor.fullName,
        email: professor.email,
        department: professor.department,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Signup failed', error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const professor = await Professor.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!professor) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, professor.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken(professor);
    res.json({
      token,
      professor: {
        id: professor._id,
        fullName: professor.fullName,
        email: professor.email,
        department: professor.department,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email is required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const professor = await Professor.findOne({ email: normalizedEmail });

    if (!professor) {
      return res.status(200).json({
        message: 'If a professor account with that email exists, a reset token has been generated.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    professor.resetPasswordToken = hashedToken;
    professor.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
    await professor.save();

    console.log('\n[DEV PASSWORD RESET]');
    console.log('Email:', professor.email);
    console.log('Reset Token:', rawToken);
    console.log('Expires in: 15 minutes\n');

    res.status(200).json({
      message: 'Reset token generated. Check your backend server console for the token.',
    });
  } catch (err) {
    res.status(500).json({ message: 'Forgot password request failed', error: err.message });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({ message: 'Token and new password are required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }

    const hashedToken = crypto.createHash('sha256').update(token.trim()).digest('hex');

    const professor = await Professor.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+password');

    if (!professor) {
      return res.status(400).json({ message: 'Reset token is invalid or has expired.' });
    }

    professor.password = await bcrypt.hash(newPassword, 12);
    professor.resetPasswordToken = null;
    professor.resetPasswordExpires = null;
    await professor.save();

    res.status(200).json({ message: 'Password reset successful. You can now log in.' });
  } catch (err) {
    res.status(500).json({ message: 'Password reset failed', error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', protectProfessor, (req, res) => {
  res.json({ professor: req.professor });
});

export default router;