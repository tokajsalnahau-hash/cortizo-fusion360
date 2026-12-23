'use strict';
if (typeof process !== 'undefined' && process.versions && process.versions.node && !process.versions.bun) {
  try {
    const https = require('node:https');
    const mod = require('node:module');
    const origRequest = https.request;
    const patchArgs = (args) => {
      if (!(process.env.HTTPS_PROXY || process.env.https_proxy)) return args;
      const out = args.slice();
      for (let i = 0; i < out.length && i < 2; i++) {
        const o = out[i];
        if (o && typeof o === 'object' && !(o instanceof URL) &&
            typeof o.createConnection === 'function' && o.agent === undefined && !o.socketPath) {
          out[i] = Object.assign({}, o, { agent: https.globalAgent });
          break;
        }
      }
      return out;
    };
    https.request = function request(...args) {
      return origRequest.apply(this, patchArgs(args));
    };
    https.get = function get(...args) {
      const req = https.request.apply(this, args);
      req.end();
      return req;
    };
    if (typeof mod.syncBuiltinESMExports === 'function') {
      mod.syncBuiltinESMExports();
    }
    if (process.env.NODE_USE_ENV_PROXY === '1' &&
        (process.env.HTTPS_PROXY || process.env.https_proxy ||
         process.env.HTTP_PROXY || process.env.http_proxy)) {
      try {
        const path = require('node:path');
        const searchPaths = [process.cwd()];
        if (typeof process.argv[1] === 'string' && process.argv[1]) {
          searchPaths.push(path.dirname(path.resolve(process.argv[1])));
        }
        const resolved = require.resolve('undici', { paths: searchPaths });
        const appUndici = mod.createRequire(resolved)(resolved);
        if (appUndici &&
            typeof appUndici.EnvHttpProxyAgent === 'function' &&
            typeof appUndici.setGlobalDispatcher === 'function') {
          appUndici.setGlobalDispatcher(new appUndici.EnvHttpProxyAgent());
        }
      } catch {}
    }
  } catch {}
}
