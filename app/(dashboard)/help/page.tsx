'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Book,
  Search,
  FileText,
  ChevronRight,
  Briefcase,
  Upload,
  Users,
  ClipboardCheck,
  BarChart3,
  CreditCard,
  Settings,
  MessageCircle,
  ArrowLeft,
  Clock,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  Info,
  ArrowRight,
  Zap,
  LifeBuoy,
  Sparkles,
  Bot,
  ListChecks,
  Send,
  ShieldCheck,
  X,
  Key,
  Palette,
  Lock,
  Building2,
  ArrowUp,
  ListTree,
  type LucideIcon,
} from 'lucide-react';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { IconButton } from '@/components/ui/icon-button';

/* ─────────────────────────────────────────────────────────────────────────────
   Help Center / User Guide.

   Every article describes the app AS IT IS — labels, limits and rules are the
   ones the UI and backend actually use (button text in quotes is the exact
   label). When a module changes, update its article here; a guide that names a
   button that no longer exists is worse than no guide.
   ───────────────────────────────────────────────────────────────────────────── */


const H2 = ({ icon: Icon, children }: { icon?: LucideIcon; children: React.ReactNode }) => (
  <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-50 mb-4 flex items-center gap-2">
    {Icon && <Icon className="w-5 h-5 text-brand-blue flex-shrink-0" />}
    {children}
  </h2>
);

const Section = ({ title, icon, children, last = false }: { title: string; icon?: LucideIcon; children: React.ReactNode; last?: boolean }) => (
  <section className={last ? '' : 'mb-10'}>
    <H2 icon={icon}>{title}</H2>
    {children}
  </section>
);

const P = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <p className={`text-gray-600 dark:text-slate-400 leading-relaxed mb-4 ${className}`}>{children}</p>
);

const Step = ({ number, title, children }: { number: number; title: string; children: React.ReactNode }) => (
  <div className="flex gap-4 mb-6">
    <div className="flex-shrink-0 w-8 h-8 bg-brand-blue text-white rounded-full flex items-center justify-center text-sm font-semibold shadow-md shadow-brand-blue/25 ring-1 ring-white/10">
      {number}
    </div>
    <div className="flex-1 min-w-0">
      <h4 className="font-semibold text-gray-900 dark:text-slate-50 mb-2">{title}</h4>
      <div className="text-gray-600 dark:text-slate-400 leading-relaxed">{children}</div>
    </div>
  </div>
);

const Tip = ({ type = 'tip', children }: { type?: 'tip' | 'warning' | 'info'; children: React.ReactNode }) => {
  const styles = {
    tip: { bg: 'bg-brand-cyan/5', border: 'ring-1 ring-brand-cyan/20', icon: Lightbulb, iconColor: 'text-brand-cyan', label: 'Pro Tip' },
    warning: { bg: 'bg-brand-orange/5', border: 'ring-1 ring-brand-orange/20', icon: AlertTriangle, iconColor: 'text-brand-orange-deep', label: 'Important' },
    info: { bg: 'bg-brand-blue/5', border: 'ring-1 ring-brand-blue/15', icon: Info, iconColor: 'text-brand-blue', label: 'Note' },
  };
  const style = styles[type];
  const Icon = style.icon;
  return (
    <div className={`${style.bg} ${style.border} rounded-xl p-4 my-6`}>
      <div className="flex gap-3">
        <Icon className={`w-5 h-5 ${style.iconColor} flex-shrink-0 mt-0.5`} />
        <div className="min-w-0">
          <span className={`font-semibold ${style.iconColor} text-sm`}>{style.label}</span>
          <div className="text-gray-700 dark:text-slate-300 mt-1">{children}</div>
        </div>
      </div>
    </div>
  );
};

const FeatureItem = ({ children }: { children: React.ReactNode }) => (
  <li className="flex items-start gap-3 py-1.5">
    <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
    <span className="text-gray-700 dark:text-slate-300 min-w-0">{children}</span>
  </li>
);

const Features = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="space-y-0.5 mb-4">{items.map((item, i) => <FeatureItem key={i}>{item}</FeatureItem>)}</ul>
);

/** "Where to find it" breadcrumb. The last crumb links to the page when `href` is set. */
const NavPath = ({ items, href }: { items: string[]; href?: string }) => (
  <div className="mb-3 flex flex-wrap items-center gap-y-2">
    {items.map((item, i) => {
      const isLast = i === items.length - 1;
      const chip = isLast && href ? (
        <Link href={href} className="bg-brand-blue/10 text-brand-blue px-2 py-1 rounded tf-label hover:bg-brand-blue/15 inline-flex items-center gap-1">
          {item}
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      ) : (
        <span className="bg-gray-100 dark:bg-slate-800 px-2 py-1 rounded tf-label">{item}</span>
      );
      return (
        <span key={item} className="inline-flex items-center">
          {chip}
          {!isLast && <ChevronRight className="w-4 h-4 mx-1.5 text-gray-500 dark:text-slate-500" />}
        </span>
      );
    })}
  </div>
);

