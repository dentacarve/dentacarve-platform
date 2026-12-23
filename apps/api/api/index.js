// Vercel function wrapping the compiled Nest app (cached per instance).
// It loads dist/ (built by tsc) and never src/: Nest needs decorator metadata,
// which Vercel's own TypeScript bundling drops.
const { createApp } = require('../dist/main');

let ready;

async function start() {
  const app = await createApp();
  await app.init();
  return app.getHttpAdapter().getInstance();
}

module.exports = async function handler(req, res) {
  // A failed start must not be cached, or this instance would never recover.
  ready ??= start().catch((e) => {
    ready = undefined;
    throw e;
  });
  const express = await ready;
  return express(req, res);
};
