import type { EffectiveProject } from './projectPublication';

// Both the browse page and the links at the end of a project use this exact
// partition. Never infer neighbours from routable (which may include hidden work).
export function buildProjectSections(listedProjects: readonly EffectiveProject[]) {
  const isPrimaryMaturity = (maturity: string) => !['planned', 'archive'].includes(maturity);
  const isPublicStatus = (status: string) => !['planned', 'archived'].includes(status);

  const selectedProjects = new Set<EffectiveProject>();
  const selectProjects = (predicate: (project: EffectiveProject) => boolean) => {
    const matchingProjects = listedProjects.filter(
      (project) => !selectedProjects.has(project) && predicate(project),
    );
    matchingProjects.forEach((project) => selectedProjects.add(project));
    return matchingProjects;
  };

  return [
    {
      id: 'featured',
      eyebrow: 'Featured',
      title: 'Featured',
      description: 'Inspectable public work with concrete scope and evidence.',
      projects: selectProjects(
        (project) =>
          project.entry.data.visibility === 'public' &&
          project.entry.data.featured &&
          isPrimaryMaturity(project.entry.data.maturity) &&
          isPublicStatus(project.entry.data.status),
      ),
    },
    {
      id: 'ai-workflow',
      eyebrow: 'Systems',
      title: 'AI-assisted Workflow Systems',
      description: 'Public tools and workflows that can be inspected directly.',
      projects: selectProjects(
        (project) =>
          project.entry.data.visibility === 'public' &&
          project.entry.data.portfolioArea === 'ai-workflow' &&
          project.entry.data.maturity !== 'learning-system' &&
          isPrimaryMaturity(project.entry.data.maturity) &&
          isPublicStatus(project.entry.data.status),
      ),
    },
    {
      id: 'learning',
      eyebrow: 'Research',
      title: 'Learning / Research Systems',
      description: 'Structured learning systems and research organization work, not completed engineering claims.',
      projects: selectProjects((project) => project.entry.data.maturity === 'learning-system'),
    },
    {
      id: 'engineering',
      eyebrow: 'Engineering',
      title: 'Engineering / Robotics',
      description: 'Robotics, control, and embodied systems work with public technical evidence.',
      projects: selectProjects(
        (project) =>
          project.entry.data.visibility === 'public' &&
          ['robotics', 'embodied-ai', 'course-project'].includes(project.entry.data.portfolioArea) &&
          project.entry.data.maturity !== 'learning-system' &&
          isPrimaryMaturity(project.entry.data.maturity) &&
          isPublicStatus(project.entry.data.status),
      ),
    },
    {
      id: 'mechanical-design',
      eyebrow: 'Design',
      title: 'Mechanical Design',
      description: 'Mechanical design work with shareable CAD, images, constraints, or engineering documentation.',
      projects: selectProjects(
        (project) =>
          project.entry.data.visibility === 'public' &&
          project.entry.data.portfolioArea === 'mechanical-design' &&
          isPrimaryMaturity(project.entry.data.maturity) &&
          isPublicStatus(project.entry.data.status),
      ),
    },
    {
      id: 'secondary',
      eyebrow: 'Archive',
      title: 'Secondary / Archive',
      description: 'De-emphasized entries, planned documentation areas, and supporting context.',
      projects: selectProjects(
        (project) =>
          project.entry.data.visibility === 'secondary' || ['planned', 'archive'].includes(project.entry.data.maturity),
      ),
    },
  ].filter((section) => section.projects.length > 0);
}
