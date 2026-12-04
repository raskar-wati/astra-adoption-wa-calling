import { useEffect, useRef } from 'react';
import { AstraLogo } from './AstraLogo';
import { ChatBubble } from './ChatBubble';
import { SystemMessage } from './SystemMessage';
import { AiActivityBlock, HandoffNoteCard } from './AiActivity';
import { AI_AGENTS, AiConversation, TimelineItem } from '../lib/aiInbox';

// A conversation's timeline in the "Wati shows what Astra is doing" inbox:
// customer and team messages in the usual bubbles, with the agent signing its
// own as "{agent} · AI" (R2.7), plus the team-only items — internal notes,
// system events with the real actor, the AI activity block, failed actions
// and the handoff note.

function EventLine({ text, at }: { text: string; at: string }) {
  // Events an AI agent caused carry its mark, as the actor (R2.7).
  const byAi = Object.values(AI_AGENTS).some((a) => text.startsWith(a.name));
  return (
    <SystemMessage at={at} icon={byAi ? <AstraLogo className="size-[13px]" variant="brand" /> : undefined}>
      {text}
    </SystemMessage>
  );
}

function InternalNote({ text, by, at }: { text: string; by: string; at: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-xs lg:max-w-md rounded-lg rounded-tr-none border border-[#f5d98b] bg-[#fffaeb] px-3 lg:px-4 py-2">
        <p className="text-[11px] font-semibold text-[#8a5a00] mb-[2px]">Internal note</p>
        <p className="text-[14px] text-[#333333]">{text}</p>
        <p className="text-xs mt-1 text-[#8a5a00]/80">{by} · {at}</p>
      </div>
    </div>
  );
}

/** The AI agent is writing a reply: three dots in an agent-side bubble. */
function TypingIndicator({ agent }: { agent: string }) {
  return (
    <div className="flex justify-end" role="status" aria-label={`${agent} is typing`}>
      <div className="rounded-lg rounded-tr-none bg-[#DCF0E4] px-4 py-[10px]">
        <div className="flex items-center gap-[4px] h-[20px]">
          {[0, 150, 300].map((d) => (
            <span
              key={d}
              className="size-[6px] rounded-full bg-[#6a8f78] animate-bounce"
              style={{ animationDelay: `${d}ms`, animationDuration: '1s' }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function AiConversationTimeline({ conversation }: { conversation: AiConversation }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [conversation.timeline.length, conversation.id, conversation.aiTyping]);

  const session = (id: string) => conversation.sessions.find((s) => s.id === id);

  const renderItem = (item: TimelineItem) => {
    switch (item.kind) {
      case 'message': {
        if (item.from === 'customer') {
          return (
            <div key={item.id} className="flex justify-start">
              <ChatBubble sender="customer" channel="WhatsApp" timestamp={item.at}>{item.text}</ChatBubble>
            </div>
          );
        }
        const signature = item.from === 'ai'
          ? `${AI_AGENTS[item.agentId!].name} · AI · ${item.at}`
          : `${item.by} · ${item.at}`;
        return (
          <div key={item.id} className="flex justify-end">
            <ChatBubble sender="agent" channel="WhatsApp" timestamp={signature}>{item.text}</ChatBubble>
          </div>
        );
      }
      case 'note':
        return <InternalNote key={item.id} text={item.text} by={item.by} at={item.at} />;
      case 'event':
        return <EventLine key={item.id} text={item.text} at={item.at} />;
      case 'session': {
        const s = session(item.sessionId);
        if (!s) return null;
        return <AiActivityBlock key={item.id} session={s} />;
      }
      case 'failed':
        // Drawn by its session's activity line, which hides it while open.
        return null;
      case 'handoffNote':
        return <HandoffNoteCard key={item.id} note={item.note} />;
      default:
        return null;
    }
  };

  // aiSpan markers are kept in the data but no longer drawn (the side line was removed).
  return (
    <div className="space-y-4">
      {conversation.timeline.map(renderItem)}
      {conversation.aiTyping && conversation.assignee.kind === 'ai' && (
        <TypingIndicator agent={AI_AGENTS[conversation.assignee.agentId].name} />
      )}
      <div ref={endRef} />
    </div>
  );
}

export default AiConversationTimeline;
