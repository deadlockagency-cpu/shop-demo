import { Router } from 'express';
import { registerCustomer } from '../controllers/authController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.post('/register', asyncHandler(registerCustomer));

export default router;
