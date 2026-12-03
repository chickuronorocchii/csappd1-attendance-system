import mongoose from 'mongoose';

const professorSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    department: { type: String, default: 'SIT', trim: true },
    password: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

export default mongoose.model('Professor', professorSchema);