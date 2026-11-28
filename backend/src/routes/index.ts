/**
 * Express route table for the ReturnDesk API.
 *
 * Wraps async controller methods so rejected promises automatically pass to
 * the global error middleware in app.ts.
 */

import { Router, Request, Response, NextFunction } from 'express';
import * as controller from '../controllers';

const router = Router();

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

router.get('/requests', asyncHandler(controller.listRequests));
router.get('/dashboard/stats', asyncHandler(controller.getDashboardStats));
router.get('/requests/:id', asyncHandler(controller.getRequest));
router.post('/requests', asyncHandler(controller.createRequest));
router.patch('/requests/:id', asyncHandler(controller.updateRequest));
router.patch('/requests/:id/status', asyncHandler(controller.transitionStatus));
router.delete('/requests/:id', asyncHandler(controller.removeRequest));
router.post('/requests/:id/notes', asyncHandler(controller.addNote));

export default router;
