import express from 'express';
import Student from '../models/Student.js';

const router = express.Router();

// GET /api/students?courseCode=CSAPPD1
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.courseCode && req.query.courseCode.trim()) {
      filter.courseCode = req.query.courseCode.trim().toUpperCase();
    }
    const students = await Student.find(filter).sort({ studentName: 1, studentId: 1 });
    res.json(students);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/students
router.post('/', async (req, res) => {
  try {
    const studentId = (req.body.studentId || '').trim();
    const studentName = (req.body.studentName || '').trim();
    const courseCode = (req.body.courseCode || '').trim().toUpperCase();
    const isTransfer = Boolean(req.body.isTransfer);

    if (!studentId || !studentName || !courseCode) {
      return res.status(400).json({
        message: 'Student ID, Student Name, and Course Code are required.',
      });
    }

    const existing = await Student.findOne({ studentId, courseCode });
    if (existing) {
      existing.studentName = studentName;
      existing.isTransfer = isTransfer || existing.isTransfer;
      await existing.save();
      return res.status(200).json(existing);
    }

    const student = await Student.create({
      studentId,
      studentName,
      courseCode,
      isTransfer,
    });

    res.status(201).json(student);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

export default router;