import { useState } from 'react';
import type { EventItem } from '../../data/mockData';
import type { CommitmentRow, MemberHub } from '../memberHub';
import EventAnswersModal from './EventAnswersModal';

/**
 * Registers a member for an event, popping up the organiser's custom questions first when
 * the event has any (`event.regFields`); otherwise registers instantly, same as before.
 * Render the returned `modal` once near the event list that uses `register`. Failures still
 * surface the normal way: `hub.registerEvent` reports them through the dashboard's toast.
 */
export function useEventRegister(hub: MemberHub) {
  const [target, setTarget] = useState<EventItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [after, setAfter] = useState<((status: CommitmentRow['status'] | null) => void) | null>(null);

  const register = (event: EventItem, onDone?: (status: CommitmentRow['status'] | null) => void) => {
    if (event.regFields && event.regFields.length > 0) {
      setTarget(event);
      setAfter(() => onDone ?? null);
      return;
    }
    void hub.registerEvent(event.id).then((status) => onDone?.(status));
  };

  const modal = target ? (
    <EventAnswersModal
      title={target.title}
      fields={target.regFields ?? []}
      busy={busy}
      onCancel={() => setTarget(null)}
      onSubmit={async (answers) => {
        setBusy(true);
        const status = await hub.registerEvent(target.id, answers);
        setBusy(false);
        setTarget(null);
        after?.(status);
      }}
    />
  ) : null;

  return { register, modal };
}
