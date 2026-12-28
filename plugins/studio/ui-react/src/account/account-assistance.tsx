/** @jsxImportSource react */
import { Textarea } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { useRoomPlan } from "../use-room-plan";
import {
  AccountButton,
  AccountDetailSection,
  AccountNote,
} from "./account-primitives";

/** What the brain may know of them when they ask it something privately. */
export function AccountAssistance(): ReactElement | null {
  const { plan, save } = useRoomPlan();
  const [draft, edit] = useState<string>();
  const [isWorking, setWorking] = useState(false);
  const [notice, tell] = useState("");
  // A brain that cannot keep it to itself does not ask for it.
  if (!plan) return null;
  const text = draft ?? plan.profile;
  const keep = async (next: string): Promise<void> => {
    setWorking(true);
    const isKept = await save({
      kind: "profile",
      revision: plan.revision,
      text: next,
    });
    setWorking(false);
    if (isKept) edit(undefined);
    tell(
      isKept
        ? "Saved."
        : "Could not confirm. Check the text and save it again.",
    );
  };
  return (
    <AccountDetailSection
      title="How the brain helps you"
      description="Your responsibilities, your interests, and how you like an answer."
      stacked
    >
      <Textarea
        aria-label="How the brain helps you"
        placeholder="I handle logistics. Lead with dates and delivery risks."
        value={text}
        maxLength={600}
        onChange={(event) => {
          edit(event.target.value);
          tell("");
        }}
      />
      <div>
        <AccountButton
          disabled={isWorking || text.trim() === plan.profile}
          onClick={() => void keep(text)}
        >
          Save
        </AccountButton>
        {plan.profile && (
          <AccountButton disabled={isWorking} onClick={() => void keep("")}>
            Forget this
          </AccountButton>
        )}
      </div>
      <AccountNote>
        Only you can read it, and the brain keeps it encrypted. It is used when
        you tick “Use what my account says about me” while asking privately in a
        room, and nowhere else.
      </AccountNote>
      <p role="status">{notice}</p>
    </AccountDetailSection>
  );
}
