import {
  defineEventHandler,
  getRouterParam,
  setResponseHeader,
  setResponseStatus,
} from 'h3';
import { createServerServices } from '../../utils/jmServer';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const result = await createServerServices().getCover(id);
  setResponseStatus(event, result.status);
  if (result.status === 200) {
    setResponseHeader(event, 'Content-Type', result.contentType ?? 'application/octet-stream');
    setResponseHeader(
      event,
      'Cache-Control',
      'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
    );
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff');
    return result.body;
  }
  setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8');
  setResponseHeader(event, 'Cache-Control', 'no-store');
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff');
  return result.body;
});
