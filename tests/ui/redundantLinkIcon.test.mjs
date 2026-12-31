import {test} from 'node:test';
import assert from 'node:assert/strict';
import {markdownToHtml} from 'satteri';
import {redundantLinkIcon} from '../../tools/satteri-redundant-link-icon.mjs';
const render = text => markdownToHtml(text,{mdastPlugins:[redundantLinkIcon]}).html;
const icon='https://www.runoob.com/images/up.gif', target='https://www.runoob.com/python/python-strings.html';
test('identified ornamental Runoob up GIF renders as its original clickable adjacent label',()=>{
 const html=render('[![Python 字符串]('+icon+') Python 字符串]('+target+')');
 assert.doesNotMatch(html,/<img/);assert.match(html,/<a href="https:\/\/www\.runoob\.com\/python\/python-strings\.html"> Python 字符串<\/a>/);
});
test('informative GIFs, different target origins, local assets, thumbnails and nonredundant labels are preserved',()=>{
 for(const source of [
  '[![Chart](https://example.com/chart.gif) Chart](https://example.com/)',
  '[![Chart]('+icon+') Different label]('+target+')',
  '[![Chart]('+icon+') Chart](https://example.com/)',
  '[![Chart](/images/up.gif) Chart]('+target+')',
  '[![Chart](https://www.runoob.com/images/up.png) Chart]('+target+')',
  '[![Chart]('+icon+' "Detailed chart") Chart]('+target+')',
  '[![Chart]('+icon+')]('+target+')',
  '[![Chart]('+icon+'?v=2) Chart]('+target+')',
 ]) assert.equal(render(source),markdownToHtml(source).html,source);
});
