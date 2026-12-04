// "Wati shows what Astra is doing" (PRD · Wati × Astra, R1 and R2).
//
// The inbox data for conversations an Astra agent works in: who the assignee
// is, whether the AI is handling or has handed over, the AI's sessions and the
// actions it took in each, the handoff note, and the timeline the teammate
// reads. The rules that turn actions into the timeline's three levels live
// here too, so they stay plain functions with no UI in them.

// --- People ----------------------------------------------------------------

export interface AiAgent {
  id: string;
  name: string;
}

// Agents go by their template name only (Sales agent, Support agent, …).
export const AI_AGENTS: Record<string, AiAgent> = {
  sales: { id: 'sales', name: 'Sales agent' },
  support: { id: 'support', name: 'Support agent' },
  booking: { id: 'booking', name: 'Booking agent' },
};

export const TEAMS = ['Sales team', 'Support team'] as const;
export const TEAMMATES = ['Ivy Li', 'Chloe Huang', 'Jeff He', 'Nhi Luong'] as const;

/** The teammate using the prototype. */
export const ME = 'Ivy Li';

export type Assignee =
  | { kind: 'ai'; agentId: string }
  | { kind: 'team'; name: string }
  | { kind: 'teammate'; name: string };

export function assigneeName(a: Assignee): string {
  return a.kind === 'ai' ? AI_AGENTS[a.agentId].name : a.name;
}

// --- What the agent did -------------------------------------------------------

/**
 * Action types the agent platform reports. Each is marked as changing
 * something or read-only when it's defined; read-only ones never reach the
 * timeline (R2.2), so they aren't modelled here.
 */
export type ActionType =
  | 'update_contact'
  | 'sheets_add_row'
  | 'hubspot_update'
  | 'slack_post'
  | 'shopify_checkout'
  | 'score_lead'
  | 'handover';

/** Level-1 phrase for each action type, as in "{agent} updated the contact". */
const PHRASE: Record<ActionType, string> = {
  update_contact: 'updated the contact',
  sheets_add_row: 'added a row in Google Sheets',
  hubspot_update: 'updated the HubSpot contact',
  slack_post: 'posted to Slack',
  shopify_checkout: 'created a Shopify checkout link',
  score_lead: 'scored the lead',
  handover: 'handed over',
};

/** Level-2 short label for each action type. */
const LABEL: Record<ActionType, string> = {
  update_contact: 'Updated contact',
  sheets_add_row: 'Added a row in Google Sheets',
  hubspot_update: 'Updated HubSpot contact',
  slack_post: 'Posted to Slack',
  shopify_checkout: 'Created a Shopify checkout link',
  score_lead: 'Scored the lead',
  handover: 'Handed over',
};

export interface FieldChange {
  field: string;
  from?: string;
  to: string;
}

export interface AiAction {
  id: string;
  type: ActionType;
  /** What it acted on, shown after the label: fields, a sheet, a team. */
  target: string;
  status: 'done' | 'failed';
  at: string;
  /** Level 3: what changed, field by field. */
  changes: FieldChange[];
  /** For a failed action: one sentence on what went wrong and what to do. */
  failure?: string;
}

export interface AiSession {
  id: string;
  agentId: string;
  startedAt: string;
  endedAt?: string;
  actions: AiAction[];
}

/** Level 2 row: consecutive actions of the same type and status merge. */
export interface ActionRow {
  key: string;
  type: ActionType;
  label: string;
  count: number;
  targets: string;
  status: 'done' | 'failed';
  at: string;
  actions: AiAction[];
}

export function actionRows(actions: AiAction[]): ActionRow[] {
  const rows: ActionRow[] = [];
  for (const a of actions) {
    const last = rows[rows.length - 1];
    if (last && last.type === a.type && last.status === a.status) {
      last.count += 1;
      last.actions.push(a);
      const fields = new Set(last.targets.split(', ').concat(a.target.split(', ')));
      last.targets = [...fields].join(', ');
    } else {
      rows.push({
        key: a.id,
        type: a.type,
        label: LABEL[a.type],
        count: 1,
        targets: a.target,
        status: a.status,
        at: a.at,
        actions: [a],
      });
    }
  }
  return rows;
}

/**
 * Level 1: the agent, how many actions it took, and the failed count — built
 * by rules from the session's actions. (Simplified from the PRD's R2.3, which
 * names the first two actions; the list underneath names them all.)
 */
export function sessionSummary(session: AiSession): { text: string; failed: number } {
  const agent = AI_AGENTS[session.agentId].name;
  const n = session.actions.length;
  const failed = session.actions.filter((a) => a.status === 'failed').length;
  if (n === 0) {
    return {
      text: session.endedAt ? `${agent} replied without changing anything` : `${agent} is working on this conversation`,
      failed: 0,
    };
  }
  return { text: `${agent} took ${n} ${n === 1 ? 'action' : 'actions'}`, failed };
}

