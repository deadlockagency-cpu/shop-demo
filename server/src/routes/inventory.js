import { Router } from 'express';
import { adjustStock, getInventoryLogs } from '../controllers/inventoryController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.post('/adjust', asyncHandler(adjustStock));
router.get('/logs', asyncHandler(getInventoryLogs));

export default router;
