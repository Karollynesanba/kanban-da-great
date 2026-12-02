import { handleTeamAccess } from '../operacional/access.mjs';

export default {
  fetch(request) {
    return handleTeamAccess(request);
  }
};
