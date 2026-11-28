import {
  requireMethod,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!requireMethod(req, res, 'GET')) return;
  res.status(200).json({ ok: true });
}
