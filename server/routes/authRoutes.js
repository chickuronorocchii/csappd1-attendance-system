import express from 'express';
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

// GET /api/auth/me
router.get('/me', protectProfessor, (req, res) => {
  res.json({ professor: req.professor });
});

export default router;