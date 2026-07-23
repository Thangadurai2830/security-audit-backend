import { Router } from 'express';
import { upload } from '../middleware/upload';
import {
  bulkUpload,
  getDistinctValues,
  getLogById,
  listLogs,
} from '../controllers/logs.controller';

const router = Router();

router.post('/bulk', upload.single('file'), bulkUpload);
router.get('/meta/distinct', getDistinctValues);
router.get('/:id', getLogById);
router.get('/', listLogs);

export default router;
