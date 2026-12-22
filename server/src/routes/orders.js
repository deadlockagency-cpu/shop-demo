import { Router } from 'express';
import {
  listOrders,
  getOrderById,
  createOnlineOrder,
  createPosOrder,
  updateOrderStatus,
} from '../controllers/ordersController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(requireAuth);

router.get('/', asyncHandler(listOrders));
router.get('/:id', asyncHandler(getOrderById));
router.post('/online', asyncHandler(createOnlineOrder));
router.post('/pos', requireRole('admin', 'staff'), asyncHandler(createPosOrder));
router.patch('/:id/status', requireRole('admin', 'staff'), asyncHandler(updateOrderStatus));

export default router;
