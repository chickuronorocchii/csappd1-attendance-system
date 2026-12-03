import jwt from 'jsonwebtoken';

export function protectProfessor(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorized, missing token' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.professor = decoded; // { id, email, fullName }
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}