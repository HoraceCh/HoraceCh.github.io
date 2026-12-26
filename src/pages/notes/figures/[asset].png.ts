// Only effective, routable notes can cause an image to exist in the public build.
import type { APIRoute } from 'astro';
import { loadNotePublicationModel } from '../../../utils/notePublication';
import { diagramInputs } from '../../../diagrams/reader.mjs';
import { prepareMermaid, diagramImage, saveFixture } from '../../../diagrams/mermaid.mjs';
export async function getStaticPaths() {
  const model=await loadNotePublicationModel(), paths=new Map<string,any>();
  for(const note of model.routable)for(const block of diagramInputs(note.source.body??'')){
    if(block.kind!=='mermaid')continue;
    const meta=await prepareMermaid(block.source);
    if(process.env.NOTES_DIAGRAM_WRITE_CACHE==='1')await saveFixture(block.source);
    if(meta.ok)for(const theme of ['light','dark']){
      const id=meta.key+'-'+theme;
      paths.set(id,{params:{asset:id},props:{meta,theme}});
    }
  }
  return [...paths.values()];
}
export const GET: APIRoute=async({props})=>new Response(new Uint8Array(await diagramImage(props.meta,props.theme)),{headers:{'Content-Type':'image/png'}});