/** For the failed line: "{agent} couldn't update the HubSpot contact". */
const INFINITIVE: Record<ActionType, string> = {
  update_contact: 'update the contact',
  sheets_add_row: 'add a row in Google Sheets',
  hubspot_update: 'update the HubSpot contact',
  slack_post: 'post to Slack',
  shopify_checkout: 'create a Shopify checkout link',
  score_lead: 'score the lead',
  handover: 'hand over',
};

export function failedLine(agentId: string, action: AiAction): string {
  return `${AI_AGENTS[agentId].name} couldn't ${INFINITIVE[action.type]}`;
}

export function astraLogsUrl(sessionId: string, actionId?: string): string {
  return `https://app.astra.ai/runs/${sessionId}${actionId ? `#${actionId}` : ''}`;
}

// --- The handoff note ---------------------------------------------------------

export interface HandoffNote {
  agentId: string;
  at: string;
  reason: string;
  collected?: string;
  promised?: string;
  openQuestions?: string;
  signals?: string;
}

/** The note's parts in order, with empty ones left out (R1.8, AC-1.14). */
export function noteParts(note: HandoffNote): { label: string; text: string }[] {
  return [
    { label: 'Reason', text: note.reason },
    { label: 'Collected', text: note.collected },
    { label: 'Promised', text: note.promised },
    { label: 'Open questions', text: note.openQuestions },
    { label: 'Signals and risks', text: note.signals },
  ].filter((p): p is { label: string; text: string } => !!p.text?.trim());
}

// --- The conversation -----------------------------------------------------------

export type TimelineItem =
  | { kind: 'message'; id: string; from: 'customer' | 'ai' | 'teammate'; text: string; at: string; by?: string; agentId?: string }
  | { kind: 'note'; id: string; text: string; at: string; by: string }
  | { kind: 'session'; id: string; sessionId: string }
  | { kind: 'failed'; id: string; sessionId: string; actionId: string }
  | { kind: 'handoffNote'; id: string; note: HandoffNote }
  | { kind: 'event'; id: string; text: string; at: string }
  /** Invisible: where an AI session's stretch of the thread starts and ends (the side line). */
  | { kind: 'aiSpan'; id: string; sessionId: string; edge: 'start' | 'end' };

export type AiState = 'handling' | 'handedOver' | null;

export interface ContactField {
  label: string;
  value: string;
  /** Written by an agent (R2.9) or last edited by a teammate. */
  setBy?: { name: string; isAi: boolean; at: string; sessionId?: string; actionId?: string };
}

export interface AiConversation {
  id: string;
  name: string;
  phone: string;
  assignee: Assignee;
  aiState: AiState;
  /** Set while handed over and no teammate has replied (R1.4). */
  handoff?: { to: string; reason: string };
  /** Any AI session ever ran here — drives the "AI" chip (R1.5). */
  aiTouched: boolean;
  sessions: AiSession[];
  timeline: TimelineItem[];
  fields: ContactField[];
  lastAt: string;
  unread: boolean;
  /** The AI agent is writing its next reply (shows a typing indicator). */
  aiTyping?: boolean;
}

export function lastCustomerFacingText(c: AiConversation): string {
  for (let i = c.timeline.length - 1; i >= 0; i--) {
    const item = c.timeline[i];
    if (item.kind === 'message') return item.text;
  }
  return '';
}

// --- Seed -----------------------------------------------------------------------

export const BOUTIQUE_ID = 'ananya';

/** The PRD's journey, before the agent has done anything. */
export function boutiqueStart(): AiConversation {
  return {
    id: BOUTIQUE_ID,
    name: 'Ananya Rao',
    phone: '+61 468 806 849',
    assignee: { kind: 'ai', agentId: 'sales' },
    aiState: 'handling',
    aiTouched: true,
    sessions: [{ id: 'run-8841', agentId: 'sales', startedAt: '02:01', actions: [] }],
    timeline: [
      { kind: 'message', id: 'm1', from: 'teammate', by: 'Broadcast', text: 'New this week: the Women New Arrivals edit is here. Reply to shop the collection.', at: '01:58' },
      { kind: 'message', id: 'm2', from: 'customer', text: 'Hi! Love the new arrivals. Do you do bulk orders? I run a small boutique.', at: '02:01' },
      { kind: 'event', id: 'e1', text: 'Routing rule “Broadcast replies” assigned this conversation to Sales agent', at: '02:01' },
      { kind: 'aiSpan', id: 'sp1', sessionId: 'run-8841', edge: 'start' },
      { kind: 'session', id: 's1', sessionId: 'run-8841' },
    ],
    fields: [
      { label: 'Size', value: '—' },
      { label: 'Budget', value: '—' },
      { label: 'Lead Stage', value: 'New' },
    ],
    lastAt: '02:01',
    unread: true,
  };
}

