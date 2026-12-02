import test, { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests';

import app from '../src/app.js';
import config from '../src/config/env.js';
import Admin from '../src/models/Admin.js';
import Student from '../src/models/Student.js';
import Attendance from '../src/models/Attendance.js';
import Setting from '../src/models/Setting.js';
import {
  isValidDescriptor,
  computeEuclideanDistance,
  distanceToConfidence,
} from '../src/services/faceService.js';
import {
  formatDateString,
  buildAttendanceCsv,
  escapeCsvValue,
} from '../src/services/attendanceService.js';

config.jwtSecret = 'test_jwt_secret_key_for_unit_tests';

const makeDescriptor = (base = 0.1) => Array.from({ length: 128 }, () => base);

describe('Face Service Unit Tests', () => {
  it('validates 128-dimensional numeric descriptors', () => {
    assert.equal(isValidDescriptor(makeDescriptor(0.25)), true);
    assert.equal(isValidDescriptor([]), false);
    assert.equal(isValidDescriptor(new Array(127).fill(0.1)), false);
    assert.equal(isValidDescriptor([...new Array(127).fill(0.1), 'bad']), false);
  });

  it('computes Euclidean distance and confidence accurately', () => {
    const a = makeDescriptor(0.2);
    const b = makeDescriptor(0.2);
    assert.equal(computeEuclideanDistance(a, b), 0);
    assert.equal(distanceToConfidence(0), 1);

    const c = makeDescriptor(0.22);
    const dist = computeEuclideanDistance(a, c);
    assert.ok(dist > 0.2 && dist < 0.25);
    assert.ok(distanceToConfidence(dist) > 0.75);
  });
});

describe('Attendance Service Unit Tests', () => {
  it('formats YYYY-MM-DD dates and escapes CSV values safely', () => {
    const d = new Date(2026, 11, 2); // Dec 2, 2026
    assert.equal(formatDateString(d), '2026-12-02');
    assert.equal(escapeCsvValue('Doe, John'), '"Doe, John"');

    const csv = buildAttendanceCsv([
      {
        rollNumber: 'CS001',
        studentName: 'Aarav Sharma',
        department: 'Computer Science',
        semester: '5th',
        date: '2026-12-02',
        time: '09:30:00 AM',
        status: 'PRESENT',
        recognitionConfidence: 0.88,
      },
    ]);
    assert.match(csv, /Roll Number,Student Name/);
    assert.match(csv, /CS001,Aarav Sharma,Computer Science,5th,2026-12-02,09:30:00 AM,PRESENT,88/);
  });
});

describe('API Endpoints Integration Tests', () => {
  const adminId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();
  const validToken = jwt.sign({ id: adminId.toString() }, config.jwtSecret, { expiresIn: '1h' });

  const originals = {};

  beforeEach(() => {
    originals.adminFindById = Admin.findById;
    originals.adminFindOne = Admin.findOne;
    originals.studentFindById = Student.findById;
    originals.studentFind = Student.find;
    originals.settingFindOne = Setting.findOne;
    originals.attendanceFindOne = Attendance.findOne;
    originals.attendanceCreate = Attendance.create;

    Admin.findById = () => ({
      select: async () => ({
        _id: adminId,
        name: 'Test Admin',
        email: 'admin@college.edu',
        role: 'admin',
      }),
    });

    Setting.findOne = async () => ({
      key: 'global',
      recognitionThreshold: 0.5,
      cooldownSeconds: 5,
      autoMarkEnabled: true,
      detectionIntervalMs: 500,
    });
  });

  afterEach(() => {
    Admin.findById = originals.adminFindById;
    Admin.findOne = originals.adminFindOne;
    Student.findById = originals.studentFindById;
    Student.find = originals.studentFind;
    Setting.findOne = originals.settingFindOne;
    Attendance.findOne = originals.attendanceFindOne;
    Attendance.create = originals.attendanceCreate;
  });

  it('GET /api/health returns service status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const res = await request(app).get('/api/students');
    assert.equal(res.status, 401);
  });

  it('POST /api/auth/login validates missing credentials and verifies admin', async () => {
    const badRes = await request(app).post('/api/auth/login').send({ email: '' });
    assert.equal(badRes.status, 400);

    Admin.findOne = () => ({
      select: async () => ({
        _id: adminId,
        name: 'Test Admin',
        email: 'admin@college.edu',
        role: 'admin',
        comparePassword: async (pw) => pw === 'Admin@123',
      }),
    });

    const okRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@college.edu', password: 'Admin@123' });

    assert.equal(okRes.status, 200);
    assert.ok(okRes.body.token);
    assert.equal(okRes.body.admin.email, 'admin@college.edu');
  });

  it('GET /api/auth/me returns authenticated admin profile', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.admin.email, 'admin@college.edu');
  });

  it('POST /api/attendance/mark rejects invalid/missing descriptor and low similarity', async () => {
    const missingDescRes = await request(app)
      .post('/api/attendance/mark')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ studentId: studentId.toString() });
    assert.equal(missingDescRes.status, 400);

    Student.findById = async () => ({
      _id: studentId,
      name: 'Aarav Sharma',
      rollNumber: 'CS001',
      department: 'Computer Science',
      semester: '5th',
      photograph: '',
      faceDescriptor: makeDescriptor(0.1),
    });

    // Far descriptor -> distance > 0.5 -> server rejects with 422
    const mismatchRes = await request(app)
      .post('/api/attendance/mark')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ studentId: studentId.toString(), descriptor: makeDescriptor(0.9) });
    assert.equal(mismatchRes.status, 422);
    assert.equal(mismatchRes.body.verified, false);
  });

  it('POST /api/attendance/mark creates PRESENT record and prevents duplicate on same day', async () => {
    Student.findById = async () => ({
      _id: studentId,
      name: 'Aarav Sharma',
      rollNumber: 'CS001',
      department: 'Computer Science',
      semester: '5th',
      photograph: '',
      faceDescriptor: makeDescriptor(0.25),
    });

    Attendance.findOne = async () => null;
    Attendance.create = async (doc) => ({
      _id: new mongoose.Types.ObjectId(),
      ...doc,
    });

    const firstMark = await request(app)
      .post('/api/attendance/mark')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ studentId: studentId.toString(), descriptor: makeDescriptor(0.25) });

    assert.equal(firstMark.status, 201);
    assert.equal(firstMark.body.alreadyMarked, false);
    assert.equal(firstMark.body.attendance.status, 'PRESENT');

    // Second attempt same day returns alreadyMarked: true
    Attendance.findOne = async () => ({
      _id: new mongoose.Types.ObjectId(),
      studentId,
      studentName: 'Aarav Sharma',
      rollNumber: 'CS001',
      date: formatDateString(new Date()),
      time: '09:30:00 AM',
      status: 'PRESENT',
      recognitionConfidence: 1,
    });

    const dupMark = await request(app)
      .post('/api/attendance/mark')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ studentId: studentId.toString(), descriptor: makeDescriptor(0.25) });

    assert.equal(dupMark.status, 200);
    assert.equal(dupMark.body.alreadyMarked, true);
    assert.equal(dupMark.body.message, 'Attendance Already Marked');
  });
});

