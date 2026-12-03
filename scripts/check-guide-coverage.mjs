// Fails the build when a LIVE sidebar option has no section in the User Guide.
// Source of truth for the sidebar: lib/navigation/menuSections.ts (not components/Sidebar.tsx, which is unused).
// Rule: every non-commented menu item with an href must be linked from the guide
// (app/(dashboard)/help/page.tsx) with a <NavPath ... href="<that route>" />.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const menu = readFileSync(join(root, 'lib/navigation/menuSections.ts'), 'utf8');
const guide = readFileSync(join(root, 'app/(dashboard)/help/page.tsx'), 'utf8');

const items = [];
for (const line of menu.split('\n')) {
  if (line.trim().startsWith('//')) continue;
  const id = (line.match(/\bid:\s*'([^']+)'/) || [])[1];
  const href = (line.match(/\bhref:\s*'([^']+)'/) || [])[1];
  if (id && href) items.push({ id, href });
}

// Help Desk is for internal (non-admin) users and the guide itself is the tenant admin's, so it is exempt.
const EXEMPT = new Set(['help-desk']);
const problems = items
  .filter((i) => !EXEMPT.has(i.id))
  .filter((i) => !guide.includes(`href="${i.href}"`) && !guide.includes(`href='${i.href}'`))
  .map((i) => `MISSING  ${i.id} (${i.href}) is not documented in the User Guide`);

console.log(`User Guide coverage: ${items.length} sidebar options, ${items.length - problems.length} documented`);
if (problems.length) {
  console.error('\n' + problems.join('\n'));
  console.error('\nAdd a section with a NavPath to that route in app/(dashboard)/help/page.tsx, then run again.');
  process.exit(1);
}
