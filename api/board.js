import worker from '../worker.mjs';

export default {
  fetch(request) {
    return worker.fetch(request, process.env);
  }
};
