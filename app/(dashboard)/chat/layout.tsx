'use client';

import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';

/**
 * Frame for /chat — Chat as its own page (it used to be a tab in the Teams
 * group, under /organization/team-chat, which now redirects here).
 *
 * Kept mounted across the page's own loading state, so the card and breadcrumb
 * stay put while the conversations load. The chat window fills the viewport
 * height and scrolls inside itself (its message list); on very short screens
 * (phone landscape) that would leave it ~0px tall, so there the frame grows to
 * its content and the page scrolls to a screen-tall chat window instead.
 */
export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const fill = 'flex flex-1 min-h-0 flex-col [@media(max-height:700px)]:flex-none';

  return (
    <main className="flex h-full min-h-0 flex-1 flex-col overflow-x-clip bg-white xl:bg-slate-50 dark:bg-slate-900 xl:dark:bg-slate-950 [@media(max-height:700px)]:h-auto [@media(max-height:700px)]:flex-none">
      <div className={`mx-auto w-full max-w-[1400px] ${fill}`}>
        {/* Page panel, much tighter than the standard one so the chat window gets the room: 6px on phones, 8px from sm. */}
        <div className={`my-0 xl:my-2 w-full rounded-none xl:rounded-2xl bg-white shadow-none xl:shadow-2xl p-1.5 sm:p-2 dark:bg-slate-900 ${fill}`}>
          <PageBreadcrumb
            className="mb-1.5 shrink-0 sm:mb-2"
            items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Team Chats' }]}
          />
          <PageHelp id="team-chat" summary="Chat with your team members, one to one or in team groups." tips={["Teams holds your team group chats; Direct messages are one-to-one chats. Messages arrive instantly.", "You can delete your own message for everyone within 24 hours of sending it."]} className="!mb-2 shrink-0" />
          {/* The chat window is the panel, edge to edge; the border frames it. */}
          <div className={`overflow-hidden rounded-xl border border-gray-200 bg-white p-0 dark:border-slate-700 dark:bg-slate-900 ${fill}`}>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