const CardGrid = ({ items, cols = 2 }: { items: [title: string, text: React.ReactNode][]; cols?: 2 | 3 }) => (
  <div className={`grid gap-3 mb-4 ${cols === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
    {items.map(([title, text]) => (
      <div key={title} className="p-4 border border-gray-200 dark:border-slate-700 rounded-lg min-w-0">
        <div className="font-medium text-gray-900 dark:text-slate-50 mb-1">{title}</div>
        <div className="tf-body-secondary">{text}</div>
      </div>
    ))}
  </div>
);

/** Two-or-more column reference table; cards on phones, a table from lg up. */
const RefTable = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => (
  <div className="mb-4">
    <div className={`overflow-hidden tf-card tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
      <table className="w-full">
        <thead className="bg-white dark:bg-slate-900">
          <tr>{head.map((h) => <th key={h} className="tf-th-cell text-left tf-th">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c} className={`tf-td ${c === 0 ? 'tf-row-name' : 'tf-body-secondary'}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <MobileRecordList>
      {rows.map((row, r) => (
        <MobileRecordCard
          key={r}
          title={row[0]}
          fields={row.slice(1).map((value, c) => ({ label: head[c + 1], value }))}
        />
      ))}
    </MobileRecordList>
  </div>
);

const Pills = ({ items }: { items: string[] }) => (
  <div className="flex flex-wrap gap-2 mb-4">
    {items.map((item) => (
      <span key={item} className="px-3 py-1 bg-gray-100 dark:bg-slate-800 rounded-full tf-body">{item}</span>
    ))}
  </div>
);

const StatusBand = ({ tone, label, text }: { tone: 'success' | 'warning' | 'muted'; label: string; text: React.ReactNode }) => {
  const toneClass = {
    success: 'bg-success-subtle ring-1 ring-success-line text-success-strong',
    warning: 'bg-warning-subtle ring-1 ring-warning-line text-warning-strong',
    muted: 'bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300',
  }[tone];
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 p-4 rounded-lg ${toneClass}`}>
      <div className="font-semibold sm:w-36 flex-shrink-0">{label}</div>
      <div className="text-sm min-w-0">{text}</div>
    </div>
  );
};


type Article = {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  readTime: string;
  icon: LucideIcon;
  /** Extra words the search box should match (labels, synonyms). */
  keywords: string;
  content: React.ReactNode;
};

const helpArticles: Record<string, Article> = {
  'getting-started': {
    id: 'getting-started',
    title: 'Getting Started with Talent72',
    subtitle: 'Find your way around and set up your hiring workflow',
    category: 'basics',
    readTime: '5 min',
    icon: Book,
    keywords: 'dashboard quick access navigation menu profile header units chat notifications bell first steps',
    content: (
      <>
        <Section title="Welcome to Talent72" icon={Zap}>
          <P>
            Talent72 is an AI-powered recruitment platform: create job descriptions, build a resume database,
            score and match candidates with AI, then evaluate them with AI Assessments and AI Interviews.
          </P>
        </Section>

        <Section title="Finding your way around" icon={ListChecks}>
          <CardGrid items={[
            ['Dashboard → Quick access', 'Tiles for Jobs, Resume Scoring, AI Talent Match, AI Assessments, AI Interviews, Resume Database, User Management and Teams.'],
            ['Profile menu (your name, top right)', 'Reports, Profile Settings, Upgrade Plans, Company Profile, Audit Log, Audit Trail (admins), User Guide, Take a Tour, Team Chats, Support Tickets and Sign Out.'],
            ['Units pill (header)', 'Shows how many units you have left. Open it to see each unit type, or click "Purchase Add-ons".'],
            ['Chat & notifications (header)', 'The chat icon opens Team Chat with its own unread badge; the bell shows system notifications.'],
          ]} />
          <NavPath items={['Dashboard']} href="/dashboard" />
          <Tip type="info">
            Items you cannot use are never hidden — they are greyed out, and hovering them tells you why (missing
            permission or not in your plan). Ask your account owner if you need access.
          </Tip>
        </Section>

        <Section title="First-time setup for the account admin" icon={Building2}>
          <P>If you are the person who opened the account, do these once, in this order. Each step links to its page.</P>
          <Step number={1} title="Fill in your company details">
            <NavPath items={['Profile menu', 'Company Profile']} href="/organization/company-profile" />
            <p>Add your company name, contact details and address, plus your GSTIN and billing state. These are printed on your invoices, so set them before your first payment.</p>
          </Step>
          <Step number={2} title="Check the roles">
            <NavPath items={['Organization', 'Role Management']} href="/organization/role-management" />
            <p>A role is a set of permissions. Use a built-in role, or create a custom role if someone needs different access (for example, billing only).</p>
          </Step>
          <Step number={3} title="Invite your users and make teams">
            <NavPath items={['Organization', 'User Management']} href="/organization/user-management" />
            <p>Click <strong>“Invite User”</strong>, enter the email and pick a role. Then group people into teams under <Link href="/organization/team-management" className="text-brand-blue hover:underline">Teams</Link>. Your plan decides how many users and teams you can have.</p>
          </Step>
          <Step number={4} title="Choose a plan">
            <NavPath items={['Profile menu', 'Upgrade Plans']} href="/subscription/current-plan" />
            <p>Compare plans, pick Monthly or Yearly and pay. You always see a price breakdown (price + 18% GST) before you pay.</p>
          </Step>
          <Step number={5} title="Buy extra units when you need them">
            <NavPath items={['Current Plan', 'Usage & Quotas']} href="/subscription/usage-quotas" />
            <p>When a unit type runs low you get an alert. Buy an add-on pack there. (Trial accounts must choose a plan before buying add-ons.)</p>
          </Step>
          <Step number={6} title="Know where billing lives">
            <p><strong>Billing History</strong> has your invoices and the status of each purchase; <strong>Usage History</strong> shows who used which units. Turn on two-factor login in <Link href="/settings/security" className="text-brand-blue hover:underline">Security Settings</Link>.</p>
          </Step>
          <Tip type="info">
            Units in plain words: <strong>RU</strong> = Resume Upload, <strong>RS</strong> = Resume Scoring, <strong>AS</strong> = Assessment, <strong>AIU</strong> = AI Interview. AI Talent Match is free.
          </Tip>
        </Section>

        <Section title="Quick start">
          <Step number={1} title="Complete your company profile">
            <NavPath items={['Profile menu', 'Company Profile']} href="/organization/company-profile" />
            <p>Add contact details, industry, company size, headquarters address and an About section.</p>
          </Step>
          <Step number={2} title="Invite your team">
            <NavPath items={['Dashboard', 'User Management']} href="/organization/user-management" />
            <p>Click <strong>“Invite User”</strong> and pick a role. They receive an email with a temporary password and set their own on first login.</p>
          </Step>
          <Step number={3} title="Create a job description">
            <NavPath items={['Dashboard', 'Jobs']} href="/recruitment/job-openings" />
            <p>Click <strong>“Create New Job”</strong>, let AI write it (or paste your own), review the extracted skills and publish.</p>
          </Step>
          <Step number={4} title="Upload resumes">
            <NavPath items={['Dashboard', 'Resume Database']} href="/recruitment/resume-database" />
            <p>Click <strong>“Upload Resume”</strong> — one file or up to 100 at once. AI extracts the candidate details.</p>
          </Step>
          <Step number={5} title="Find and evaluate candidates">
            <Features items={[
              <><strong>AI Talent Match</strong> — find the closest resumes for a job (free)</>,
              <><strong>Resume Scoring</strong> — a detailed AI score out of 10 per candidate</>,
              <><strong>AI Assessments</strong> and <strong>AI Interviews</strong> — invite shortlisted candidates</>,
            ]} />
          </Step>
        </Section>

        <Section title="Need more help?" last>
          <P className="mb-0">
            Raise a ticket from <Link href="/support-tickets" className="text-brand-blue hover:underline">Support Tickets</Link> or
            email <a href="mailto:support@talent72.ai" className="text-brand-blue hover:underline">support@talent72.ai</a>.
          </P>
        </Section>
      </>
    ),
  },

  'create-job-description': {
    id: 'create-job-description',
    title: 'How to Create a Job',
    subtitle: 'AI-generated or manual JDs, extraction, publishing and versions',
    category: 'recruitment',
    readTime: '7 min',
    icon: Briefcase,
    keywords: 'jd job opening job openings jobs list create new job ai generated manual extract review publish republish draft disable archive version must-have nice-to-have skills salary status tabs filter sort config configuration experience levels education levels industry types publishing limit quota bulk delete cannot delete in use export',
    content: (
      <>
        <Section title="Overview">
          <P>
            Every job description (JD) is the source for scoring, matching, assessments and AI interviews — the
            skills you mark as <strong>Must-Have</strong> and <strong>Nice-to-Have</strong> drive how candidates are evaluated.
          </P>
          <NavPath items={['Dashboard', 'Jobs']} href="/recruitment/job-openings" />
        </Section>

        <Section title="Creating a JD">
          <Step number={1} title="Click &quot;Create New Job&quot;">
            <p className="mb-3">Choose how to start:</p>
            <CardGrid items={[
              ['AI-Generated JD', 'Enter the job title and a short brief; AI writes a professional job description.'],
              ['Manual Input', 'Write or paste your own job description.'],
            ]} />
          </Step>
          <Step number={2} title="Extract">
            <p className="mb-3">AI reads the JD and fills in the structured details. Fields marked * are required:</p>
            <Pills items={['Must-Have Skills *', 'Nice-to-Have Skills', 'Must-Have / Nice-to-Have Additional Requirements', 'Experience *', 'Industry Type *', 'Locations *', 'Employment Type', 'Work Mode', 'Salary Range', 'Certifications', 'Domain Keywords']} />
            <p>Drag a skill (or use the arrow buttons) to move it between Must-Have and Nice-to-Have.</p>
          </Step>
          <Step number={3} title="Review">
            <p>Check everything, then click <strong>“Confirm &amp; Publish”</strong> — or <strong>“Save as Draft”</strong> to finish later.</p>
          </Step>
          <Step number={4} title="Publish">
            <p>Only <strong>Published</strong> jobs can be scored, matched, assessed or interviewed. Drafts are not offered anywhere else.</p>
          </Step>
        </Section>

        <Tip type="tip">
          Be precise with Must-Have skills: a candidate who fails any required criterion is a <strong>No Match</strong> in
          Resume Scoring. Put desirable-but-optional skills in Nice-to-Have.
        </Tip>

        <Section title="Private and shared notes">
          <RefTable head={['Field', 'Who sees it']} rows={[
            ['Additional Details', 'Visible to candidates'],
            ['Assessment Guidance', 'Visible to the assessment team'],
            ['Internal Recruiter Notes', 'Private'],
          ]} />
        </Section>

        <Section title="Editing and versions">
          <Features items={[
            'A JD that is not in use yet is edited in place.',
            <>A JD already used for scoring, matching, assessments or interviews cannot be changed — choose <strong>“Create New Version”</strong>. The new version starts as a draft; publishing it makes it the latest.</>,
            'A job can have at most 5 versions. Click "View Versions" on a row to see its version history.',
          ]} />
        </Section>

        <Section title="The Jobs list (Job Openings)">
          <P>
            The <strong>Jobs</strong> page (“Create and manage your job postings”) lists every job in your organisation. It is greyed out in the menu
            if your role has none of the job permissions (view, create, update or delete).
          </P>
          <NavPath items={['Recruitment', 'Jobs']} href="/recruitment/job-openings" />
          <CardGrid items={[
            ['Stat cards', 'Total Jobs, Published, Drafts and Archived — click a card to filter the list to it.'],
            ['Status tabs', <>All Jobs · Published · Draft · Disabled · Archived, plus an <strong>AI Generated</strong> / <strong>Manual</strong> toggle for how the JD was created.</>],
            ['Search, filters and sort', 'Filter by Location, Industry, Created by, Work Mode, Job Type, Experience, Version, Posted From and Posted To. Sort by Date Posted, Scored, Assessed, Interviewed, Job Title, Status or Industry Type.'],
            ['Per-job counts', 'Each job shows how many candidates are Scored, Assessed and Interviewed.'],
          ]} />
          <P>
            <strong>“Config”</strong> (next to Create New Job) opens <strong>Job Description Configuration</strong> with the Experience Levels,
            Education Levels and Industry Types lists that jobs use. Everyone can open it; without the Manage Settings permission it is read-only.
          </P>
          <Tip type="info">
            Every action has a permission. Without it the button stays visible but greyed, and hovering says what is missing — for example
            “You do not have permission to create job descriptions” on <strong>Create New Job</strong>.
          </Tip>
          <RefTable head={['When you…', 'What happens']} rows={[
            ['Click Disable Job', <>A confirmation, <strong>“Disable Job Description?”</strong>, lists what the JD will no longer be available for: AI Talent Match, Resume Scoring, Assessment and AI Interview. It says you can re-enable it at any time and no data is lost; confirm with “Yes, Disable”.</>],
            ['Click Re-enable JD', 'The job goes back to Published.'],
            ['Click Archive Job', <>“Archive Job?” explains the job will leave the active lists, stop new candidate flow, pause its AI Talent Match, Scoring, Assessments and AI Interviews and keep all data. Confirm with “Yes, Archive”; the job moves to Archived and its details, reports and history stay viewable.</>],
            ['Click Unarchive Job', 'The job goes back to Published.'],
            ['Click Delete Job', <>A confirmation says it cannot be undone. Deleting a later version removes that version only — earlier versions and what they were used in are kept. A job that is already used in Resume Scoring, Assessments, AI Talent Match or AI Interview cannot be deleted: <strong>“Cannot Delete Job Description”</strong> lists where it is active — click “I Understand” and disable it instead.</>],
            ['Edit a job that is in use', <><strong>“Cannot Edit Job Description”</strong> lists the modules using it. Choose <strong>“Create New Version”</strong>; if the job already has 5 versions the dialog says “Maximum versions reached”.</>],
            ['Publish when your plan’s limit is reached', <>A banner reads “Job publishing limit reached (used/limit)” with an <strong>Upgrade your plan</strong> link, and publishing is refused with “Job publishing quota exhausted. Please upgrade your plan.”</>],
          ]} />
          <Features items={[
            <>Tick jobs (<strong>Select All</strong>, or “Select all on this page”) to use the bulk bar: <strong>Disable Selected, Re-enable Selected, Archive Selected, Unarchive Selected, Export Selected, Delete Selected</strong>. Choose whether status changes apply to the <strong>Selected version</strong> or <strong>All versions</strong>.</>,
            'A bulk status change shows one summary at the end — for example “2 archived · 1 failed” — and only jobs in a matching status are eligible (only Published jobs can be disabled; only Archived jobs can be unarchived).',
            'A Draft only opens in the JD editor, so you need edit permission to open it from the list.',
          ]} />
        </Section>

        <Section title="Managing jobs" last>
          <RefTable head={['Action', 'What it does']} rows={[
            ['Edit / View', 'Open the JD (icons on each row)'],
            ['View Scored · AI Talent Match · Score Resumes', 'Jump straight to that job in each module (row ⋮ menu)'],
            ['Invite Assessment · Invite AI Interview', 'Available on published jobs'],
            ['Disable Job / Re-enable JD', 'Stop using a job without archiving it'],
            ['Archive Job / Unarchive Job', 'Move closed positions out of the way'],
            ['Delete Job', 'Permanent — if the JD is in use, disabling is recommended instead'],
            ['Export Selected', 'Tick jobs and export them (bulk bar)'],
          ]} />
        </Section>
      </>
    ),
  },

  'upload-parse-resumes': {
    id: 'upload-parse-resumes',
    title: 'How to Upload & Manage Resumes',
    subtitle: 'Resume Database, uploads, duplicates, versions and folders',
    category: 'recruitment',
    readTime: '6 min',
    icon: Upload,
    keywords: 'resume database my resumes shared database upload bulk pdf doc docx file size duplicate overwrite new version folder archive download zip english',
    content: (
      <>
        <Section title="Overview">
          <NavPath items={['Dashboard', 'Resume Database']} href="/recruitment/resume-database" />
          <CardGrid items={[
            ['My Resumes', 'Resumes you uploaded, organised in your own folders.'],
            ['Shared Database', 'Resumes shared across your organisation — searchable by anyone with access.'],
          ]} />
        </Section>

        <Section title="Uploading">
          <Step number={1} title="Click &quot;Upload Resume&quot; (My Resumes tab)">
            <p>Pick <strong>Single Upload</strong> or <strong>Bulk Upload</strong>, choose a folder, then drag &amp; drop or browse.</p>
          </Step>
          <Step number={2} title="AI parses each resume">
            <p>Name, email, phone, location, experience, skills, education, work history and more are extracted automatically.</p>
          </Step>
          <RefTable head={['Rule', 'Limit']} rows={[
            ['File types', 'PDF, DOC, DOCX (TXT and RTF are not accepted)'],
            ['File size', 'Up to 3 MB per file'],
            ['Bulk upload', 'Up to 100 resumes at a time'],
            ['Language', 'English resumes only — upload an English version'],
            ['Units', '1 Resume Storage unit per resume (refunded if the upload is rejected)'],
          ]} />
          <Tip type="tip">
            Text-based PDFs with standard fonts parse best. Scanned images and heavily designed layouts lose detail.
          </Tip>
        </Section>

        <Section title="Duplicates and versions">
          <P>If a resume for the same candidate already exists, you choose what happens:</P>
          <RefTable head={['Option', 'Result']} rows={[
            ['Discard New Resume', 'Keeps the existing resume; the new file is dropped'],
            ['Overwrite Existing Resume', 'Replaces the resume content with the new file'],
            ['Save as New Version (recommended)', 'Keeps both — the new file becomes the latest version'],
          ]} />
          <Features items={[
            'A candidate can have up to 5 resume versions.',
            'Each score stays linked to the resume version that was scored — scoring a new version never relabels older scores.',
            'Exact duplicate files are skipped automatically.',
          ]} />
        </Section>

        <Section title="Organising your database" last>
          <CardGrid items={[
            ['Folders', 'Create folders and subfolders (up to 3 levels) under My Folders; Upload to Folder, Rename or Delete from the folder menu.'],
            ['Archive', 'Archived resumes move to "Archived Resumes" and cannot be scored until unarchived.'],
            ['Search & filters', 'Search by name, email, phone, skills, title or company; filter by experience, location, education, company, notice period, upload date and source.'],
            ['Bulk actions', 'Tick resumes to Move to Folder, Score, Invite Assessment, Invite AI Interview, Download (ZIP), Archive or Delete.'],
          ]} />
        </Section>
      </>
    ),
  },

  'resume-scoring': {
    id: 'resume-scoring',
    title: 'Using Resume Scoring',
    subtitle: 'Score candidates against a job with an AI rating out of 10',
    category: 'recruitment',
    readTime: '7 min',
    icon: BarChart3,
    keywords: 'score resumes exact match partial match no match rating out of 10 required preferred criteria scorecard pdf download units rs',
    content: (
      <>
        <Section title="Overview">
          <P>
            Resume Scoring evaluates each candidate against every criterion in a job description and gives an
            <strong> Overall Rating out of 10</strong> with a <strong>match status</strong>, AI reasoning, strengths and weaknesses.
          </P>
          <NavPath items={['Dashboard', 'Resume Scoring']} href="/recruitment/resume-scoring" />
        </Section>

        <Section title="Scoring resumes">
          <Step number={1} title="Click &quot;Score Resumes&quot;">
            <p>Select a <strong>Published</strong> job (Drafts are not listed; Disabled and Archived jobs are greyed out). Use “View Versions” to pick a specific job version.</p>
          </Step>
          <Step number={2} title="Click &quot;Select Resumes&quot;">
            <p>Choose candidates from <strong>My Resumes</strong> or the <strong>Shared Database</strong> — or upload new ones right there; they are selected automatically.</p>
          </Step>
          <Step number={3} title="Click &quot;Score N Resumes&quot; and confirm">
            <p>Scoring runs in the background with a progress window you can minimise. Candidates already scored for that job are skipped; failed rows can be retried.</p>
          </Step>
          <P className="mb-0">You can also start scoring from a job’s ⋮ menu (<strong>Score Resumes</strong>) or from AI Talent Match results.</P>
        </Section>

        <Section title="Understanding the result">
          <P>Each criterion is rated 0–10; 6 or above is a pass. Criteria are either <strong>Required</strong> or <strong>Preferred</strong>:</P>
          <div className="space-y-3 mb-4">
            <StatusBand tone="success" label="Exact Match" text="Every Required criterion passes and their average is 8.0 or higher." />
            <StatusBand tone="warning" label="Partial Match" text="Every Required criterion passes but their average is below 8.0." />
            <StatusBand tone="muted" label="No Match" text="At least one Required criterion is below 6." />
          </div>
          <RefTable head={['Criterion type', 'Includes']} rows={[
            ['Always Required', 'Must-Have Skills, Must-Have Additional Requirements'],
            ['Required when marked mandatory on the JD', 'Experience Level, Education Level, Industry Type, Location'],
            ['Preferred', 'Job title, Job hopping, Nice-to-Have Skills and requirements'],
          ]} />
          <Tip type="info">
            Preferred criteria only add to the rating once every Required criterion has passed. Use the rating to
            prioritise, then read the AI reasoning before deciding.
          </Tip>
        </Section>

        <Section title="Working with scores" last>
          <Features items={[
            <>Stat cards <strong>All Scored · Exact Match · Partial Match · No Match</strong> filter the list; switch the view between <strong>Job</strong> and <strong>Candidates</strong>.</>,
            <>Each row shows the <strong>Job Version</strong> and the <strong>Resume Version</strong> that were scored.</>,
            <>Open a candidate for the <strong>Overview</strong> (AI Analysis, Strengths, Weaknesses) and the <strong>Score Table</strong> (rating, eligibility and reasoning per criterion).</>,
            <><strong>Download Scorecard</strong> (PDF), Share via Email, or “Download All Scorecards” for a job as a ZIP.</>,
            <>Invite straight from a score: <strong>Create / Send Assessment</strong> or <strong>Create / Send AI Interview</strong>.</>,
            <>Each resume scored uses <strong>1 Resume Scoring unit</strong>; failed scorings are refunded.</>,
          ]} />
        </Section>
      </>
    ),
  },

  'ai-talent-match': {
    id: 'ai-talent-match',
    title: 'Using AI Talent Match',
    subtitle: 'Find the closest candidates in your database — free',
    category: 'recruitment',
    readTime: '4 min',
    icon: Sparkles,
    keywords: 'run ai match find matches rank rating free no units shared database best candidates',
    content: (
      <>
        <Section title="Overview">
          <P>
            AI Talent Match scans your company’s <strong>Shared Database</strong> and ranks the resumes closest to a job.
            It is <strong>free</strong> — no units are used. Units are only used if you then score a matched resume.
          </P>
          <NavPath items={['Dashboard', 'AI Talent Match']} href="/recruitment/ai-talent-match" />
        </Section>

        <Section title="Running a match">
          <Step number={1} title="Click &quot;Run AI Match&quot;">
            <p>Pick a <strong>Published</strong> job (or use “AI Talent Match” from the job’s ⋮ menu and confirm “Yes, find matches”).</p>
          </Step>
          <Step number={2} title="Review the ranked candidates">
            <p>Only active, non-archived resumes are searched, and only the latest version of each candidate.</p>
          </Step>
        </Section>

        <Section title="Understanding results">
          <Features items={[
            <><strong>Matched Rating 1–10</strong> is relative to that run: the closest candidate gets 10. Bands: Rating 10 · Rating 9–7 · Rating Below 7.</>,
            <>Filter by rating, <strong>Scored Status</strong> (Scored / Not Scored) or experience; sort by rating, name, score or experience.</>,
            <>Use <strong>Run Again</strong> after adding resumes, or <strong>New AI Match</strong> for another job.</>,
          ]} />
          <Tip type="tip">
            The match rating shows similarity, not suitability. Score the top matches to get a full evaluation with strengths and gaps.
          </Tip>
        </Section>

        <Section title="Taking action" last>
          <CardGrid items={[
            ['Preview Resume', 'Open the candidate’s resume'],
            ['Score Resume / View Scorecard', 'Run Resume Scoring (1 unit), or open the existing score'],
            ['Invite Assessment / AI Interview', 'Send an evaluation to selected candidates'],
            ['Export', 'Download the matched candidates'],
          ]} />
        </Section>
      </>
    ),
  },

  'invite-candidates': {
    id: 'invite-candidates',
    title: 'Inviting Candidates',
    subtitle: 'The invite flow shared by AI Assessments and AI Interviews',
    category: 'evaluation',
    readTime: '4 min',
    icon: Send,
    keywords: 'invite send link excel csv manual email expiry resend revoke copy link track invites invitation status re-share reshare retake attempt attempts compare latest bulk re-share',
    content: (
      <>
        <Section title="One invite flow everywhere">
          <P>
            Whether you invite from a job, a scored candidate, AI Talent Match, the Resume Database or the assessment /
            interview itself, the same invite window opens with four steps:
          </P>
          <Pills items={['1. Choose version', '2. Add candidates', '3. Review candidates', '4. Send invite']} />
        </Section>

        <Section title="Adding candidates">
          <RefTable head={['Source', 'How']} rows={[
            ['Manual', 'Type full name and email, then "Add Candidate" (or press Enter)'],
            ['Excel upload', '.xlsx, .xls or .csv with Name and Email columns'],
            ['AI Talent Match / Scored Resumes', 'Pick from a job’s matched or scored candidates'],
            ['My Resumes / Shared Database', 'Pick from your resume database'],
          ]} />
          <P>Use the review filters (All, Selected, Not selected, Needs attention) to fix problems before sending.</P>
        </Section>

        <Section title="Sending">
          <Features items={[
            <>Edit the <strong>Email message</strong> — [Candidate Name] is filled in for each person.</>,
            <>Set <strong>Link expires in</strong>: 1, 3 or 7 days.</>,
            'Candidates already invited to that version are skipped — use Resend Email instead.',
            'Large batches send in the background; you can minimise the progress window.',
          ]} />
          <Tip type="info">
            Units are not used at invite time. One Assessment / AI Interview unit is used when the candidate actually starts.
          </Tip>
        </Section>

        <Section title="Tracking invites">
          <P>Open the assessment or interview and go to <strong>Invitation Status</strong>. Each candidate shows a timeline (Invited, Email Read, System Check, Started, Completed, Expired, Terminated…) and actions:</P>
          <Pills items={['Copy Link', 'View Results', 'Resend Email', 'Edit Email', 'Revoke invite']} />
        </Section>

        <Section title="Re-share: giving a candidate another attempt" last>
          <P>A candidate who completed or was terminated can be given a new attempt with <strong>Re-share</strong>. The popup shows their candidate ID, how many times they were re-shared before, and lets you pick a reason and when the new link expires.</P>
          <Features items={[
            <>Re-sharing holds <strong>1 unit</strong> from your available balance; it is used when the candidate starts, or released if the link expires. A re-share for a problem on our side is <strong>free</strong>.</>,
            <>To re-share many candidates at once, tick them in the Track popup (or use <strong>Completed / Terminated</strong> in the select menu) and click <strong>Re-share</strong>. It runs in the background — follow it in <strong>My Activities</strong>.</>,
          ]} />
          <P>Results lists show <strong>one row per candidate — their latest attempt</strong>, with an “Attempt N” tag. Opening a candidate always opens the latest attempt. At the top of the result:</P>
          <Features items={[
            <>One button per attempt with its <strong>score and status</strong> — click one (or use the <strong>← / →</strong> keys) to open that attempt’s full result. The tab you are on stays open.</>,
            <>On an earlier attempt the bar turns amber and reads <strong>“not the latest”</strong>, with <strong>View latest →</strong> and why that attempt was replaced (the re-share date, reason, and whether it was free).</>,
            <>The score change against the previous attempt (for example <strong>↑ +19 vs Attempt 1</strong>).</>,
            <><strong>Compare attempts</strong> shows every attempt side by side: score, rounds or skills, violations, time taken and how each attempt ended.</>,
            <>Reports and downloads of an earlier attempt are that attempt’s own, and their file names include the attempt number.</>,
          ]} />
        </Section>
      </>
    ),
  },

  'create-assessments': {
    id: 'create-assessments',
    title: 'Creating & Managing AI Assessments',
    subtitle: 'JD-based tests with technical, coding and HR rounds',
    category: 'evaluation',
    readTime: '8 min',
    icon: ClipboardCheck,
    keywords: 'assessment create ai assessment technical coding hr round mcq question pass mark 70 proctoring terminated results export pdf version duplicate 30 minutes',
    content: (
      <>
        <Section title="Overview">
          <P>
            AI Assessments generate questions from the job description. <strong>Every candidate receives a unique,
            freshly generated question set</strong>, so answers can’t be shared between candidates.
          </P>
          <NavPath items={['Dashboard', 'AI Assessments']} href="/recruitment/assessments" />
        </Section>

        <Section title="Creating an assessment">
          <Step number={1} title="Click &quot;Create AI Assessment&quot; and select a job">
            <p>Pick a published job (or “Create New Job”). The job’s version is recorded with the assessment.</p>
          </Step>
          <Step number={2} title="Configure the rounds">
            <RefTable head={['Round', 'What it covers']} rows={[
              ['Technical Round', 'Domain knowledge and job-specific skills — multiple-choice questions, plus some written answers when Coding is off'],
              ['Coding Round', 'Hands-on coding questions with hidden test cases; the candidate picks one of the languages you allow'],
              ['HR Round', 'Up to 5 questions from the HR Question Bank — informational, not scored'],
            ]} />
            <p className="mb-2">Turn on at least one round and split the percentages to total 100%. You can add topics with “Add Topic”.</p>
            <p>Difficulty follows the JD’s experience level, and the assessment is <strong>fixed at 30 minutes</strong>.</p>
          </Step>
          <Step number={3} title="Save as Draft or Publish">
            <p>After publishing, use <strong>Invite</strong> to send it to candidates — see <Link href="/help?article=invite-candidates" className="text-brand-blue hover:underline">Inviting Candidates</Link>.</p>
          </Step>
        </Section>

        <Section title="How it is scored">
          <Features items={[
            <>Pass / Fail is decided by the <strong>Technical and Coding</strong> rounds only; the pass mark is <strong>70</strong>.</>,
            'Unanswered questions score 0. Multiple-choice answers are checked against the answer key; coding answers by their test results.',
            'Written answers are evaluated by AI.',
          ]} />
        </Section>

        <Section title="What candidates go through">
          <Pills items={['Job & Consent', 'System Check', 'HR Questions (if on)', 'Assessment']} />
          <Tip type="warning">
            The assessment runs in full screen with camera proctoring. Switching tabs or windows, leaving full screen, or
            using the Windows / ⌘ key ends the assessment immediately — tell candidates before they start.
          </Tip>
        </Section>

        <Section title="Reviewing results" last>
          <Features items={[
            <>The <strong>Results</strong> tab lists every candidate with Tech and Coding scores, status and source; filter by Pass / Fail.</>,
            <>Open a candidate for per-round answers, the <strong>Recording</strong>, <strong>Violations</strong> and AI-Generated Candidate Insights.</>,
            <>Export results as <strong>CSV or Excel</strong>, or download candidate <strong>PDF reports</strong>.</>,
            <>Once anyone is invited, changing the content creates a <strong>new version</strong> (up to 5); <strong>Duplicate</strong> copies an assessment.</>,
            <>A re-shared candidate has several attempts: the list shows the latest, and the bar at the top of the result switches and compares attempts (see <strong>Inviting Candidates → Re-share</strong>).</>,
          ]} />
        </Section>
      </>
    ),
  },

  'ai-interviews': {
    id: 'ai-interviews',
    title: 'Running AI Interviews',
    subtitle: 'Voice interviews with Bina, our AI interviewer',
    category: 'evaluation',
    readTime: '8 min',
    icon: Bot,
    keywords: 'ai interview bina voice timed conversational clusters must-have nice-to-have weight hr round identity otp system check recording transcript violations recommended to hire proctoring risk',
    content: (
      <>
        <Section title="Overview">
          <P>
            In an AI Interview, <strong>Bina</strong> — Talent72’s AI interviewer — talks with the candidate, asks
            questions based on the job’s skills and adapts follow-ups to their answers. The candidate answers by speaking.
          </P>
          <NavPath items={['Dashboard', 'AI Interviews']} href="/recruitment/ai-interviews" />
        </Section>

        <Section title="Setting up an interview">
          <P>Click <strong>“Create AI Interview”</strong> and follow the four steps:</P>
          <Step number={1} title="Select JD">
            <p>Pick the published job the interview is for.</p>
          </Step>
          <Step number={2} title="Configure">
            <RefTable head={['Setting', 'Options']} rows={[
              ['Interview Mode', 'Timed (30 min, a time per question) or Conversational (30 min, the AI adapts) — plus 5 minutes buffer'],
              ['Must-To-Have / Nice-To-Have Skills', 'Give each a weight (minimum 10%); the weights must total 100%'],
              ['HR Round', 'Pick questions from the HR Question Bank, asked at the opening or the close'],
              ['Additional Settings', 'Introduction video (up to 1 min) and QR verification of the candidate’s room with a phone'],
            ]} />
          </Step>
          <Step number={3} title="Clusters">
            <p>Skills are grouped into clusters that plan which questions Bina asks. Skills are locked once clusters are generated.</p>
          </Step>
          <Step number={4} title="Preview & Publish">
            <p>Check the summary, publish, then invite candidates.</p>
          </Step>
        </Section>

        <Section title="What candidates go through">
          <Pills items={['Job Details & Consent', 'Identity (email OTP + photo)', 'System Check', 'Practice', 'Interview']} />
          <Features items={[
            'The system check covers webcam, microphone, internet, lighting, background noise and that only one person is visible.',
            'A desktop or laptop is required — mobile devices are not supported.',
            'If the camera or microphone drops, the interview pauses for up to 3 minutes before it ends.',
          ]} />
          <Tip type="warning">
            Like assessments, leaving the interview screen ends the interview. Ask candidates to close other apps first.
          </Tip>
        </Section>

        <Section title="Reviewing results" last>
          <Features items={[
            <>The <strong>Results</strong> tab shows Score, Result and <strong>Proctoring Risk</strong> (Clean, Low, Medium, High) for every candidate.</>,
            <>A candidate passes when their Must-Have score is at least <strong>6.0 / 10</strong> — the verdict reads “Recommended to Hire” or “Does Not Meet Requirements”.</>,
            <>Candidate tabs: <strong>Evaluation Report, Skill Breakdown, Question Analysis, Recording, Transcript, Violations</strong> and QR Verification.</>,
            <><strong>Download Report</strong> for the evaluation PDF; export the transcript as PDF or text.</>,
            'Terminated interviews do not get a final recommendation.',
            <>Each interview uses <strong>1 AI Interview unit</strong> when the candidate clicks Start Interview.</>,
            <>A re-shared candidate has several attempts: the list shows the latest, and the bar at the top of the result switches and compares attempts (see <strong>Inviting Candidates → Re-share</strong>).</>,
          ]} />
        </Section>
      </>
    ),
  },

  'hr-question-bank': {
    id: 'hr-question-bank',
    title: 'Using the HR Question Bank',
    subtitle: 'Reusable HR questions for assessments and interviews',
    category: 'evaluation',
    readTime: '2 min',
    icon: MessageCircle,
    keywords: 'hr question bank add question text answer yes no reusable informational not scored',
    content: (
      <>
        <Section title="Overview">
          <P>
            Keep a library of HR questions and reuse them in both AI Assessments and AI Interviews. HR answers are
            <strong> informational only — they are not scored</strong>; responses are shared with the recruiter for review.
          </P>
          <NavPath items={['AI Assessments or AI Interviews', 'HR Question Bank']} href="/recruitment/hr-question-bank" />
        </Section>

        <Section title="Adding questions" last>
          <Step number={1} title="Click &quot;Add Question&quot;">
            <p>Enter the question text.</p>
          </Step>
          <Step number={2} title="Choose an Answer Type">
            <p><strong>Text Answer</strong>, or <strong>Yes / No / Need to Explain More</strong>.</p>
          </Step>
          <P>You can also add a question while building an assessment (“Add Quiz”) or an AI Interview (“Add Question To HR Question Bank”). An assessment can include up to 5 HR questions.</P>
        </Section>
      </>
    ),
  },

  'team-management': {
    id: 'team-management',
    title: 'Managing Users, Roles & Teams',
    subtitle: 'Invite users, control access and work together',
    category: 'organization',
    readTime: '6 min',
    icon: Users,
    keywords: 'user management invite user role permissions admin recruiter billing manager viewer custom role reset password deactivate teams team chat channels direct messages user id',
    content: (
      <>
        <Section title="Inviting users">
          <NavPath items={['Dashboard', 'User Management']} href="/organization/user-management" />
          <Step number={1} title="Click &quot;Invite User&quot;">
            <p>Enter their details and choose a role — Invite stays disabled until a role is picked.</p>
          </Step>
          <Step number={2} title="They receive a temporary password by email">
            <p>On first login they are taken to <strong>Set your password</strong>, which shows the account’s email so they can confirm it’s theirs, and click <strong>“Activate account”</strong>.</p>
          </Step>
          <Tip type="info">If you’ve used every seat in your plan, the button changes to “Buy More Seats”.</Tip>
        </Section>

        <Section title="Roles and permissions">
          <P>Access comes entirely from a user’s role. The account owner always has full access.</P>
          <RefTable head={['Built-in role', 'Access']} rows={[
            ['Admin', 'Full access to all features and settings'],
            ['Recruiter', 'Day-to-day recruiting: jobs, resumes, scoring, assessments, interviews'],
            ['Billing Manager', 'Read-only billing, invoices and usage'],
            ['Viewer', 'View-only access across the platform'],
          ]} />
          <P>
            Built-in roles can’t be edited — <strong>duplicate</strong> one, or click <strong>“Create Role”</strong>, to build a custom role and
            switch individual permissions on or off per module (Job Description, Resume Scoring, Assessment, AI Interview, Billing and more).
          </P>
        </Section>

        <Section title="Roles & Permissions page">
          <P>
            “A role decides what people can do. Changing a role changes it for everyone who has that role.” It is the <strong>Roles &amp; Permissions</strong> tab
            next to Users on the User Management page. You need the Roles view or manage permission, or User Management access, to open it; changing roles needs the manage permission.
          </P>
          <NavPath items={['User Management', 'Roles & Permissions']} href="/organization/role-management" />
          <Features items={[
            <>Switch between <strong>Roles</strong> and <strong>Activity Log</strong> (role created, updated or deleted, user roles changed, permission updated — with who did it, when, and an <strong>Export</strong>).</>,
            <>Search roles, filter by <strong>All · System · Custom · Unused</strong>, and sort by Name A–Z, Most users or Fewest users. “Unused” roles are ones nobody has.</>,
            <>A counter shows “N of 25 roles used”. At the limit, <strong>Create Role</strong> and <strong>Duplicate</strong> are disabled until you delete an unused role.</>,
            <><strong>Compare</strong> shows two roles side by side (needs at least two roles); each role card shows how many areas have full or partial access.</>,
          ]} />
          <RefTable head={['Action', 'What it does']} rows={[
            ['Open a role', 'Read-only view of its access and the people who have it. System roles say “its access can’t be changed”.'],
            ['Create Role', 'Give it a name (required, must be unique), choose Start from “Blank (no access)” or copy an existing role, add an optional description (200 characters), choose what it can do and, optionally, the people who get it. Saving a role with no access asks you to confirm (“Create anyway”).'],
            ['Edit role', 'Custom roles only. Saving changes access right away for everyone who has the role. If only some of them should change, create a new role for them instead.'],
            ['Duplicate', 'Makes an editable copy of a role, including a system role — except Viewer, which can’t be copied.'],
            ['Delete role', 'Custom roles nobody has only. A system role cannot be deleted, and a role that people still have shows “Move them to another role first.” Deleting cannot be undone.'],
          ]} />
          <Tip type="info">
            Each person has one role, so giving someone a role from here replaces their current role.
            An older <strong>Permissions &amp; Roles</strong> screen (<code>/settings/permissions</code>) is not linked from the current menus;
            it only toggles individual permissions of custom roles, so use Roles &amp; Permissions instead.
          </Tip>
        </Section>

        <Section title="Managing a user">
          <RefTable head={['Action', 'What it does']} rows={[
            ['Activate / Deactivate', 'Turn access on or off without deleting the user'],
            ['Reset Password', 'Email a temporary password, or set one directly (optionally forcing a change on next login)'],
            ['Force password change', 'Signs them out and requires a new password at next login'],
            ['Edit User', 'Changing identity details is confirmed with a verification code'],
            ['Copy User ID', 'Each user has an ID like US-001 — quote it when contacting support'],
          ]} />
        </Section>

        <Section title="Teams and Team Chat" last>
          <CardGrid items={[
            ['Teams', '"Create Team", assign a Team Lead and members, and track each team’s hiring activity and unit usage.'],
            ['Team Chat', 'Open to everyone — public or private channels and direct messages, with online status, reactions, pinned messages and image attachments.'],
          ]} />
        </Section>
      </>
    ),
  },

  'company-profile': {
    id: 'company-profile',
    title: 'Company Profile',
    subtitle: 'Your organisation’s contact, company and headquarters details',
    category: 'organization',
    readTime: '3 min',
    icon: Building2,
    keywords: 'company profile organization organisation edit profile website industry company size founded year address city state country zip description about completeness logo use current location save changes',
    content: (
      <>
        <Section title="What it is">
          <P>
            Company Profile holds the details of your organisation — contact, company and headquarters information and an About text — with a
            <strong> Profile completeness</strong> percentage that shows what is still missing. Your logo comes from
            <strong> Branding &amp; White Label</strong> and is shown at the top.
          </P>
          <NavPath items={['Organization', 'Company Profile']} href="/organization/company-profile" />
          <Features items={[
            <>The page opens for the account owner, or for users whose role has the settings view, update or manage permission. Anyone else is sent back to the dashboard with “You do not have permission to access Company Profile”.</>,
            <>Editing needs the account owner or the general-settings permission; without it <strong>Edit Profile</strong> and the section edit buttons are greyed out.</>,
            'The Profile menu also has a Company Profile link.',
          ]} />
        </Section>

        <Section title="Editing the profile">
          <Step number={1} title="Click &quot;Edit Profile&quot;">
            <p>Or use the edit button on one section (Contact, Company details, Headquarters; <strong>“Update”</strong> on About) to jump straight to it.</p>
          </Step>
          <Step number={2} title="Fill in the fields">
            <RefTable head={['Field', 'Rule']} rows={[
              ['Company Name', 'Required, at least 2 characters'],
              ['Website', 'Must start with http:// or https://'],
              ['Contact Email · Phone', 'A valid email address; a valid phone number for the selected country'],
              ['Industry', 'Pick from the list; choose Other and “Specify your industry”'],
              ['Company Size', 'Pick a range, or “Enter custom value...” (for example 250 or 1000-2000)'],
              ['Founded', 'A four-digit year between 1800 and the current year'],
              ['Street Address · City · State · Country · ZIP / postal code', 'ZIP: 3–10 letters, numbers, spaces or dashes. “Use current location” fills the address from your device — check it before saving'],
              ['About the company', 'Up to 2000 characters'],
            ]} />
          </Step>
          <Step number={3} title="Click &quot;Save Changes&quot;">
            <p>The button stays disabled until something changes (“No changes to save”). <strong>Cancel</strong> discards your edits.</p>
          </Step>
          <Tip type="warning">
            Leaving with unsaved edits asks “Leave without saving?” / “Discard your changes?”. If another administrator saved the profile while you were editing, a banner warns
            “Saving will replace their changes” — click <strong>“Discard my edits &amp; reload”</strong> to start from their version.
          </Tip>
        </Section>
      </>
    ),
  },

  'general-settings': {
    id: 'general-settings',
    title: 'Profile Settings (General Settings)',
    subtitle: 'Your profile and photo — and the way to Security Settings and Legal & Compliance',
    category: 'organization',
    readTime: '3 min',
    icon: Settings,
    keywords: 'general settings profile settings account settings my profile picture photo full name phone time zone timezone header role security legal compliance view-only',
    content: (
      <>
        <Section title="What it is">
          <P>
            <strong>Profile Settings</strong> (the General Settings page) is where each person manages their own account. It is open to every user —
            no permission is needed to see it. The top of the page shows your photo (or initials), your name, email, role and job title, so you can
            see at a glance whose account it is. These update after you click <strong>Save Changes</strong>.
          </P>
          <NavPath items={['Settings', 'Profile Settings']} href="/settings/general-settings" />
          <RefTable head={['Menu item', 'Use it to']} rows={[
            ['My Profile', 'Update your name, phone, picture and time zone'],
            ['Security Settings', 'Change your password, set up 2FA and manage your active sessions'],
            ['Legal & Compliance', 'View the legal documents — greyed with a hover reason if you lack access'],
          ]} />
        </Section>

        <Section title="My Profile">
          <Features items={[
            <><strong>Profile photo</strong> — JPG or PNG up to 10 MB. A new or removed photo only counts after you click <strong>Save Changes</strong>; then it also shows in the page header.</>,
            <><strong>Full Name</strong> is required. <strong>Email Address</strong> cannot be changed. <strong>Role</strong> is shown, not editable — it is assigned in User Management.</>,
            <><strong>Time Zone</strong> — Auto-detect uses your device’s zone, or pick a fixed one. The ⓘ explains that dates and times are currently shown in India Standard Time (IST) for everyone.</>,
          ]} />
          <Tip type="warning">Leaving with unsaved edits asks you to stay or leave — click Stay, then Save Changes to keep them.</Tip>
        </Section>

        <Section title="Security Settings and Legal & Compliance" last>
          <Features items={[
            <><strong>Security Settings</strong> — open to everyone; see <Link href="/help?article=security-settings" className="text-brand-blue hover:underline">Security Settings</Link>.</>,
            <><strong>Legal &amp; Compliance</strong> — opens for the account owner or users who can manage settings.</>,
            <>Branding &amp; White Label and API Management are not linked from this menu in the current release; see <Link href="/help?article=branding-white-label" className="text-brand-blue hover:underline">Branding &amp; White Label</Link> and <Link href="/help?article=api-management" className="text-brand-blue hover:underline">API Management</Link>.</>,
          ]} />
        </Section>
      </>
    ),
  },

  'security-settings': {
    id: 'security-settings',
    title: 'Security Settings',
    subtitle: 'Password, two-factor authentication, session timeout and active sessions',
    category: 'support',
    readTime: '5 min',
    icon: Lock,
    keywords: 'security settings change password strength two-factor 2fa authenticator qr code secret key session timeout inactivity auto log out sso single sign-on active sessions revoke revoke all other sessions continue session',
    content: (
      <>
        <Section title="Where to find it">
          <NavPath items={['Settings', 'Profile Settings', 'Security Settings']} href="/settings/security" />
          <Features items={[
            'Opens for the account owner or users with the view-security-settings permission; the link is greyed out otherwise.',
            'Changing anything (password, 2FA, timeout, sessions) needs the manage-security-settings permission. Without it the controls are greyed with “You do not have permission to manage security settings”.',
          ]} />
        </Section>

        <Section title="Password">
          <Step number={1} title="Enter Current Password, New Password and Confirm New Password">
            <p>The new password needs at least 8 characters, must match the confirmation and must include 2 of: uppercase, lowercase, number, special character. A strength meter and checklist update as you type.</p>
          </Step>
          <Step number={2} title="Click &quot;Change Password&quot;">
            <p>You are told to log in again with the new password.</p>
          </Step>
        </Section>

        <Section title="Two-Factor Authentication">
          <Step number={1} title="Switch the toggle on">
            <p>Install an authenticator app (Google Authenticator, Microsoft Authenticator or Authy) and scan the QR code — or copy the secret key.</p>
          </Step>
          <Step number={2} title="Enter the 6-digit code and click &quot;Verify and Enable&quot;">
            <p>From then on, signing in asks for your password and then the current code. To turn it off, switch the toggle off and confirm with a current code.</p>
          </Step>
        </Section>

        <Section title="Session Timeout">
          <P>
            Choose how long you can be inactive before you are signed out: 15 minutes, 30 minutes, 1 hour, 2 hours, 8 hours or 24 hours. It saves as soon as you pick it
            (“Session timeout updated”) and applies to your account on every device.
          </P>
          <Features items={[
            'Activity means moving the mouse, clicking, typing, scrolling or touching the screen in Talent72 — an idle open tab still times out.',
            <>One minute before the end a countdown appears; click <strong>Continue Session</strong> to stay signed in.</>,
            'Anything unsaved, such as a half-filled form, may be lost when you are signed out.',
          ]} />
        </Section>

        <Section title="Single Sign-On (SSO)">
          <P>
            If your plan includes SSO, a card says so — but it cannot be switched on from this page. Ask your administrator to contact Talent72 support with your IT team’s details.
            Until then everyone signs in with email and password.
          </P>
        </Section>

        <Section title="Active Sessions" last>
          <Features items={[
            'Each session shows the device, location and when it was last active; yours is marked “Current session”.',
            <><strong>Revoke</strong> removes one session after you confirm “Revoke this session?”. <strong>Revoke All Other Sessions</strong> (then “Revoke All”) signs you out everywhere except this device.</>,
          ]} />
          <Tip type="warning">
            A revoked device that is already signed in can keep working until its current sign-in expires — up to 8 hours. If you don’t recognise a session,
            revoke it, change your password, turn on two-factor authentication and tell your administrator.
          </Tip>
        </Section>
      </>
    ),
  },

  'api-management': {
    id: 'api-management',
    title: 'API Management',
    subtitle: 'Create, rotate and delete the keys used to call the Talent72 API',
    category: 'organization',
    readTime: '3 min',
    icon: Key,
    keywords: 'api management api key create regenerate rotate delete revoke expiry never expires key prefix last used api access plan feature integration',
    content: (
      <>
        <Section title="Who can use it">
          <NavPath items={['Settings', 'API Management']} href="/settings/api-management" />
          <Features items={[
            <>It is a <strong>plan feature</strong> (“api_access”). If your plan does not include it, the page shows the plan-locked message and an <strong>Upgrade Plan</strong> link instead of your keys.</>,
            'Creating, regenerating and deleting keys needs the manage-API-management permission; without it those buttons are greyed with a hover reason.',
            'In the current release this page is not linked from the Profile Settings menu, so open it by its address.',
          ]} />
        </Section>

        <Section title="Creating a key">
          <Step number={1} title="Click &quot;Create API Key&quot;">
            <p>Enter a <strong>Key Name</strong> (required, for example “Production API Key”) and an optional <strong>Expiry</strong>: Never expires, 30 days, 90 days, 180 days or 1 year.</p>
          </Step>
          <Step number={2} title="Click &quot;Create Key&quot;, then copy the key">
            <p>The full key is shown once, under “Save this key now — you won’t be able to see it again!”. Copy it, store it safely and click <strong>Done</strong>.</p>
          </Step>
        </Section>

        <Section title="Managing keys" last>
          <P>Each key shows its name, status, a key prefix (you can copy it), Created, Last used and — if set — Expires dates.</P>
          <RefTable head={['Action', 'What happens']} rows={[
            ['Regenerate key', 'Confirm “Regenerate”: the current key stops working immediately and every integration using it must be updated with the new key.'],
            ['Delete key', 'Confirm “Delete”: any integration using the key stops working immediately. This cannot be undone.'],
          ]} />
          <Tip type="tip">Use one key per integration and a short expiry, so you can rotate or remove one without breaking the others.</Tip>
        </Section>
      </>
    ),
  },

  'branding-white-label': {
    id: 'branding-white-label',
    title: 'Branding & White Label',
    subtitle: 'Logo, brand colours and a custom domain for your candidate portal',
    category: 'organization',
    readTime: '4 min',
    icon: Palette,
    keywords: 'branding white label logo upload brand colors primary secondary color presets custom domain cname verify dns cloudflare preview career portal candidate portal',
    content: (
      <>
        <Section title="Who can use it">
          <NavPath items={['Settings', 'Profile Settings', 'Branding & White Label']} href="/settings/branding" />
          <Features items={[
            'Opens for the account owner or users with the view-branding permission; the link is greyed out otherwise.',
            'Changing branding needs the manage-branding permission; without it Save Changes, Upload Logo and the other controls are greyed with “You do not have permission to manage branding”.',
          ]} />
        </Section>

        <Section title="Setting it up">
          <Step number={1} title="Logo">
            <p>Click <strong>“Upload Logo”</strong>: PNG, SVG, JPG or WebP, up to 2 MB (200x200 px recommended). The upload is stored when it finishes (“Logo uploaded successfully”); use the remove icon to clear it. Your logo is also shown on the Company Profile page.</p>
          </Step>
          <Step number={2} title="Brand Colors">
            <p>Pick a <strong>Color Preset</strong> (Blue, Green, Purple, Orange) or set the <strong>Primary Color</strong> and <strong>Secondary Color</strong> yourself.</p>
          </Step>
          <Step number={3} title="Custom Domain">
            <p>Enter your <strong>Domain URL</strong> (for example careers.yourcompany.com), add the CNAME record shown under “DNS Setup Instructions” (Type, Name, Value) at your DNS provider, then click <strong>“Verify DNS”</strong> (<strong>“Re-verify”</strong> afterwards). A badge shows Verified or Not verified.</p>
          </Step>
          <Step number={4} title="Click &quot;Save Changes&quot;">
            <p>The button shows “Saved!” when your colours, domain and logo are stored.</p>
          </Step>
          <Tip type="warning">
            If your domain is on Cloudflare, verification fails while the proxy is on (“Cloudflare proxy detected — switch to DNS only”). In Cloudflare open DNS → Records,
            click the orange cloud so it turns grey (DNS only), wait about a minute and click Verify DNS again.
          </Tip>
        </Section>

        <Section title="Preview" last>
          <P>
            <strong>“Open Full Preview”</strong> shows a “Branded Career Portal Preview” of how candidates will see the portal. It uses sample content (such as example job titles), not your real jobs.
          </P>
        </Section>
      </>
    ),
  },

  'performance-reports': {
    id: 'performance-reports',
    title: 'Performance Reports',
    subtitle: 'How your own hiring is performing',
    category: 'basics',
    readTime: '4 min',
    icon: BarChart3,
    keywords: 'reports performance report profile menu funnel scored per job response time assessment pass rate resume sources time between stages export trend last 7 days 30 days 90 days year',
    content: (
      <>
        <Section title="Opening it">
          <NavPath items={['Profile menu', 'Reports']} href="/reports/performance-reports" />
          <P>The page needs the view-analytics permission; without it the row is greyed (“You do not have permission to view reports”). Everything on it is <strong>your own</strong> work — jobs you created, resumes you uploaded or scored, invites you sent. Only “Team avg” response time covers the whole company.</P>
          <P>Pick <strong>Last 7 days, 30 days, 90 days or Last year</strong>. The arrows compare with the previous period of the same length and stay blank when there is nothing earlier to compare.</P>
        </Section>

        <Section title="What each part means">
          <RefTable head={['Part', 'What it shows']} rows={[
            ['Active jobs', 'Your published jobs right now. It does not change with the range.'],
            ['Candidates scored', 'Resumes you scored in the range, and the average per job scored (only jobs you actually scored in the range count).'],
            ['Invites sent · Completed', 'Assessments and AI interviews you sent, and how many candidates completed in the range.'],
            ['Avg candidate response', 'Hours from your invite to the candidate starting. It counts candidates who started inside the range, compared with the Team avg.'],
            ['Hiring funnel', 'Resumes uploaded → Scored → Assessment invited / completed / passed → AI interview invited / completed. Each step counts activity inside the range, so a step can be higher than the one before it (for example older resumes scored now); the conversion % is then left blank.'],
            ['Top jobs', 'Up to seven of your jobs with activity in the range, with completion rate.'],
            ['Assessment performance', 'Per assessment: sent, completed, passed and pass rate. A candidate gets one attempt per invitation, and the link cannot be reused after completing.'],
            ['Resume sources · Time between stages', 'Where resumes came from, and the average days between upload, scoring, invite, start and completion.'],
          ]} />
        </Section>

        <Section title="Export" last>
          <P><strong>Export</strong> downloads every section above for the selected range. It needs the export-analytics permission; without it the button is greyed with a tooltip. If the page can’t load, click <strong>Try again</strong>.</P>
        </Section>
      </>
    ),
  },

  'subscription-billing': {
    id: 'subscription-billing',
    title: 'Understanding Your Subscription & Units',
    subtitle: 'Plans, units, add-ons, payments, invoices, refunds and disputes',
    category: 'billing',
    readTime: '10 min',
    icon: CreditCard,
    keywords: 'units credits plan upgrade downgrade current plan upgrade plans apply now queued trial expired locked add-on purchase usage quotas billing history invoice download refund history dispute payment disputes unit dispute request unit refund payment methods card default razorpay seats gst retry activation',
    content: (
      <>
        <Section title="How units work">
          <P>Your plan includes units for each AI feature. The <strong>units left</strong> pill in the header shows your total balance.</P>
          <RefTable head={['Unit', 'Used when', 'Refunded when']} rows={[
            ['Resume Storage', 'A resume is uploaded', 'The upload is rejected or fails'],
            ['Resume Scoring', 'A resume is scored against a job', 'Scoring fails'],
            ['Assessments', 'A candidate starts an assessment', '—'],
            ['AI Interviews', 'A candidate clicks Start Interview', '—'],
            ['AI Talent Match', 'Free — never uses units', '—'],
          ]} />
          <Tip type="tip">
            Inviting candidates and copying links don’t use units — only an actual start does.
          </Tip>
        </Section>

        <Section title="Current Plan">
          <P>
            <strong>Current Plan</strong> shows what you are on and lets you change it. The page itself is titled <strong>Upgrade Plans</strong>
            (the Profile menu’s “Upgrade Plans” opens the same page). The menu item needs the view-current-plan permission; changing a plan needs the
            <strong> Upgrade Plan</strong> permission — without it the plan buttons are greyed (“You do not have permission to change the subscription plan”).
            Starting a payment and restoring access after a downgrade need the same permission.
          </P>
          <Tip type="info">
            Every payment is checked against the plan price and your organisation before the plan is activated. If you see
            “The amount paid does not match the plan price” or “This payment was not made for your organisation”, the plan is not activated —
            contact support with your payment ID.
          </Tip>
          <NavPath items={['Subscription & Billing', 'Current Plan']} href="/subscription/current-plan" />
          <RefTable head={['Area', 'What you see']} rows={[
            ['Your Current Plan', 'Plan name, a status badge (for example Free Trial), tier, isolation (Dedicated Server, Dedicated Database or Schema Isolation), price, “Ends on” / “Trial ends”, Plan Start, “Ends on” or “Expired on”, “Ends in” and a progress bar.'],
            ['Your Plan Limits', 'Team Seats, Job Postings, Resume Storage, Resume Scores, Assessments and AI Interviews — plus the Plan Features you have and those Not included.'],
            ['Plan Expiring Soon · Plan Expired', 'Plans are prepaid; nothing is charged automatically. From 30 days before the end, click “Renew now” to continue. When the period ends the plan expires; buy it again to continue.'],
            ['Account Locked', 'Shown when a trial ended and payment was not completed — choose a plan and pay to continue.'],
            ['Payment Pending', 'Payment was received or started but the plan is not active yet (“Plan activation needs attention” / “Your new plan is being set up”).'],
            ['Pending Plan Changes', 'A paid plan change waiting to start: it shows Scheduled / Queued, Amount Paid, Billing and “Auto-applies: On plan expiry”.'],
          ]} />
        </Section>

        <Section title="Changing your plan">
          <Step number={1} title="Pick a plan">
            <p>Plans are grouped as Starter, Professional and Enterprise. Use the <strong>Monthly / Yearly</strong> toggle; each plan lists Max Users, Max Jobs, Resume Storage, Resume Scores, Assessments, AI Interviews and recording availability. Enterprise plans with custom pricing show <strong>“Contact Sales”</strong>.</p>
          </Step>
          <Step number={2} title="Click Choose Plan, Upgrade or Downgrade">
            <p>The card’s button reads “Current Plan” on your plan, “Yearly Not Available” / “Monthly Not Available” when that billing period is not offered, and “Upgrade Queued” / “Downgrade Queued” once one is waiting.</p>
          </Step>
          <Step number={3} title="Review the Billing Summary and pay">
            <p>It shows the price, Subtotal, GST (18%) and Total (incl. GST), and an optional <strong>Dedicated Database</strong> add-on. Click <strong>“Pay ₹…”</strong> to pay securely with Razorpay.</p>
          </Step>
          <Step number={4} title="Let it start, or apply it now">
            <p>A paid change is shown as “Upgrade Queued!” / “Downgrade Queued!” and starts automatically when your current plan expires. To switch immediately click <strong>“Apply Now”</strong>, tick <strong>“I accept the terms and conditions”</strong> and click <strong>“Apply Upgrade Now”</strong> (or “Apply Downgrade Now”).</p>
          </Step>
          <Tip type="warning">
            Applying now forfeits any remaining credits and unused quota on your current plan, gives no prorated refund, resets your billing cycle to today and cannot be undone.
          </Tip>
          <Features items={[
            'While a plan change is queued, apply it or let it activate before choosing a different plan (“A plan change is already in progress”).',
            '“Renew now” buys the same plan early. The new period starts when the current one ends, so no days are lost. A renewal cannot be applied early.',
            'A downgrade fails if you have more active users than the new plan allows — deactivate the stated number of users in User Management, then retry.',
          ]} />
        </Section>

        <Section title="Paying: price breakdown, past-due invoices and purchase status">
          <Features items={[
            <><strong>Price breakdown before every payment.</strong> Before you pay for a plan or add-on you see the price, GST (shown as 18% in total) and the total. Your invoice splits the GST into CGST + SGST (same state) or IGST (other state), based on your billing state in Company Profile.</>,
            <><strong>Past due.</strong> If an invoice is not paid on time, a red banner shows the invoice and amount with a <strong>“Pay now”</strong> button. Pay it to avoid suspension. While an invoice is past due, new plan and add-on purchases are blocked.</>,
            <><strong>Trial accounts</strong> can’t buy add-ons. Choose a plan first, then add units.</>,
            <><strong>One charge per action.</strong> Each upload, score, assessment or interview is charged once. If something fails and you retry, you are not charged twice.</>,
          ]} />
          <RefTable head={['Purchase status (Billing History)', 'What it means', 'What to do']} rows={[
            ['Paid', 'Payment done and the plan or units are added.', 'Nothing.'],
            ['Waiting to apply', 'We have your payment; the plan or units are still being added.', 'Wait a few minutes, or click Retry. A retry never charges you again.'],
            ['Failed — contact support', 'The purchase could not be completed.', 'If money was taken, contact support with your payment ID. Our team will either add what you bought or refund you. Refunds are not automatic.'],
            ['Refunded', 'The money has been sent back to you.', 'Banks can take a few working days to show it.'],
          ]} />
          <RefTable head={['Alert', 'Meaning']} rows={[
            ['Running low', 'A unit type is nearly used up. Buy an add-on or upgrade soon.'],
            ['No units left / used up', 'That feature stops until you add units. Other unit types still work.'],
          ]} />
        </Section>

        <Section title="The billing pages">
          <P>
            The Subscription &amp; Billing menu has one item, Current Plan. The other billing pages are tabs in the strip at the top of that page; a tab you lack permission for stays visible but greyed, with a hover reason.
          </P>
          <RefTable head={['Tab', 'Use it to']} rows={[
            ['Upgrade Plans', 'Compare and change plans (above)'],
            ['Usage & Quotas', 'See plan and add-on units used and remaining; buy add-ons'],
            ['Billing History', 'Find, view and download invoices; see billing reports'],
            ['Add-on Purchases', 'See extra units bought on top of the plan; retry a failed activation'],
            ['Refund History', 'Follow refunds issued to you'],
            ['Payment Disputes', 'See chargebacks raised against a payment'],
            ['Unit Disputes', 'Ask for units back after a platform problem (also a tab in Support Tickets)'],
            ['Payment Methods', 'Keep the cards you use'],
          ]} />
        </Section>

        <Section title="Usage & Quotas">
          <NavPath items={['Current Plan', 'Usage & Quotas']} href="/subscription/usage-quotas" />
          <Features items={[
            <>The <strong>Current Subscription</strong> card repeats your plan, then <strong>Usage &amp; Quotas</strong> (“Track your plan units and add-on units usage”) lists each module with Plan units, Add-on units and Remaining. Usage is deducted from the combined units.</>,
            <>A banner, “Some units are running low or used up”, and the badges <strong>Running low</strong> / <strong>No units left</strong> tell you when to add units.</>,
            <><strong>Add-on Units</strong> are extra unit packs. Click <strong>“Purchase Now”</strong>, pick a quantity (max 100 packs), check the Order Summary (pack size, quantity, subtotal, total incl. taxes) and click <strong>“Pay ₹…”</strong>. Add-ons activate instantly and are valid till your plan expires.</>,
            <>If a pack can’t be bought the button reads “Not in plan”, “Upgrade Plan” or “Renew Plan” (for example “Upgrade to a paid plan to purchase addons”).</>,
          ]} />
          <Tip type="info">
            If payment goes through but activation fails you see “Payment Captured — Check Add-on Purchases”. Open Current Plan → Add-on Purchases and click <strong>Activate now</strong> — it uses your existing payment, with no new charge.
          </Tip>
        </Section>

        <Section title="Payment Methods">
          <NavPath items={['Current Plan', 'Payment Methods']} href="/subscription/payment-methods" />
          <P>“Add and manage the cards used to pay for your plan.” Seeing the tab needs the view-payment-methods permission; adding, editing (setting a default) and deleting each have their own permission and are greyed with a hover reason without it.</P>
          <Step number={1} title="Click &quot;Add Payment Method&quot;">
            <p>Enter Cardholder Name, Card Number (13–19 digits), expiry month and year and CVV; billing address, city, ZIP code and country are optional.</p>
          </Step>
          <Step number={2} title="Click &quot;Add Card&quot;">
            <p>Tick <strong>“Set as default payment method”</strong> if wanted — the first card you add becomes the default anyway. Later use <strong>“Set as Default”</strong> on a card, or the delete icon (confirm “Delete Payment Method”; it cannot be undone).</p>
          </Step>
          <Tip type="warning">
            Cards added on this page are kept in this browser only — just the card type, last four digits, expiry and billing address, never the full number or CVV — so they do not follow you to another browser or device. Plan and add-on payments are made in the secure Razorpay checkout.
          </Tip>
        </Section>

        <Section title="Billing History">
          <NavPath items={['Current Plan', 'Billing History']} href="/subscription/billing-history" />
          <CardGrid items={[
            ['Invoices', 'Cards for Total Paid and Open / Pending. Search by invoice number, plan name or description, set From / To dates and filter by All Status, Paid, Open / Pending, Failed or Refunded. Click “View” to open the invoice page (“Back to Billing History” returns), or “Download Invoice” for the PDF.'],
            ['Reports', 'Charts of Monthly or Quarterly Billing Amount, Amount by Module and Invoices by Status; choose Group by, Year and Module.'],
          ]} />
          <Features items={[
            'Export (Excel or CSV) of the filtered invoices needs the account owner or the export-usage permission (“Your role can’t export billing records”).',
            'The invoice number can be copied from the list (“Invoice number copied”).',
          ]} />
        </Section>

        <Section title="Add-on Purchases">
          <NavPath items={['Current Plan', 'Add-on Purchases']} href="/subscription/add-on-purchases" />
          <P>“Extra units your organization bought on top of the plan.” Each purchase shows its invoice number, date, add-on, amount and an Activation column (Activated, Failed, Processing). Search by invoice number or add-on name, filter by activation and set From / To dates.</P>
          <Features items={[
            'A paid add-on that did not activate shows “Activate now” (no new charge), which needs the Upgrade Plan permission.',
            'Export (Excel or CSV) of the filtered purchases needs the account owner or the export-usage permission.',
          ]} />
        </Section>

        <Section title="Refund History and Payment Disputes">
          <NavPath items={['Current Plan', 'Refund History · Payment Disputes']} />
          <P>Both pages are read-only records — nothing is requested or filed from them.</P>
          <RefTable head={['Page', 'What it shows']} rows={[
            ['Refund History', <>Refunds issued to your account: Total Refunded, Completed and Pending cards; search and filter by status (Completed, Pending, Processing, Failed, Rejected) and dates. “View” opens Refund Details (method, reason, refund percentage, processed by, Razorpay Refund ID); “Download Receipt” saves it. Refunds appear when you cancel a subscription or request a refund. Export needs the export-usage permission. <Link href="/subscription/refund-history" className="text-brand-blue hover:underline">Open</Link></>],
            ['Payment Disputes', <>Chargebacks and payment disputes raised against your account: Total Disputed, Open Disputes and Resolved cards; statuses Open, Pending, Under Review, Won, Lost, Resolved. “View” opens Dispute Details with the deadline, customer claim and bank reference; “Download Record” saves it. If you have a concern, contact support. <Link href="/subscription/dispute-history" className="text-brand-blue hover:underline">Open</Link></>],
          ]} />
        </Section>

        <Section title="Unit Disputes" last>
          <NavPath items={['Current Plan', 'Unit Disputes']} href="/subscription/unit-disputes" />
          <P>
            Ask for units back when a session or charge failed because of a problem on the platform. The Unit Disputes list is also the <strong>Unit Disputes</strong> tab in Support Tickets.
            Seeing it needs the view-usage permission; filing needs the Upgrade Plan permission (“You do not have permission to request unit refunds”).
          </P>
          <Step number={1} title="Open the ⋮ menu on the charged item and click &quot;Request unit refund&quot;">
            <p>It is on assessment and AI interview results and invitation rows. Or open the form from the list and pick the interview, assessment, scoring or resume upload (filter by AI Interviews, Assessments, Resume Scoring or Resume Storage). Items that can’t be picked say “Can’t be disputed”, “Already refunded” or “Dispute open”.</p>
          </Step>
          <Step number={2} title="Say why, describe what went wrong and click &quot;Send dispute&quot;">
            <p>Choose a reason that fits the charge (such as Platform error, Technical problem, Session was interrupted or Charged by mistake), describe what happened (at least 10 characters) and confirm the units. If approved, the units go back to your balance.</p>
          </Step>
          <Features items={[
            <>You get a <strong>Reference</strong> to quote to support. The list shows All Disputes, Under Review and Decided cards; statuses are Under review, Approved or Not approved, with any review note and the units restored.</>,
            'A dispute that is already open for the same charge can’t be filed again.',
          ]} />
        </Section>
      </>
    ),
  },

  'notifications-chat': {
    id: 'notifications-chat',
    title: 'Notifications & Team Chat',
    subtitle: 'Your alerts, and chatting with your team',
    category: 'support',
    readTime: '3 min',
    icon: MessageCircle,
    keywords: 'notifications bell alerts unread mark read delete chat team chat direct message units low billing',
    content: (
      <>
        <Section title="Notifications">
          <NavPath items={['Header', 'Bell', 'View all']} href="/notifications" />
          <P>The bell shows new alerts; the Notifications page keeps all of them.</P>
          <Features items={[
            'Filter by category: Resumes, Assessments, Candidates, Team, Chat, System and Billing.',
            'Click a notification to open the page it is about. “Mark all read” clears the unread count; you can also delete notifications one by one or in bulk.',
            'Billing alerts (payments, plan changes, units running low or used up) go to the account owner and people whose role covers billing.',
          ]} />
          <Tip type="tip">Choose which alerts you get under Profile Settings → Notifications.</Tip>
        </Section>
        <Section title="Team Chat" last>
          <NavPath items={['Header', 'Chat icon']} href="/chat" />
          <Features items={[
            <><strong>Teams</strong> are group chats for each team. <strong>Direct messages</strong> are one-to-one chats with a colleague.</>,
            'Messages arrive instantly; the chat icon in the header shows how many are unread.',
            'You can delete your own message for everyone within 24 hours of sending it.',
          ]} />
        </Section>
      </>
    ),
  },

  'support-security': {
    id: 'support-security',
    title: 'Support, Security & Audit Logs',
    subtitle: 'Get help, protect your account and review activity',
    category: 'support',
    readTime: '4 min',
    icon: ShieldCheck,
    keywords: 'support tickets new ticket new request my requests team support tickets forward to support kanban table priority urgent category unit disputes help desk two-factor 2fa authenticator sessions password audit log audit trail activity notifications profile settings',
    content: (
      <>
        <Section title="Getting help">
          <NavPath items={['Support', 'Support Tickets']} href="/support-tickets" />
          <CardGrid items={[
            ['Support Tickets', <>One page for every role. The account owner sees <strong>My Support Tickets</strong> (to the Talent72 team), <strong>Team Support Tickets</strong> (requests from your users) and <strong>Unit Disputes</strong>; everyone else sees <strong>My Requests</strong> (to their administrator) and Unit Disputes. Unit Disputes is greyed without usage access. <Link href="/support-tickets" className="text-brand-blue hover:underline">Open</Link></>],
            ['Help Desk', <>For users who are not the account owner: ask your own administrator for access or help inside your organisation. <Link href="/help-desk" className="text-brand-blue hover:underline">Open</Link></>],
          ]} />
        </Section>

        <Section title="Raising and following a ticket">
          <Step number={1} title="Click &quot;New ticket&quot; (or &quot;New request&quot; under My Requests)">
            <p>The window is <strong>Create Support Ticket</strong> or <strong>Raise a Request</strong>. Enter a <strong>Subject</strong> and <strong>Description</strong> (both required), choose a <strong>Category</strong> and <strong>Priority</strong> (Low, Medium, High — and Urgent for tickets to Talent72), and attach files by clicking, dropping or pasting a screenshot. <strong>“Use a template”</strong> fills the description for common cases such as a bug report or billing question.</p>
          </Step>
          <Step number={2} title="Click &quot;Submit ticket&quot;">
            <p>You are told the ticket number — “We’ll respond within 24 hours” for Talent72 support, “Your administrator will respond soon” for a request. An unsent draft is saved on this device and offered again, with “Discard draft”.</p>
          </Step>
          <Step number={3} title="Follow it to the end">
            <p>Status moves Open → In Progress → Resolved → Closed. Use <strong>Table</strong> or <strong>Kanban</strong> view, and reply from the ticket (“Add a Reply”). On a ticket you can <strong>Close ticket</strong> or <strong>Reopen</strong> it, except on your own My Requests.</p>
          </Step>
          <Features items={[
            'Team Support Tickets (account owner): assign a ticket, then Resolve it, Close ticket, or Forward to support — a forwarded ticket then also appears under My Support Tickets for the Talent72 team.',
            'My Support Tickets also shows the support contact line: support@talent72.ai, 1-800-TALENT-1, Mon-Fri, 9AM-6PM EST.',
          ]} />
          <Tip type="tip">Mark a ticket Urgent only when you or your team cannot use Talent72 at all.</Tip>
        </Section>

        <Section title="Securing your account">
          <NavPath items={['Profile Settings', 'Security Settings']} href="/settings/security" />
          <Features items={[
            <>Turn on <strong>Two-Factor Authentication</strong> with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy).</>,
            <>Review <strong>Active Sessions</strong> and revoke the ones you don’t recognise.</>,
            <>Choose which email and push notifications you receive under <strong>Profile Settings → Notifications</strong>.</>,
            <>Full steps are in <Link href="/help?article=security-settings" className="text-brand-blue hover:underline">Security Settings</Link>.</>,
          ]} />
        </Section>

        <Section title="Audit logs" last>
          <RefTable head={['Page', 'Shows']} rows={[
            ['Audit Log', 'Audited actions and live activity across your organisation (Profile menu → Audit Log)'],
            ['Audit Trail', 'Every change with user, module, status and units used — account owner only'],
          ]} />

          <NavPath items={['Audit Trail']} href="/audits/trail" />
          <P>
            Audit Trail is a record of what was done in your workspace, by whom and when. Use it to answer
            “who changed this?” and to check where units were used. Only the account owner (tenant admin) sees it in the menu.
          </P>
          <Step number={1} title="Read the summary cards">
            <p>The top row shows <strong>Total Actions</strong>, <strong>Active Users</strong>, <strong>Action Types</strong> and <strong>Entity Types</strong> for the period you have selected.</p>
          </Step>
          <Step number={2} title="Narrow the list with filters">
            <p>Use <strong>All Actions</strong>, <strong>All Entities</strong>, <strong>All Users</strong> and <strong>All Error Codes</strong> to pick one value each, and the <strong>From date</strong> / <strong>To date</strong> boxes for a date range.</p>
          </Step>
          <Step number={3} title="Read each row">
            <RefTable head={['Column', 'Meaning']} rows={[
              ['User', 'Who did it. Candidates have no user ID, so none is shown for them.'],
              ['Action', 'What was done.'],
              ['Details', 'A short description of the change.'],
              ['Status', 'Whether the action succeeded.'],
              ['Error Origin / Error Code', 'Filled in when the action failed: where the failure came from and its code.'],
              ['Refund Flag', 'Marks records that are linked to a refund of units.'],
              ['Units', 'Units used by the action.'],
            ]} />
            <p>Click <strong>View details</strong> on a row to open the full record.</p>
          </Step>
          <Step number={4} title="Export records">
            <p>Click <strong>Export</strong> and choose CSV or Excel. A window lets you pick the date range (a preset number of days, or a custom From/To) and which columns to include, then download the file. Use <strong>Refresh</strong> to reload the list.</p>
          </Step>
          <Tip type="info">
            Activity Logs, the live activity view, is opened from a quick link on the Audit Trail page.
          </Tip>
        </Section>
      </>
    ),
  },
};

