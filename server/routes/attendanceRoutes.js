import express from 'express';
import Attendance from '../models/Attendance.js';

const router = express.Router();

// GET all attendance records (supports optional ?courseCode=, ?status=, and ?date= filters)
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.courseCode && req.query.courseCode.trim()) {
      filter.courseCode = req.query.courseCode.trim().toUpperCase();
    }
    if (req.query.status && req.query.status.trim() && req.query.status !== 'All') {
      filter.status = req.query.status.trim();
    }
    if (req.query.date && req.query.date.trim()) {
      filter.date = req.query.date.trim();
    }

    const records = await Attendance.find(filter).sort({ date: -1, createdAt: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET single attendance record by ID
router.get('/:id', async (req, res) => {
  try {
    const record = await Attendance.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    res.json(record);
  } catch (err) {
    res.status(400).json({ message: 'Invalid ID format' });
  }
});

// POST create or update (upsert) an attendance record for studentId + courseCode + date
router.post('/', async (req, res) => {
  try {
    const studentId = (req.body.studentId || '').trim();
    const studentName = (req.body.studentName || '').trim();
    const courseCode = (req.body.courseCode || '').trim().toUpperCase();
    const date = (req.body.date || '').trim();
    const status = req.body.status || 'Present';
    const remarks = (req.body.remarks || '').trim();

    if (!studentId || !studentName || !courseCode || !date) {
      return res.status(400).json({
        message: 'Student ID, Student Name, Course Code, and Date are required.',
      });
    }

    const record = await Attendance.findOneAndUpdate(
      { studentId, courseCode, date },
      {
        $set: {
          studentId,
          studentName,
          courseCode,
          date,
          status,
          remarks,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    res.status(201).json(record);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT / PATCH update an existing attendance record
router.put('/:id', async (req, res) => {
  try {
    const updated = await Attendance.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!updated) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE an attendance record
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Attendance.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    res.json({ message: 'Attendance record deleted' });
  } catch (err) {
    res.status(400).json({ message: 'Invalid ID format' });
  }
});

export default router;