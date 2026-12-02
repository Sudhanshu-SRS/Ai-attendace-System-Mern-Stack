import express from 'express';
import { registerFace, getFaceDescriptors } from '../controllers/faceController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/register', registerFace);
router.get('/descriptors', getFaceDescriptors);

export default router;

