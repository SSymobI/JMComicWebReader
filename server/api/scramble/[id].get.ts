import {
  defineEventHandler,
  getRouterParam,
  setResponseHeader,
  setResponseStatus,
} from 'h3';
import { createServerServices } from '../../utils/jmServer';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const result = await createServerServices().getScramble(id);
  setResponseStatus(event, result.status);
  setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8');
  setResponseHeader(event, 'Cache-Control', 'no-store');
  return result.body;
});
