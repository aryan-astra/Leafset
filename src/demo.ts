import { project } from './project'
import { templates } from './templates'
import { library, persist } from './storage'

export async function examples() {
  const projects = await library()
  if (projects.length || localStorage.leafsetDemoSeeded) return projects
  const samples = [
    ['Engineering resume', 'Engineering resume'],
    ['Field notes', 'Blank document'],
    ['Shade and Surface Heat', 'Research paper'],
  ]
  for (const [name, key] of samples) {
    const p = project(name, templates[key], 'main.tex')
    if (key === 'Research paper') {
      p.files = {
        ...p.files,
        'references.bib':
          '% Sample bibliography\n@book{lamport1994,\n  author = {Leslie Lamport},\n  title = {LaTeX: A Document Preparation System},\n  year = {1994},\n  publisher = {Addison-Wesley}\n}\n',
      }
    }
    await persist(p)
  }
  localStorage.leafsetDemoSeeded = '1'
  return library()
}
export async function simulate(route: string, data: unknown) {
  if (route === 'models')
    return {
      models: [
        { slug: 'demo-fast', displayName: 'Demo · Fast' },
        { slug: 'demo-reason', displayName: 'Demo · Reasoning' },
      ],
    }
  if (route === 'edit' || route === 'ask') {
    const { target, request } = data as { target: string; request: string }
    const examples = [
      ['This example paper introduces a method for', 'We present a method for'],
      ['Tree shade changes throughout the day.', 'Tree shade varies during the day.'],
      ['We ask how', 'We investigate how'],
      ['Start writing here.', 'Add the first paragraph here.'],
      ['Your name', 'Your Name'],
      ['Your Name', 'Your full name'],
    ]
    const match = examples.find(([before]) => target.includes(before))
    const change =
      route === 'edit' &&
      match &&
      !/explain|derive|summari|what|why|check|\?/.test(request.toLowerCase())
    return {
      text: JSON.stringify(
        change
          ? {
              note: 'Sample revision for review. No model was called.',
              edits: [{ before: match[0], after: match[1] }],
            }
          : {
              note: 'Demo response · The sample compares two surface temperatures. The paired difference is $\\Delta T = T_{\\mathrm{sun}} - T_{\\mathrm{shade}}$. Try “Tighten the writing” in the research paper for a reviewable change.',
              edits: [],
            },
      ),
    }
  }
  return { status: 'connected', sharing: true }
}
