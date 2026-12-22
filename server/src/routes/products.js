import { Router } from 'express';
import {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/productsController.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.get('/categories', asyncHandler(listCategories));
router.post('/categories', requireAuth, requireRole('admin'), asyncHandler(createCategory));
router.put('/categories/:id', requireAuth, requireRole('admin'), asyncHandler(updateCategory));
router.delete('/categories/:id', requireAuth, requireRole('admin'), asyncHandler(deleteCategory));

router.get('/', optionalAuth, asyncHandler(listProducts));
router.get('/:id', asyncHandler(getProduct));
router.post('/', requireAuth, requireRole('admin'), asyncHandler(createProduct));
router.put('/:id', requireAuth, requireRole('admin'), asyncHandler(updateProduct));
router.delete('/:id', requireAuth, requireRole('admin'), asyncHandler(deleteProduct));

export default router;
