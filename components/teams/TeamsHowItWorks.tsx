'use client';

import { useEffect, useState } from 'react';
import { CircleHelp, ChevronDown } from 'lucide-react';
import { markHintSeen, wasHintSeen } from '@/components/ui/first-time-hint';
import { Collapse } from '@/components/ui/collapse';

const HINT_KEY = 'teams-how-it-works-v1';

interface Block {
  title: string;
  text: string;
  example: string;
}

/** Plain-language guide to the whole Teams module, one rule + one example each. */
const BLOCKS: Block[] = [
  {
    title: 'What is a team?',
    text: 'A team is a group of users with an optional team lead. Teams let you see who used how many units.',
    example: 'Team "Chennai Hiring": Priya (lead), Ravi, Anu.',
  },
  {
    title: 'One user, one team',
    text: 'A user can belong to only one team at a time. To add them to another team, remove them from the first one.',
    example: 'Ravi is in Team A. He is greyed out when you build Team B until he is removed from Team A.',
  },
  {
    title: 'How units are counted',
    text: 'A unit is counted for the team the user was in at the moment they used it. Moving a user never moves their past usage.',
    example: 'Ravi uploads 10 resumes in Team A, then moves to Team B and uploads 3. Team A = 10, Team B = 3, Ravi total = 13.',
  },
  {
    title: 'Moving a user',
    text: 'Remove the user from the old team, then add them to the new one. Both steps are saved in the History tab with the time.',
    example: 'History: "Member Removed: Ravi, Team A" then "Member Added: Ravi, Team B".',
  },
  {
    title: 'Deactivated users',
    text: 'A deactivated user stays in the team and still counts towards its size until an admin removes them. They show as Inactive, and a banner lists them.',
    example: 'Team has 5 members, 1 inactive: it shows "5 members (1 inactive)". Remove the inactive one to free the seat.',
  },
  {
    title: 'Deleting a team',
    text: 'Members become unassigned. Past usage stays in the usage history; after deletion their new usage does not count for any team.',
    example: 'Delete Team A: Ravi and Anu are unassigned and can be added to another team.',
  },
  {
    title: 'Who sees what',
    text: 'Admins see every team and the History tab. Other users see only the teams they belong to or created.',
    example: 'A recruiter in Team B sees Team B only, not Team A.',
  },
  {
    title: 'The four tabs',
    text: 'Teams: create and manage teams. Usage: units per team and per member. Analytics: charts over a date range. History: who was added, removed or changed, and when.',
    example: 'Need proof of when Ravi changed teams? Open History.',
  },
];

/**
 * "How Teams work" guide. Opens by itself on the first visit, then stays one click
 * away behind the button so a new user (or a returning one) can read it again.
 */
export default function TeamsHowItWorks() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // localStorage is browser-only, so it is read after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(!wasHintSeen(HINT_KEY));
  }, []);

  const toggle = () => {
    // Opening or closing counts as having seen it: it will not pop open again.
    markHintSeen(HINT_KEY);
    setOpen((v) => !v);
  };

  return (
    <section className="mb-4" aria-label="How Teams work">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="teams-how-it-works"
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium text-brand-blue transition-colors motion-reduce:transition-none hover:bg-brand-blue/10"
      >
        <CircleHelp className="h-4 w-4" aria-hidden />
        How Teams work
        <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      <Collapse open={open}>
        <div
          id="teams-how-it-works"
          className="mt-2 grid gap-3 rounded-xl bg-brand-blue/[0.04] p-3 ring-1 ring-brand-blue/15 sm:grid-cols-2 dark:bg-brand-blue/10"
        >
          {BLOCKS.map((b) => (
            <div key={b.title} className="min-w-0 rounded-lg bg-white p-3 text-sm shadow-sm dark:bg-slate-900">
              <p className="font-semibold text-gray-900 dark:text-slate-50">{b.title}</p>
              <p className="mt-1 text-gray-700 dark:text-slate-300">{b.text}</p>
              <p className="mt-2 rounded-md bg-gray-50 px-2 py-1.5 text-xs text-gray-600 dark:bg-slate-800 dark:text-slate-400">
                <span className="font-medium text-gray-700 dark:text-slate-300">Example: </span>
                {b.example}
              </p>
            </div>
          ))}
        </div>
      </Collapse>
    </section>
  );
}
