'use client';

interface Block {
  title: string;
  text: string;
  example: string;
}

/** Plain-language guide to the whole Teams module, one rule + one example each. */
const BLOCKS: Block[] = [
  {
    title: 'What is a team?',
    text: 'A team is a group of users with one optional team lead. Teams show who used how many units, and the lead sees their team\'s performance.',
    example: 'Team "Chennai Hiring": Priya (lead), Ravi, Anu.',
  },
  {
    title: 'Creating a team',
    text: 'Give it a name (up to 60 characters, must be unique) and an optional description (up to 500). Then pick the members. Your plan may limit how many teams you can have and how big each can be; the limits show at the top of the page.',
    example: '"Chennai Hiring" is taken? Try "Chennai Hiring – Tech".',
  },
  {
    title: 'One user, one team',
    text: 'A user can be in only one team at a time. People with no team are listed under Unassigned.',
    example: 'Ravi is in Team A, so Ravi is greyed out when you build Team B.',
  },
  {
    title: 'Moving and adding people',
    text: 'Use "Move to team" on a member to switch teams in one step, or "Add to team" on an unassigned user. Tick several people to add, move or remove them together.',
    example: 'Tick Ravi and Anu in Unassigned → "Add to team…" → Team B.',
  },
  {
    title: 'The team lead',
    text: 'Only an admin can choose or change the lead, and the lead must be a member. If the lead is removed, moved to another team or deactivated, the team simply has no lead until an admin picks one.',
    example: 'Priya moves to Team B → Team A shows "No lead" until an admin chooses a new one.',
  },
  {
    title: 'How units are counted',
    text: 'A unit counts for the team the user was in when they used it. Moving a user never moves their past usage.',
    example: 'Ravi uploads 10 resumes in Team A, moves to Team B and uploads 3 more: Team A = 10, Team B = 3, Ravi = 13.',
  },
  {
    title: 'Deactivated users',
    text: 'A deactivated user stays in the team as an Inactive member and still counts towards its size until an admin removes them. If they were the lead, they stop being lead automatically.',
    example: '"5 members (1 inactive)" — remove the inactive one to free the seat.',
  },
  {
    title: 'Deleting a team',
    text: 'The team leaves the list and its members become unassigned. Its history and past usage are kept.',
    example: 'Delete Team A: Ravi and Anu move to Unassigned and can join another team.',
  },
  {
    title: 'Who is told',
    text: 'People get an in-app notification when they are added, removed or moved, made lead or no longer lead, or when their team is deleted. You are never notified about your own action.',
    example: 'An admin moves Ravi to Team B → Ravi gets a notification about the move.',
  },
  {
    title: 'Who sees what',
    text: 'Admins see and manage every team. Other users see the teams they belong to or created, and only their history. What you can create or change depends on your role\'s permissions.',
    example: 'A recruiter in Team B sees Team B only, not Team A.',
  },
  {
    title: 'The four tabs',
    text: 'Teams: your teams, plus the Members and Unassigned lists. Team Usage: units per team and per member. Analytics: charts over a date range. Teams History: every change, who made it and when.',
    example: 'Need proof of when Ravi changed teams? Open Teams History and pick Ravi.',
  },
  {
    title: 'Reading the history',
    text: 'Filter by team, by who made the change, by event or by date (Today, Last 7 days, Last 30 days, This month or Custom). To find changes made to someone, type their name in the search box. Bulk changes are grouped into one line you can expand, and lead changes read like "Asha → Priya".',
    example: '"5 members added to Sales by Priya" — expand it to see the names.',
  },
];

/** "How Teams work" tab: the whole module explained, one rule + one example per card. */
export default function TeamsHowItWorks() {
  return (
    <section aria-labelledby="teams-how-it-works-title">
      <h2 id="teams-how-it-works-title" className="tf-section-title">How Teams work</h2>
      <p className="mt-1 tf-body-secondary">Everything about teams in plain words, with an example for each.</p>
      <div className="mt-4 grid gap-3 rounded-xl bg-brand-blue/[0.04] p-3 ring-1 ring-brand-blue/15 sm:grid-cols-2 dark:bg-brand-blue/10">
        {BLOCKS.map((b) => (
          <div key={b.title} className="min-w-0 rounded-lg bg-white p-3 text-sm shadow-sm dark:bg-slate-900">
            <h3 className="font-semibold text-gray-900 dark:text-slate-50">{b.title}</h3>
            <p className="mt-1 text-gray-700 dark:text-slate-300">{b.text}</p>
            <p className="mt-2 rounded-md bg-gray-50 px-2 py-1.5 text-xs text-gray-600 dark:bg-slate-800 dark:text-slate-400">
              <span className="font-medium text-gray-700 dark:text-slate-300">Example: </span>
              {b.example}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
