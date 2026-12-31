import {loadProjectPublicationModel, projectHref} from '../../src/utils/projectPublication';
export async function GET(){
  const {listed}=await loadProjectPublicationModel();
  const paths=['/','/projects/','/archive/','/lab/',...listed.map(projectHref)];
  return new Response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(path=>'<url><loc>https://horacech.github.io'+path+'</loc></url>').join('')+'</urlset>');
}