const categories = [
  { id: 'all', name: 'All Articles', icon: Book },
  { id: 'basics', name: 'Getting Started', icon: Lightbulb },
  { id: 'recruitment', name: 'Recruitment', icon: Briefcase },
  { id: 'evaluation', name: 'Assessments & Interviews', icon: ClipboardCheck },
  { id: 'organization', name: 'Organization', icon: Users },
  { id: 'billing', name: 'Billing', icon: CreditCard },
  { id: 'support', name: 'Support & Security', icon: LifeBuoy },
];

const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

const matchesQuery = (article: Article, query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = `${article.title} ${article.subtitle} ${article.keywords}`.toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
};

export default function HelpCenterPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const articleId = searchParams.get('article');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [toc, setToc] = useState<{ id: string; text: string }[]>([]);
  const [activeToc, setActiveToc] = useState('');
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);
  const articleRef = useRef<HTMLDivElement>(null);

  const allArticles = Object.values(helpArticles);
  const selectedArticle = articleId ? helpArticles[articleId] : null;

  // "/" jumps to the search box on the list page.
  useEffect(() => {
    if (articleId) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (e.key === '/' && !typing) { e.preventDefault(); document.getElementById('help-search')?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [articleId]);

  // Article page: build "On this page" from the section headings, track the one being read,
  // the reading progress, and when to show "back to top".
  useEffect(() => {
    if (!articleId) return;
    const root = articleRef.current;
    if (!root) return;
    const heads = Array.from(root.querySelectorAll<HTMLElement>('section > h2'));
    heads.forEach((h, i) => { h.id = `sec-${i}`; h.classList.add('scroll-mt-24'); });
    setToc(heads.map((h, i) => ({ id: `sec-${i}`, text: h.textContent ?? '' })));
    setActiveToc(heads[0]?.id ?? '');
    const io = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (seen[0]) setActiveToc(seen[0].target.id);
      },
      { rootMargin: '-90px 0px -65% 0px' },
    );
    heads.forEach((h) => io.observe(h));
    const onScroll = () => {
      const r = root.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      setProgress(total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0);
      setShowTop(window.scrollY > 600);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); };
  }, [articleId]);

  const filteredArticles = allArticles.filter(
    (article) => matchesQuery(article, searchQuery) && (selectedCategory === 'all' || article.category === selectedCategory),
  );

  // Link to an article that doesn't exist (old bookmark, typo).
  if (articleId && !selectedArticle) {
    return (
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
          <div className="tf-page-sheet">
            <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Help Center', href: '/help' }]} />
            <div className="tf-card-soft p-8 text-center">
              <Search className="w-10 h-10 mx-auto mb-3 text-gray-300 dark:text-slate-600" />
              <h1 className="tf-section-title mb-1">Article not found</h1>
              <p className="tf-body-muted mb-5">This help article may have moved or been renamed.</p>
              <button onClick={() => router.push('/help')} className="tf-btn-primary inline-flex items-center gap-2">
                <ArrowLeft className="w-4 h-4" />
                Back to Help Center
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (selectedArticle) {
    const sameCategory = allArticles.filter((a) => a.id !== selectedArticle.id && a.category === selectedArticle.category);
    const others = allArticles.filter((a) => a.id !== selectedArticle.id && a.category !== selectedArticle.category);
    const related = [...sameCategory, ...others].slice(0, 2);

    return (
      <main className="tf-page">
        <div className="fixed inset-x-0 top-0 z-40 h-0.5 bg-transparent" aria-hidden>
          <div className="h-full origin-left bg-brand-blue transition-transform duration-150 motion-reduce:transition-none motion-reduce:transition-none" style={{ transform: `scaleX(${progress})` }} />
        </div>
        <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Help Center', href: '/help' }, { label: selectedArticle.title }]} />
          <button
            onClick={() => router.push('/help')}
            className="inline-flex items-center gap-2 text-sm sm:text-base text-gray-600 dark:text-slate-400 hover:text-brand-blue mb-4 group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
            <span>Back to Help Center</span>
          </button>

          <div className="mb-5 flex flex-col gap-4 rounded-xl border border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 p-4 shadow-sm shadow-brand-blue/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10">
                <selectedArticle.icon className="h-5 w-5 text-brand-blue" />
              </div>
              <div className="min-w-0">
                <h1 className="tf-page-title">{selectedArticle.title}</h1>
                <p className="mt-0.5 tf-body-secondary">{selectedArticle.subtitle}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 tf-body-muted">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {selectedArticle.readTime} read
              </span>
              <span className="px-2 py-0.5 bg-gray-100 dark:bg-slate-800 rounded-full text-gray-700 dark:text-slate-300">{categoryName(selectedArticle.category)}</span>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_220px]">
            <div ref={articleRef} className="tf-card-soft p-5 sm:p-8 md:p-10 min-w-0">
              {selectedArticle.content}
            </div>
            {toc.length > 1 && (
              <aside className="hidden xl:block" aria-label="On this page">
                <div className="sticky top-24">
                  <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    <ListTree className="w-4 h-4" aria-hidden /> On this page
                  </p>
                  <ul className="space-y-0.5 border-l border-gray-200 dark:border-slate-700">
                    {toc.map((t) => (
                      <li key={t.id}>
                        <a
                          href={`#${t.id}`}
                          className={`-ml-px block border-l-2 py-1.5 pl-3 text-sm transition-colors ${
                            activeToc === t.id
                              ? 'border-brand-blue font-medium text-brand-blue'
                              : 'border-transparent text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {t.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            )}
          </div>

          {related.length > 0 && (
            <div className="mt-10">
              <h3 className="tf-section-title mb-4">Keep reading</h3>
              <div className="tf-grid-2">
                {related.map((article) => (
                  <button
                    key={article.id}
                    onClick={() => router.push(`/help?article=${article.id}`)}
                    className="p-4 sm:p-5 tf-card-soft hover:border-brand-blue/30 hover:shadow-md transition-all motion-reduce:transition-none text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 transition-colors">
                        <article.icon className="h-5 w-5 text-brand-blue" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-gray-900 dark:text-slate-50 group-hover:text-brand-blue">{article.title}</h4>
                        <p className="tf-body-muted mt-0.5">{article.readTime} read</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        </div>
        {showTop && (
          <IconButton label="Back to top"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-5 right-5 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg hover:bg-gray-50 dark:hover:bg-slate-800 max-md:bottom-0 max-md:right-1/2 max-md:translate-x-1/2 max-md:h-8 max-md:w-16 max-md:items-end max-md:rounded-b-none max-md:rounded-t-full max-md:border-b-0 max-md:pb-1"
          >
            <ArrowUp className="w-4 h-4" />
          </IconButton>
        )}
      </main>
    );
  }

  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Help Center' }]} />
        <div className="mb-6 overflow-hidden rounded-2xl border border-gray-100 dark:border-slate-700/60 bg-gradient-to-br from-brand-blue/10 via-white to-white dark:from-brand-blue/15 dark:via-slate-900 dark:to-slate-900 p-5 sm:p-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-gray-600 dark:text-slate-400">
              <LifeBuoy className="h-3.5 w-3.5 text-brand-blue" aria-hidden /> Help Center
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-gray-900 dark:text-slate-50">How can we help you today?</h1>
            <p className="mt-1.5 tf-body-secondary">Find answers, step-by-step guides and tutorials — {allArticles.length} articles.</p>
            <div className="relative mt-5">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-slate-500" />
              <input
                id="help-search"
                type="text"
                placeholder="Search help, e.g. units, invite, version  (press / to focus)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search help articles"
                className="tf-input h-12 rounded-xl pl-10 pr-10 text-base shadow-sm"
              />
              {searchQuery && (
                <IconButton bare label="Clear search"
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-gray-500 hover:text-gray-600 dark:hover:text-slate-300"
                >
                  <X className="w-4 h-4" />
                </IconButton>
              )}
            </div>
            {!searchQuery && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-slate-400">Popular:</span>
                {['units', 'invite candidates', 'scoring', 'roles', 'invoice'].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setSearchQuery(term)}
                    className="rounded-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs text-gray-700 dark:text-slate-300 transition-colors hover:border-brand-blue/30 hover:text-brand-blue"
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 mb-5 overflow-x-auto scrollbar-hide -mx-1 px-1 justify-start sm:flex-wrap">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`inline-flex items-center justify-center gap-2 h-10 px-3 sm:px-5 rounded-full text-sm transition-all font-medium whitespace-nowrap flex-shrink-0 ${
                selectedCategory === category.id
                  ? 'bg-brand-blue text-white shadow-md shadow-brand-blue/25 ring-1 ring-white/10'
                  : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border border-gray-200 dark:border-slate-700 hover:border-brand-blue/30 hover:text-brand-blue'
              }`}
            >
              <category.icon className="w-4 h-4" />
              {category.name}
              <span className={`rounded-full px-1.5 text-xs ${selectedCategory === category.id ? 'bg-white/20' : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400'}`}>
                {category.id === 'all' ? allArticles.length : allArticles.filter((a) => a.category === category.id).length}
              </span>
            </button>
          ))}
        </div>

        <div className="tf-grid-3 mb-5">
          <button
            onClick={() => router.push('/help?article=getting-started')}
            className="p-4 sm:p-6 tf-card-soft hover:border-brand-blue/30 hover:shadow-md transition-all motion-reduce:transition-none text-left"
          >
            <Lightbulb className="w-6 h-6 sm:w-8 sm:h-8 mb-2 sm:mb-3 text-brand-blue" />
            <div className="tf-section-title sm:text-lg">Quick Start Guide</div>
            <div className="tf-body-muted mt-0.5 sm:mt-1">New to Talent72? Start here</div>
          </button>
          <button
            onClick={() => router.push('/support-tickets')}
            className="p-4 sm:p-6 tf-card-soft hover:border-brand-blue/30 hover:shadow-md transition-all motion-reduce:transition-none text-left"
          >
            <MessageCircle className="w-6 h-6 sm:w-8 sm:h-8 mb-2 sm:mb-3 text-brand-blue" />
            <div className="tf-section-title sm:text-lg">Contact Support</div>
            <div className="tf-body-muted mt-0.5 sm:mt-1">Raise a ticket with our team</div>
          </button>
          <button
            onClick={() => router.push('/settings/general-settings')}
            className="p-4 sm:p-6 tf-card-soft hover:border-brand-blue/30 hover:shadow-md transition-all motion-reduce:transition-none text-left"
          >
            <Settings className="w-6 h-6 sm:w-8 sm:h-8 mb-2 sm:mb-3 text-brand-blue" />
            <div className="tf-section-title sm:text-lg">Profile Settings</div>
            <div className="tf-body-muted mt-0.5 sm:mt-1">Profile, notifications and security</div>
          </button>
        </div>

        <div className="mb-5">
          <h2 className="tf-section-title sm:text-lg lg:text-xl mb-4 sm:mb-6">
            {searchQuery.trim() ? 'Search results' : categoryName(selectedCategory)}
            <span className="text-gray-500 dark:text-slate-500 font-normal ml-2">({filteredArticles.length})</span>
          </h2>

          {filteredArticles.length === 0 ? (
            <div className="text-center py-16 text-gray-500 dark:text-slate-500">
              <Search className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p className="text-lg mb-2">No articles found{searchQuery.trim() ? ` for "${searchQuery.trim()}"` : ''}</p>
              <button
                onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                className="text-brand-blue hover:underline text-sm"
              >
                Show all articles
              </button>
            </div>
          ) : (
            <div className="tf-grid-3">
              {filteredArticles.map((article) => (
                <button
                  key={article.id}
                  onClick={() => router.push(`/help?article=${article.id}`)}
                  className="p-4 sm:p-5 tf-card-soft hover:border-brand-blue/30 hover:shadow-md transition-all motion-reduce:transition-none text-left group"
                >
                  <div className="flex items-start gap-3 sm:gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
                      <article.icon className="h-5 w-5 text-brand-blue" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 dark:text-slate-50 group-hover:text-brand-blue mb-1 line-clamp-2">
                        {article.title}
                      </h3>
                      <p className="tf-body-muted line-clamp-2 mb-1.5">{article.subtitle}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tf-body-muted">
                        <span className="inline-flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{article.readTime}</span>
                        <span className="rounded-full bg-gray-100 dark:bg-slate-800 px-2 py-0.5 text-gray-700 dark:text-slate-300">{categoryName(article.category)}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-500 dark:text-slate-500 group-hover:text-brand-blue group-hover:translate-x-1 transition-all flex-shrink-0 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="tf-card-soft p-4 sm:p-5">
          <h2 className="tf-section-title mb-6">Still need help?</h2>
          <div className="tf-grid-2">
            <a
              href="mailto:support@talent72.ai"
              className="flex items-center gap-4 p-5 bg-brand-blue/[0.04] dark:bg-brand-blue/10 ring-1 ring-brand-blue/10 dark:ring-brand-blue/20 rounded-xl hover:bg-brand-blue/[0.08] dark:hover:bg-brand-blue/15 transition-colors"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
                <MessageCircle className="h-5 w-5 text-brand-blue" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 dark:text-slate-50">Email Support</div>
                <div className="text-gray-500 dark:text-slate-400 truncate">support@talent72.ai</div>
              </div>
            </a>
            <button
              onClick={() => router.push('/support-tickets')}
              className="flex items-center gap-4 p-5 bg-brand-blue/[0.04] dark:bg-brand-blue/10 ring-1 ring-brand-blue/10 dark:ring-brand-blue/20 rounded-xl hover:bg-brand-blue/[0.08] dark:hover:bg-brand-blue/15 transition-colors text-left"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
                <FileText className="h-5 w-5 text-brand-blue" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 dark:text-slate-50">Support Ticket</div>
                <div className="text-gray-500 dark:text-slate-400">Track your requests</div>
              </div>
            </button>
          </div>
        </div>
      </div>
      </div>
    </main>
  );
}
