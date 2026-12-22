import { Router } from 'express';
import {
  createRazorpayOrder,
  verifyRazorpayAndCreateOrder,
} from '../controllers/paymentsController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(requireAuth);

router.post('/razorpay/create-order', asyncHandler(createRazorpayOrder));
router.post('/razorpay/verify-and-order', asyncHandler(verifyRazorpayAndCreateOrder));

export default router;
