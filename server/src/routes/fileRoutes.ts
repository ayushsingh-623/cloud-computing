import { Router } from 'express';
import { fileController } from '../controllers/fileController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

export const fileRoutes = Router();

fileRoutes.use(requireAuth);

fileRoutes.get('/', fileController.list);
fileRoutes.post('/upload-url', fileController.requestUploadUrl);
fileRoutes.post('/complete-upload', fileController.completeUpload);
fileRoutes.delete('/trash/empty', fileController.emptyTrash);

fileRoutes.get('/:id', fileController.getById);
fileRoutes.get('/:id/download-url', fileController.getDownloadUrl);
fileRoutes.patch('/:id/rename', fileController.rename);
fileRoutes.patch('/:id/move', fileController.move);
fileRoutes.patch('/:id/star', fileController.star);
fileRoutes.patch('/:id/restore', fileController.restore);
fileRoutes.delete('/:id', fileController.softDelete);
fileRoutes.delete('/:id/permanent', fileController.permanentDelete);

export const folderRoutes = Router();
folderRoutes.use(requireAuth);
folderRoutes.get('/', fileController.listFolders);
folderRoutes.post('/', fileController.createFolder);
folderRoutes.patch('/:id', fileController.renameFolder);
folderRoutes.delete('/:id', fileController.deleteFolder);
