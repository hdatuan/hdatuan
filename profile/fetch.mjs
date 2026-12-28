import sharp from 'sharp';
import { readJson, save, json, projectKey } from './io.mjs';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is unset. Skipping the GitHub statistics fetch.');
  process.exit(0);
}

const config = await readJson('profile/config.json');
async function query(document, variables, allowMissing = false) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: document, variables }),
    signal: AbortSignal.timeout(45_000)
  });
  if (!response.ok) throw new Error('GitHub GraphQL HTTP ' + response.status);
  const { data, errors = [] } = await response.json();
  for (const error of errors) {
    if (!(allowMissing && error.type === 'NOT_FOUND')) throw new Error(error.message);
  }
  return data;
}

const pageFields = 'pageInfo { hasNextPage endCursor }';
async function* pages(request) {
  let cursor = null;
  do {
    const result = await request(cursor);
    yield result;
    if (!result.pageInfo.hasNextPage) return;
    if (!result.pageInfo.endCursor || result.pageInfo.endCursor === cursor)
      throw new Error('GitHub returned an invalid pagination cursor.');
    cursor = result.pageInfo.endCursor;
  } while (cursor);
}

const login = config.username;
const { user } = await query(`query($login:String!) {
  user(login:$login) {
    avatarUrl(size:512)
    contributionsCollection {
      startedAt endedAt totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar { weeks { contributionDays { date weekday contributionCount contributionLevel } } }
    }
  }
}`, { login });

const languageFields = `edges { size node { name } } ${pageFields}`;
const repositoryFields = `id nameWithOwner isFork visibility owner { login } stargazerCount
  languages(first:50,orderBy:{field:SIZE,direction:DESC}) { ${languageFields} }`;
const repos = new Map();
for (const source of [
  'repositories(privacy:PUBLIC,ownerAffiliations:[OWNER],first:30,after:$cursor)',
  'repositoriesContributedTo(privacy:PUBLIC,includeUserRepositories:true,first:30,after:$cursor)'
]) {
  const getPage = async cursor => (await query(`query($login:String!,$cursor:String) {
    user(login:$login) { entries:${source} { nodes { ${repositoryFields} } ${pageFields} } }
  }`, { login, cursor })).user.entries;
  for await (const page of pages(getPage)) {
    for (const repo of page.nodes) if (repo.visibility === 'PUBLIC') repos.set(repo.id, repo);
  }
}

const languages = new Map();
const repositories = [];
let stars = 0;
for (const repo of repos.values()) {
  const bytes = {};
  const getLanguages = async cursor => {
    if (!cursor) return repo.languages;
    return (await query(`query($id:ID!,$cursor:String!) {
      node(id:$id) { ... on Repository {
        languages(first:50,after:$cursor,orderBy:{field:SIZE,direction:DESC}) { ${languageFields} }
      } }
    }`, { id: repo.id, cursor })).node.languages;
  };
  for await (const page of pages(getLanguages)) {
    for (const { node, size } of page.edges) bytes[node.name] = size;
  }
  for (const [name, size] of Object.entries(bytes)) languages.set(name, (languages.get(name) ?? 0) + size);
  const owned = repo.owner.login.toLowerCase() === login.toLowerCase();
  if (owned) stars += repo.stargazerCount;
  repositories.push({ id: repo.id, name: repo.nameWithOwner, owned, fork: repo.isFork, languages: bytes });
}

const projectLanguages = {};
for (const project of config.projects) {
  const key = projectKey(project);
  const [owner, name] = key.split('/');
  const { repository } = await query(`query($owner:String!,$name:String!) {
    repository(owner:$owner,name:$name) { visibility primaryLanguage { name } }
  }`, { owner, name }, true);
  projectLanguages[key] = repository?.visibility === 'PUBLIC' ? repository.primaryLanguage?.name ?? null : null;
}

const collection = user.contributionsCollection;
const from = collection.startedAt.slice(0, 10);
const to = collection.endedAt.slice(0, 10);
const days = collection.contributionCalendar.weeks.flatMap(week => week.contributionDays)
  .filter(day => day.date >= from && day.date <= to).sort((a, b) => a.date.localeCompare(b.date));
if (!days.length) throw new Error('GitHub returned an empty contribution calendar.');

const snapshot = {
  username: login, from, to, days, repositories, projectLanguages,
  stats: {
    commits: collection.totalCommitContributions, prs: collection.totalPullRequestContributions,
    issues: collection.totalIssueContributions, stars, repos: repositories.length
  },
  languages: Object.fromEntries(languages)
};
if (config.avatar.source === 'github') {
  const photo = await fetch(user.avatarUrl, { signal: AbortSignal.timeout(30_000) });
  if (!photo.ok) throw new Error('GitHub avatar HTTP ' + photo.status);
  await save(config.avatar.file, await sharp(Buffer.from(await photo.arrayBuffer())).png().toBuffer());
}
await save('profile/assets/project-languages.json', json(projectLanguages));
await save('profile/data/github.json', json(snapshot));
console.log(`Fetched ${days.length} calendar days and ${repositories.length} distinct public repositories.`);
