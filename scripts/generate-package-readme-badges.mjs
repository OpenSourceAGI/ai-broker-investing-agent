// Shared badge-row helper for packages/<name>/README.md.
// Keep package READMEs in sync with this pattern (codecov, CI, npm, license, git).
//
// Usage (print one row):
//   node scripts/generate-package-readme-badges.mjs investing --dir packages/investing --license prosper --npm

const REPO = 'OpenSourceAGI/ai-broker-investing-agent'
const DOCS = 'https://docs.autoinvestment.broker/'
const BRANCH = 'master'

const LICENSE_BADGES = {
  prosper: {
    href: `https://github.com/${REPO}/blob/${BRANCH}/LICENSE.md`,
    img: 'https://img.shields.io/badge/license-PROSPER-blue',
    alt: 'PROSPER license',
  },
  mit: {
    href: `https://github.com/${REPO}/blob/${BRANCH}/LICENSE.md`,
    img: 'https://img.shields.io/badge/license-MIT-green',
    alt: 'MIT license',
  },
  kuest: {
    href: '#license',
    img: 'https://img.shields.io/badge/license-Kuest%20MIT%2BCommons-orange',
    alt: 'Kuest MIT + Commons Clause',
  },
}

/**
 * @param {{
 *   npmName: string,
 *   dir: string,
 *   license?: 'prosper' | 'mit' | 'kuest' | 'none',
 *   npm?: boolean,
 *   tech?: string[],
 * }} opts
 */
export function buildBadges(opts) {
  const {
    npmName,
    dir,
    license = 'prosper',
    npm = true,
    tech = ['Bun', 'TypeScript'],
  } = opts

  const lic = LICENSE_BADGES[license]
  const techBadges = tech
    .map((t) => {
      const map = {
        Bun: '<img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" />',
        TypeScript:
          '<img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />',
        Vitest:
          '<img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />',
        Vite: '<img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white" alt="Vite" />',
        Zod: '<img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" />',
        'Drizzle ORM':
          '<img src="https://img.shields.io/badge/Drizzle%20ORM-C5F74F?logo=drizzle&logoColor=white" alt="Drizzle ORM" />',
        Jest: '<img src="https://img.shields.io/badge/Jest-C21325?logo=jest&logoColor=white" alt="Jest" />',
        Express:
          '<img src="https://img.shields.io/badge/Express-000000?logo=express&logoColor=white" alt="Express" />',
        React:
          '<img src="https://img.shields.io/badge/React-20232A?logo=react&logoColor=white" alt="React" />',
        LangChain:
          '<img src="https://img.shields.io/badge/LangChain-1C3C3C?logoColor=white" alt="LangChain" />',
        MCP: '<img src="https://img.shields.io/badge/MCP-412991?logoColor=white" alt="MCP" />',
      }
      return map[t] || `<img src="https://img.shields.io/badge/${encodeURIComponent(t)}-555" alt="${t}" />`
    })
    .join(' ')

  const npmRow = npm
    ? `    <a href="https://www.npmjs.com/package/${npmName}"><img src="https://img.shields.io/npm/v/${npmName}.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/${npmName}"><img src="https://img.shields.io/npm/dm/${npmName}.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/${npmName}"><img src="https://img.shields.io/npm/dt/${npmName}.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/${npmName}"><img src="https://img.shields.io/npm/types/${npmName}" alt="TypeScript types" /></a>`
    : `    <img src="https://img.shields.io/badge/npm-private%20workspace-lightgrey" alt="Private workspace package" />`

  const licenseBadge = lic
    ? `    <a href="${lic.href}"><img src="${lic.img}" alt="${lic.alt}" /></a>`
    : ''

  return `<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="${DOCS}"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/${REPO}"><img src="https://codecov.io/gh/${REPO}/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/${REPO}/actions/workflows/test.yml"><img src="https://github.com/${REPO}/actions/workflows/test.yml/badge.svg?branch=${BRANCH}" alt="CI status" /></a>
${licenseBadge}
    <br />
${npmRow}
    <br />
    <a href="https://github.com/${REPO}/stargazers"><img src="https://img.shields.io/github/stars/${REPO}" alt="GitHub Stars" /></a>
    <a href="https://github.com/${REPO}/issues"><img src="https://img.shields.io/github/issues/${REPO}?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/${REPO}/pulls"><img src="https://img.shields.io/github/issues-pr/${REPO}?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/${REPO}/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/${REPO}?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/${REPO}/discussions"><img src="https://img.shields.io/github/discussions/${REPO}" alt="GitHub Discussions" /></a>
    <a href="https://github.com/${REPO}/commits/${BRANCH}/"><img src="https://img.shields.io/github/last-commit/${REPO}/${BRANCH}.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/${REPO}/tree/${BRANCH}/${dir}"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    ${techBadges}
</p>
<!-- template-git-repo:badges:end -->`
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('generate-package-readme-badges.mjs')) {
  const npmName = process.argv[2]
  if (!npmName) {
    console.error('Usage: node scripts/generate-package-readme-badges.mjs <npmName> [--dir packages/x] [--license prosper|mit|kuest|none] [--private] [--tech Bun,TypeScript,Vitest]')
    process.exit(1)
  }
  const args = process.argv.slice(3)
  const get = (flag) => {
    const i = args.indexOf(flag)
    return i >= 0 ? args[i + 1] : undefined
  }
  console.log(
    buildBadges({
      npmName,
      dir: get('--dir') || `packages/${npmName}`,
      license: get('--license') || 'prosper',
      npm: !args.includes('--private'),
      tech: (get('--tech') || 'Bun,TypeScript,Vitest').split(','),
    }),
  )
}
