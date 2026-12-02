import { handleOperational } from '../operacional/api.mjs';

export default { fetch: request => handleOperational(request) };
