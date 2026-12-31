import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from 'satteri';
import { safeBareUrlBoundaries } from '../../tools/satteri-bare-url-boundaries.mjs';

const features = { smartPunctuation: true, math: { singleDollarTextMath: true } };
const html=source=>markdownToHtml(source,{features,mdastPlugins:[safeBareUrlBoundaries]}).html.trim();
const original=source=>markdownToHtml(source,{features}).html.trim();
test('bare protocol before Chinese punctuation is literal text and emphasis is restored',()=>{
  assert.equal(html('**不得加**http://，**不得加**www'),'<p><strong>不得加</strong>http://，<strong>不得加</strong>www</p>');
  assert.match(html('| Rule | Detail |\n| - | - |\n| **不得加**http://，**不得加**www | x |'),/<strong>不得加<\/strong>http:\/\/，<strong>不得加<\/strong>www/);
});
test('an actual IPv4 localhost service link stops before the Chinese sentence',()=>{
  assert.equal(html('浏览器打开 http://127.0.0.1:8890，确认页面显示“已连接”；也可在 PowerShell 中检查：'),
    '<p>浏览器打开 <a href="http://127.0.0.1:8890">http://127.0.0.1:8890</a>，确认页面显示“已连接”；也可在 PowerShell 中检查：</p>');
  assert.equal(html('http://localhost:8890/api?q=中文&x=1，说明'),'<p><a href="http://localhost:8890/api?q=%E4%B8%AD%E6%96%87&amp;x=1">http://localhost:8890/api?q=中文&amp;x=1</a>，说明</p>');
});
test('bare URLs retain Unicode domain/path/query/hash and intentional IDNA separators',()=>{
  assert.equal(html('https://例子.中国/路径?参数=值#锚点。'),'<p><a href="https://%E4%BE%8B%E5%AD%90.%E4%B8%AD%E5%9B%BD/%E8%B7%AF%E5%BE%84?%E5%8F%82%E6%95%B0=%E5%80%BC#%E9%94%9A%E7%82%B9">https://例子.中国/路径?参数=值#锚点</a>。</p>');
  for(const s of ['https://例子。中国/路径?参数=值','https://xn--fsqu00a.xn--fiqs8s/%E8%B7%AF%E5%BE%84','https://example.com/a_(b)?x=a,b#abc.','https://example.com/a?x=*&y=a','http://127.0.0.1:8890/health','http://localhost:8000/api?a=1&b=2','https://example.com/path%EF%BC%8Cfoo','<http://[::1]:8890/path>','https://example.com/foo?x=%E3%80%82']){
    assert.equal(html(s),original(s),s);
  }
});
test('explicit destinations, angle autolinks, code and email remain as authored',()=>{
  for(const s of ['[url](https://例子.中国/路径，后缀)','<https://example.com/path，bar>','[x](https://example.com/path%EF%BC%8Cbar)','`http://，**不得加**www`','```txt\nhttp://，**不得加**www\n```','hello@example.com','https://example.com?q=%2A%2A#fragment']){
    assert.equal(html(s),original(s),s);
  }
});
test('UTF-16 source offsets, CRLF and visible siblings are preserved',()=>{
  assert.match(html('😀（https://example.com/path，**后文**）\r\nnext'),/😀（<a href="https:\/\/example.com\/path">https:\/\/example.com\/path<\/a>，<strong>后文<\/strong>）/);
  assert.equal(html('www.example.com，**后文**'),'<p><a href="http://www.example.com">www.example.com</a>，<strong>后文</strong></p>');
});
test('suffix reparsing cannot activate raw HTML or inline images',()=>{
  const source='https://example.com/path，![secret](https://example.net/private.png)';
  // Sätteri may split a syntactic image itself; the guard never materializes a
  // new image beyond the parser's original node set.
  assert.ok((html(source).match(/<img\b/g)??[]).length <= (original(source).match(/<img\b/g)??[]).length);
});
test('multiple adjacent URLs and final out-of-link closing delimiters retain strong text',()=>{
  assert.equal(html('https://example.com/a，https://example.org/b。**bold**'),'<p><a href="https://example.com/a">https://example.com/a</a>，<a href="https://example.org/b">https://example.org/b</a>。<strong>bold</strong></p>');
  assert.equal(html('https://example.com。**完成** suffix'),'<p><a href="https://example.com">https://example.com</a>。<strong>完成</strong> suffix</p>');
  assert.equal(html('http://，**bold**'),'<p>http://，<strong>bold</strong></p>');
  assert.equal(html('https://example.com/path\\，literal'),'<p><a href="https://example.com/path">https://example.com/path</a>\\，literal</p>');
  assert.equal(html('https://example.com/path，**bold**后续'),'<p><a href="https://example.com/path">https://example.com/path</a>，<strong>bold</strong>后续</p>');
});
test('ambiguous fullwidth host dots follow deterministic bare-prose policy',()=>{
  for(const delimiter of ['。','．','｡']){
    assert.equal(html('https://example.com'+delimiter+'后文'),'<p><a href="https://example.com">https://example.com</a>'+delimiter+'后文</p>');
  }
  assert.equal(html('http://127.0.0.1。后文'),'<p><a href="http://127.0.0.1">http://127.0.0.1</a>。后文</p>');
  for(const s of ['https://例子。中国','https://sub。例子。中国/路径','https://example。com/路径','<https://example.com。中国>','[domain](https://example.com。中国)','https://example.com。中国/路径']){
    assert.equal(html(s),original(s),s);
  }
});
test('bounded following phrasing restores nested emphasis without losing ordinary siblings',()=>{
  assert.equal(html('https://example.com/a，**bold _inner_** next'),'<p><a href="https://example.com/a">https://example.com/a</a>，<strong>bold <em>inner</em></strong> next</p>');
  assert.equal(html('https://example.com/a，**bold** and [other](https://example.net/)'),'<p><a href="https://example.com/a">https://example.com/a</a>，<strong>bold</strong> and <a href="https://example.net/">other</a></p>');
  assert.equal(html('https://example.com/a，ordinary _inner_ next'),'<p><a href="https://example.com/a">https://example.com/a</a>，ordinary <em>inner</em> next</p>');
});