/** Other conversations, so the list and the views have something around the journey. */
export function seedOthers(): AiConversation[] {
  return [
    {
      id: 'daniel',
      name: 'Daniel Okafor',
      phone: '+44 7700 900 412',
      assignee: { kind: 'ai', agentId: 'support' },
      aiState: 'handling',
      aiTouched: true,
      sessions: [{
        id: 'run-8790', agentId: 'support', startedAt: '01:52',
        actions: [{ id: 'a-d1', type: 'update_contact', target: 'Order ID', status: 'done', at: '01:53', changes: [{ field: 'Order ID', from: '—', to: '#40218' }] }],
      }],
      timeline: [
        { kind: 'message', id: 'd1', from: 'customer', text: 'The jacket I ordered is too small. Can I swap it for a larger size?', at: '01:52' },
        { kind: 'aiSpan', id: 'dsp', sessionId: 'run-8790', edge: 'start' },
        { kind: 'session', id: 'ds', sessionId: 'run-8790' },
        { kind: 'message', id: 'd2', from: 'ai', agentId: 'support', text: 'Sorry about that! I can help with an exchange. Could you share your order number?', at: '01:52' },
        { kind: 'message', id: 'd3', from: 'customer', text: 'It’s #40218', at: '01:53' },
        { kind: 'message', id: 'd4', from: 'ai', agentId: 'support', text: 'Thanks, found it. Which size would you like instead?', at: '01:53' },
      ],
      fields: [{ label: 'Order ID', value: '#40218', setBy: { name: 'Support agent', isAi: true, at: '01:53', sessionId: 'run-8790', actionId: 'a-d1' } }],
      lastAt: '01:53',
      unread: true,
    },
    {
      id: 'mira',
      name: 'Mira Kapoor',
      phone: '+91 98201 33456',
      assignee: { kind: 'team', name: 'Sales team' },
      aiState: 'handedOver',
      handoff: { to: 'Sales team', reason: 'Wants to change the delivery address on a paid order' },
      aiTouched: true,
      sessions: [{
        id: 'run-8702', agentId: 'sales', startedAt: '00:41', endedAt: '00:46',
        actions: [{ id: 'a-m1', type: 'handover', target: 'Sales team', status: 'done', at: '00:46', changes: [{ field: 'Reason', to: 'Wants to change the delivery address on a paid order' }] }],
      }],
      timeline: [
        { kind: 'message', id: 'k1', from: 'customer', text: 'I paid for order #39981 but need it delivered to my office instead.', at: '00:41' },
        { kind: 'aiSpan', id: 'ksp', sessionId: 'run-8702', edge: 'start' },
        { kind: 'session', id: 'ks', sessionId: 'run-8702' },
        { kind: 'handoffNote', id: 'kn', note: { agentId: 'sales', at: '00:46', reason: 'Wants to change the delivery address on paid order #39981.', collected: 'New address: 4th floor, Kamala Mills, Lower Parel, Mumbai 400013', openQuestions: 'Check whether the order has shipped before changing the address.' } },
        { kind: 'message', id: 'k2', from: 'ai', agentId: 'sales', text: 'I’ve passed this to our team so they can update the address. They’ll reply here shortly.', at: '00:46' },
        { kind: 'aiSpan', id: 'kspe', sessionId: 'run-8702', edge: 'end' },
        { kind: 'event', id: 'ke', text: 'Sales agent assigned this conversation to Sales team', at: '00:46' },
      ],
      fields: [{ label: 'Lead Stage', value: 'Customer' }],
      lastAt: '00:46',
      unread: true,
    },
    {
      id: 'helena',
      name: 'Helena Brooks',
      phone: '+1 415 555 0199',
      assignee: { kind: 'ai', agentId: 'booking' },
      aiState: 'handling',
      aiTouched: true,
      sessions: [{ id: 'run-8655', agentId: 'booking', startedAt: 'Yesterday', actions: [] }],
      timeline: [
        { kind: 'message', id: 'h1', from: 'customer', text: 'Hello? Is anyone there? I asked to move my appointment an hour ago.', at: 'Yesterday' },
        { kind: 'aiSpan', id: 'hsp', sessionId: 'run-8655', edge: 'start' },
        { kind: 'session', id: 'hs', sessionId: 'run-8655' },
      ],
      fields: [],
      lastAt: 'Yesterday',
      unread: true,
    },
    {
      id: 'zhongnuo',
      name: 'Zhongnuo Yan',
      phone: '+86 138 0013 8000',
      assignee: { kind: 'teammate', name: 'Jeff He' },
      aiState: null,
      aiTouched: false,
      sessions: [],
      timeline: [
        { kind: 'message', id: 'z1', from: 'customer', text: 'Can you resend the invoice for last month?', at: '23:10' },
        { kind: 'message', id: 'z2', from: 'teammate', by: 'Jeff He', text: 'Sure, sending it now.', at: '23:12' },
      ],
      fields: [],
      lastAt: '23:12',
      unread: false,
    },
  ];
}

/** Helena's Booking agent is the one the demo can turn off in Astra (AC-1.10). */
export const DISABLED_AGENT_CONVERSATION = 'helena';
