import Student from '../models/Student.js';
import Attendance from '../models/Attendance.js';

export const createStudent = async (req, res, next) => {
  try {
    const { name, rollNumber, email, department, semester, photograph } = req.body;

    if (!name || !rollNumber || !email || !department || !semester) {
      return res.status(400).json({
        message: 'Name, roll number, email, department, and semester are required',
      });
    }

    let photoValue = photograph || '';
    if (req.file) {
      photoValue = `/uploads/${req.file.filename}`;
    }

    const student = await Student.create({
      name: name.trim(),
      rollNumber: rollNumber.trim().toUpperCase(),
      email: email.trim().toLowerCase(),
      department: department.trim(),
      semester: String(semester).trim(),
      photograph: photoValue,
    });

    return res.status(201).json({
      message: 'Student registered successfully',
      student: {
        _id: student._id,
        name: student.name,
        rollNumber: student.rollNumber,
        email: student.email,
        department: student.department,
        semester: student.semester,
        photograph: student.photograph,
        hasFaceRegistered: false,
        faceRegisteredAt: student.faceRegisteredAt,
        createdAt: student.createdAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getStudents = async (req, res, next) => {
  try {
    const { search, department } = req.query;
    const filter = {};

    if (department && department !== 'ALL') {
      filter.department = department;
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { rollNumber: regex }, { email: regex }];
    }

    const students = await Student.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    const formatted = students.map((s) => ({
      _id: s._id,
      name: s.name,
      rollNumber: s.rollNumber,
      email: s.email,
      department: s.department,
      semester: s.semester,
      photograph: s.photograph || '',
      hasFaceRegistered: Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128,
      faceRegisteredAt: s.faceRegisteredAt,
      createdAt: s.createdAt,
    }));

    return res.json({ students: formatted, count: formatted.length });
  } catch (error) {
    return next(error);
  }
};

export const getStudentById = async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id).lean();
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    return res.json({
      student: {
        _id: student._id,
        name: student.name,
        rollNumber: student.rollNumber,
        email: student.email,
        department: student.department,
        semester: student.semester,
        photograph: student.photograph || '',
        hasFaceRegistered:
          Array.isArray(student.faceDescriptor) && student.faceDescriptor.length === 128,
        faceRegisteredAt: student.faceRegisteredAt,
        createdAt: student.createdAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateStudent = async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    const { name, rollNumber, email, department, semester, photograph } = req.body;

    if (name !== undefined) student.name = name.trim();
    if (rollNumber !== undefined) student.rollNumber = rollNumber.trim().toUpperCase();
    if (email !== undefined) student.email = email.trim().toLowerCase();
    if (department !== undefined) student.department = department.trim();
    if (semester !== undefined) student.semester = String(semester).trim();
    if (req.file) {
      student.photograph = `/uploads/${req.file.filename}`;
    } else if (photograph !== undefined) {
      student.photograph = photograph;
    }

    await student.save();

    // Keep denormalized student info in Attendance records in sync
    await Attendance.updateMany(
      { studentId: student._id },
      { $set: { studentName: student.name, rollNumber: student.rollNumber } }
    );

    return res.json({
      message: 'Student updated successfully',
      student: {
        _id: student._id,
        name: student.name,
        rollNumber: student.rollNumber,
        email: student.email,
        department: student.department,
        semester: student.semester,
        photograph: student.photograph,
        hasFaceRegistered: student.hasFaceRegistered,
        faceRegisteredAt: student.faceRegisteredAt,
        createdAt: student.createdAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteStudent = async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    await Attendance.deleteMany({ studentId: student._id });
    await student.deleteOne();

    return res.json({ message: 'Student and related attendance records deleted successfully' });
  } catch (error) {
    return next(error);
  }
};

