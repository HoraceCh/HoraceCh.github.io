import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('theme metadata follows the effective theme during initialization and manual switching', async () => {
  const [layout, toggle, header, built] = await Promise.all([
    readFile('src/layouts/Layout.astro', 'utf8'),
    readFile('src/components/ThemeToggleScript.astro', 'utf8'),
    readFile('src/components/Header.astro', 'utf8'),
    readFile('dist/about/index.html', 'utf8'),
  ]);

  assert.equal((layout.match(/<meta\s+name="theme-color"/g) ?? []).length, 1);
  assert.match(layout, /content="#f5f5f5"/);
  assert.match(layout, /data-theme-color-light="#f5f5f5"/);
  assert.match(layout, /data-theme-color-dark="#14171b"/);
  assert.ok(
    layout.indexOf('<meta\n      name="theme-color"') < layout.indexOf('<script is:inline>'),
    'theme metadata must exist before the early initialization script runs',
  );

  for (const source of [layout, toggle]) {
    assert.match(source, /querySelector\('meta\[name="theme-color"\]'\)/);
    assert.match(
      source,
      /themeColor\.content = theme === 'dark' \? themeColor\.dataset\.themeColorDark : themeColor\.dataset\.themeColorLight/,
    );
  }

  assert.ok(header.indexOf('</header>') < header.indexOf('<ThemeToggleScript />'));
  assert.ok(built.indexOf('id="header-mobile-navigation"') < built.indexOf("const toggle = document.querySelector('[data-theme-toggle]')"));
  assert.doesNotMatch(toggle, /#f5f5f5|#14171b/, 'ThemeToggle must consume the layout data contract');
});
