import { markdownToMdast } from 'satteri';

// GFM's bare autolinks can absorb unescaped East Asian prose punctuation
// and subsequent Markdown emphasis. Explicit [label](url), <url>, escaped
// literals, code spans, and percent-encoded punctuation remain untouched.
// In the inherently ambiguous bare-IRI case, an unescaped prose delimiter
// ends the link. An author who intends punctuation inside the URL can use an
// explicit Markdown destination or encode it.
const delimiters = /[，、；：！？。｡．“”‘’「」『』《》【】（）]/u;
const hostDots = /[。｡．]/u;
const urlStart = /^(?:https?:\/\/|www\.)/i;
// Do not promote swallowed text into raw HTML, images, reference links or
// other resource-bearing syntax. Recover only safe inline phrasing; an
// unusual suffix falls back to its exact visible source text.
const inlineTypes = new Set(['text','emphasis','strong','delete','link','inlineCode']);
function safeInline(node,source) {
  return inlineTypes.has(node.type) &&
    (node.type!=='link' || Boolean(generatedRaw(node,source)) ||
      /^https?:\/\//i.test(node.url) && validDestination(node.url)) &&
    (node.children??[]).every(child=>safeInline(child,source));
}
const parseFeatures = { frontmatter: false, math: { singleDollarTextMath: true }, smartPunctuation: true };

function offsetPosition(position, base) {
  if (!position) return undefined;
  function point(p) {
    const result = { ...p };
    if (typeof p.offset === 'number') result.offset = base.offset + p.offset;
    if (typeof p.line === 'number') result.line = base.line + p.line - 1;
    if (p.line === 1 && typeof p.column === 'number') result.column = base.column + p.column - 1;
    return result;
  }
  return { start: point(position.start), end: point(position.end) };
}

function shift(node, base) {
  return {
    ...node,
    ...(node.position ? { position: offsetPosition(node.position, base) } : {}),
    ...(node.children ? { children: node.children.map(child => shift(child, base)) } : {}),
  };
}

function spanPosition(start, length) {
  return { start: { ...start }, end: { ...start, offset: start.offset+length, column: start.column+length } };
}

function boundary(raw, schemeLength) {
  const afterScheme = raw.slice(schemeLength);
  const firstPath = afterScheme.search(/[/?#]/);
  const authorityEnd = firstPath < 0 ? raw.length : firstPath+schemeLength;
  for (let i=schemeLength; i<raw.length; i++) {
    if (!delimiters.test(raw[i])) continue;
    // U+3002, U+FF0E and U+FF61 are lawful IDNA dot separators.
    // Retain one between hostname labels, never a terminal Chinese stop,
    // and never a prose separator inside a path/query/fragment.
    if (hostDots.test(raw[i]) && i<authorityEnd &&
        /[\p{L}\p{N}]/u.test(raw[i-1]??'') &&
        /[\p{L}\p{N}]/u.test(raw[i+1]??'')) {
      // A terminal bare ASCII domain/IP or localhost followed immediately
      // by CJK text is conventionally prose (example.com。后文). Keep
      // true IDNA separators in Unicode labels, undotted labels, or a
      // host with an explicit URL path/query/fragment. Explicit Markdown
      // remains the unambiguous way to author an otherwise ambiguous IRI.
      const prior=raw.slice(schemeLength,i);
      const completeAsciiHost=/^(?:[a-z0-9-]+\.)+[a-z]{2,63}(?::\d+)?$/i.test(prior) ||
        /^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?$/.test(prior) || /^localhost(?::\d+)?$/i.test(prior);
      const cjkFollowing=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(raw[i+1]??'');
      if(!(completeAsciiHost&&cjkFollowing&&authorityEnd===raw.length))continue;
    }
    // CommonMark escapes ASCII punctuation only. A literal backslash
    // immediately before CJK punctuation is prose, not an HTTP URL suffix;
    // an intended URL backslash is percent-encoded or explicitly delimited.
    let cut=i;
    while(cut>schemeLength&&raw[cut-1]==='\\') cut--;
    return cut;
  }
  return raw.length;
}

function validDestination(raw) {
  try {
    const url = new URL(/^www\./i.test(raw) ? 'http://'+raw : raw);
    // WHATWG permits certain non-DNS punctuation inside malformed hosts
    // (e.g. an accidentally consumed Markdown "**"). A generated bare
    // HTTP link needs a real non-empty hostname or bracketed IPv6 address.
    return /^https?:$/.test(url.protocol) &&
      (/^[a-z0-9_.-]+$/i.test(url.hostname) || /^\[[0-9a-f:.]+\]$/i.test(url.hostname)) &&
      /[a-z0-9]/i.test(url.hostname);
  } catch { return false; }
}

function generatedRaw(node, source) {
  if (!node.position || node.type !== 'link' || node.title != null ||
      node.children?.length !== 1 || node.children[0].type !== 'text') return null;
  const start = node.position.start.offset, end = node.position.end.offset;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  const raw = source.slice(start, end);
  if (!urlStart.test(raw) || node.children[0].value !== raw ||
      !(node.url===raw || /^www\./i.test(raw)&&node.url==='http://'+raw)) return null;
  return raw;
}

function guardedFragment(source, base, depth) {
  if (!source) return [];
  if (depth>=24) return [{type:'text',value:source,position:spanPosition(base,source.length)}];
  const tree = markdownToMdast(source,{features:parseFeatures});
  if (tree.children.length !== 1 || tree.children[0].type !== 'paragraph' ||
      !tree.children[0].children.every(node=>safeInline(node,source))) {
    return [{type:'text',value:source,position:spanPosition(base,source.length)}];
  }
  function protectSiblings(nodes) {
    const output=[];
    for(let i=0;i<nodes.length;i++){
      const node=nodes[i],fixed=repairWithTail(node,source,nodes.slice(i+1,i+9),depth);
      if(fixed){
        output.push(...fixed.replacements);
        if(fixed.consumed){i+=fixed.consumed;if(fixed.remainder)output.push(fixed.remainder);}
      } else output.push({...node,...(node.children?{children:protectSiblings(node.children)}:{})});
    }
    return output;
  }
  return protectSiblings(tree.children[0].children).map(node=>shift(node,base));
}

function repair(node, source, depth=0, trailing='') {
  const raw = generatedRaw(node,source);
  if (!raw) return null;
  const schemeLength = raw.match(/^https?:\/\//i)?.[0].length ?? 0;
  const cut = boundary(raw,schemeLength);
  const prefix = raw.slice(0,cut);
  const valid = validDestination(prefix);
  if (cut===raw.length && valid) return null;
  const start=node.position.start, position=spanPosition(start,prefix.length);
  const first = prefix ? (valid ? {
    type:'link', url:/^www\./i.test(prefix)?'http://'+prefix:prefix, title:null,
    children:[{type:'text',value:prefix,position}], position,
  } : {type:'text',value:prefix,position}) : null;
  const suffix = raw.slice(cut)+trailing;
  const rest = guardedFragment(suffix,{...start,offset:start.offset+cut,column:start.column+cut},depth+1);
  return [...(first?[first]:[]),...rest];
}

// GFM may leave closing Markdown delimiters in following inline siblings.
// Borrow a small, contiguous span of already-safe phrasing only when its
// original source demonstrably supplies a missing emphasis closure. Avoid
// reparsing unrelated links, images, raw HTML, new lines or long prose.
function repairWithTail(node,source,following,depth=0){
  const replacements=repair(node,source,depth);
  if(!replacements)return null;
  const emphasisCount=nodes=>nodes.reduce((count,n)=>count+(['strong','emphasis','delete'].includes(n.type)?1:0)+emphasisCount(n.children??[]),0);
  const unparsedDelimiter=nodes=>nodes.some(n=>n.type==='text'&&/[*_~]/.test(n.value)||n.type!=='link'&&unparsedDelimiter(n.children??[]));
  const safeSibling=n=>['text','strong','emphasis','delete','inlineCode'].includes(n.type)&&(n.children??[]).every(safeSibling);
  if(!unparsedDelimiter(replacements))return {replacements,consumed:0};
  let tail='',expectedOffset=node.position.end.offset,borrowedEmphasis=0;
  for(let i=0;i<Math.min(following.length,8);i++){
    const next=following[i];
    if(!next?.position||next.position.start.offset!==expectedOffset||!safeSibling(next))break;
    const rawNext=source.slice(next.position.start.offset,next.position.end.offset);
    if(/[\r\n]/.test(rawNext)||tail.length+rawNext.length>256)break;
    if(next.type==='text'&&rawNext===next.value){
      for(const marker of rawNext.matchAll(/(?:\*{1,3}|_{1,3}|~{2})/g)){
        const consumed=marker.index+marker[0].length;
        const repaired=repair(node,source,depth,tail+rawNext.slice(0,consumed));
        if(repaired&&emphasisCount(repaired)>emphasisCount(replacements)+borrowedEmphasis){
          const remainder=next.value.slice(consumed);
          const start={...next.position.start,offset:next.position.start.offset+consumed,column:next.position.start.column+consumed};
          return {replacements:repaired,consumed:i+1,remainder:remainder?{type:'text',value:remainder,position:{start,end:next.position.end}}:null};
        }
      }
    }
    tail+=rawNext;expectedOffset=next.position.end.offset;
    borrowedEmphasis+=emphasisCount([next]);
  }
  return {replacements,consumed:0};
}

export const safeBareUrlBoundaries = {
  name:'horace-safe-bare-url-boundaries',
  options:{position:true},
  link(node,ctx) {
    const index=ctx.indexOf(node);
    const following=Number.isInteger(index)?ctx.parent(node)?.children.slice(index+1,index+9)??[]:[];
    const fixed=repairWithTail(node,ctx.source,following);
    if(!fixed)return;
    for(let i=0;i<fixed.consumed;i++){
      const remainder=i===fixed.consumed-1&&fixed.remainder;
      ctx.replaceNode(following[i],remainder?[remainder]:[]);
    }
    ctx.replaceNode(node,fixed.replacements);
  },
};
