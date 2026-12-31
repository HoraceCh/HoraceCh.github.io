import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../../astro.config.mjs';

test('FK fixture route is injected only for explicitly opted-in Astro dev', () => {
  const hook = config.integrations.find(x => x.name === 'lab-fk-local-preview').hooks['astro:config:setup'];
  const previous = process.env.LAB_FK_PREVIEW;
  try {
    for (const command of ['build','preview','sync','dev']) {
      for (const flag of [undefined,'0','1','true']) {
        if (flag === undefined) delete process.env.LAB_FK_PREVIEW;
        else process.env.LAB_FK_PREVIEW = flag;
        const routes = [];
        hook({command, injectRoute: value => routes.push(value)});
        assert.equal(routes.length, command === 'dev' && flag === '1' ? 1 : 0);
        if (routes.length) assert.equal(routes[0].pattern, '/__lab-preview/fk');
      }
    }
  } finally {
    if (previous === undefined) delete process.env.LAB_FK_PREVIEW;
    else process.env.LAB_FK_PREVIEW = previous;
  }
});
