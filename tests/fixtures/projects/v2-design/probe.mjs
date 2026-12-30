import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const repo=resolve(process.argv[2]||'.');
const file=p=>pathToFileURL(join(repo,p)).href;
const {managed}=await import(file('tests/publication/managedProject.mjs'));
const {loadProjects}=await import(file('tests/publication/astroProjects.mjs'));
const {createProjectPublicationModel}=await import(file('src/utils/projectPublication.ts'));
const f=JSON.parse(readFileSync(new URL('fixtures.json',import.meta.url)));
const base='44dffdfbe424df822da1d37ff7ad011bfabd1d8a';
const head=execFileSync('git',['-C',repo,'rev-parse','HEAD'],{encoding:'utf8'}).trim();execFileSync('git',['-C',repo,'merge-base','--is-ancestor',base,head]);
const dir=join(repo,'src/content/projects');const files=readdirSync(dir).filter(s=>s.endsWith('.md')).sort();
const docs=files.map(p=>readFileSync(join(dir,p),'utf8'));assert.equal(files.length,7);
const adjud=JSON.parse(readFileSync(join(repo,'tests/fixtures/projects/v1/adjudicated.json')));assert.equal(adjud.cases.length,56);
for(const c of adjud.cases)assert.equal(managed(c.markdown),c.adminReader,c.id);
assert(docs.every(s=>managed(s)),'Existing raw documents fail exact managed-v1 reader');
process.chdir(repo);const observed=loadProjects({corpus:docs});assert(Array.isArray(observed.corpus));const m=createProjectPublicationModel(observed.corpus);
assert.deepEqual([m.all.length,m.routable.length,m.listed.length],[7,6,6]);
const onlyKeys=(o,req=[],opt=[])=>!!o&&Object.getPrototypeOf(o)===Object.prototype&&req.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>[...req,...opt].includes(k));
const t=(v,n)=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
const md=o=>'---\n'+Object.entries(o).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n')+'\n---\nSynthetic fixture.\n';
const extra=['projectType','license','version','relatedArticles','reproduction'];
// Typed post-parse proposal probe, not a YAML input writer; do not use in an application.
function valid(d){
 const core=Object.fromEntries(Object.entries(d).filter(([k])=>!extra.includes(k)));
 const extKinds=['video','benchmark'];
 if(Array.isArray(core.evidence))core.evidence=core.evidence.map(e=>extKinds.includes(e?.type)?{...e,type:'other'}:e);
 if(!managed(md(core)))return false;
 if('projectType' in d&&!['hardware-system','software-tool','research-experiment'].includes(d.projectType))return false;
 if('license' in d&&!(onlyKeys(d.license,['scope','spdx'])&&['code','hardware','documentation'].includes(d.license.scope)&&['MIT','Apache-2.0','CERN-OHL-P-2.0','CC-BY-4.0'].includes(d.license.spdx)))return false;
 if('version' in d&&!t(d.version,64))return false;
 if('relatedArticles' in d&&!(Array.isArray(d.relatedArticles)&&d.relatedArticles.length<=20&&d.relatedArticles.every(e=>onlyKeys(e,['label','url'])&&t(e.label,120)&&f.allowlistedArticleURLs.includes(e.url))&&new Set(d.relatedArticles.map(x=>x.url)).size===d.relatedArticles.length))return false;
 if('reproduction' in d){const v=d.reproduction;if(!(onlyKeys(v,['status'],['evidenceUrl'])&&['partial','hardware-dependent','not-applicable','reproducible'].includes(v.status)))return false;
 if(v.status==='reproducible'&&!('evidenceUrl' in v))return false;
 if('evidenceUrl' in v&&(!f.approvedEvidenceURLs.includes(v.evidenceUrl)||!d.evidence?.some(e=>e.url===v.evidenceUrl)))return false;}
 if(d.evidence?.some(e=>extKinds.includes(e.type)&&!f.approvedEvidenceURLs.includes(e.url)))return false;
 if(d.images?.some(e=>!f.imagePaths.includes(e.src)))return false;
 return true;
}
for(const c of f.cases){const d={...f.base,...c.patch};const group=c.other?[d,c.other]:[d];
 const ok=group.every(valid)&&new Set(group.map(x=>x.id)).size===group.length&&new Set(group.map(x=>x.slug)).size===group.length;
 assert.equal(ok,c.ok,c.id);
 if(c.expectedViews){const model=createProjectPublicationModel([{id:'synthetic.md',data:{...d,date:new Date(d.date)}}]);assert.deepEqual([...(model.routable.length?['detail']:[]),...(model.listed.length?['listed']:[])],c.expectedViews,c.id);}
}
const counts={revision:head, v1ArchivedManagedCases:56, unchangedActualV1Records:7,publishedRoutes:m.routable.length,listed:m.listed.length,unpublished:m.all.length-m.routable.length,typedProposalCases:f.cases.length};console.log(JSON.stringify(counts,null,2));
