import { Gift, UserRoundCheck } from "lucide-react";
import { useMemo } from "react";
import type { Customer } from "../types";
import { AppSelect } from "./AppSelect";

export type ReferralAnswer = "" | "yes" | "no";

interface ReferralSelectorProps {
  id: string;
  answer: ReferralAnswer;
  referredByClientId: string;
  candidates: Customer[];
  onAnswerChange: (answer: ReferralAnswer) => void;
  onReferrerChange: (clientId: string) => void;
}

export function referralSelectionComplete(
  answer: ReferralAnswer,
  referredByClientId: string,
) {
  return answer === "no" || (answer === "yes" && Boolean(referredByClientId));
}

export function ReferralSelector({
  id,
  answer,
  referredByClientId,
  candidates,
  onAnswerChange,
  onReferrerChange,
}: ReferralSelectorProps) {
  const options = useMemo(
    () =>
      [...candidates].sort(
        (first, second) =>
          first.name.localeCompare(second.name) ||
          (first.clientNumber ?? "").localeCompare(second.clientNumber ?? ""),
      ),
    [candidates],
  );

  const chooseAnswer = (next: Exclude<ReferralAnswer, "">) => {
    onAnswerChange(next);
    if (next === "no") onReferrerChange("");
  };

  return (
    <fieldset className="referral-selector form-grid-full">
      <legend>
        <Gift size={16} aria-hidden="true" />
        Client referral *
      </legend>
      <div className="referral-selector-row">
        <div
          className="referral-answer-group"
          role="radiogroup"
          aria-label="Was this new client referred by an existing client?"
        >
          <label className={answer === "yes" ? "active" : ""}>
            <input
              type="radio"
              name={`${id}-answer`}
              value="yes"
              checked={answer === "yes"}
              onChange={() => chooseAnswer("yes")}
              required
            />
            <span>Referred</span>
          </label>
          <label className={answer === "no" ? "active" : ""}>
            <input
              type="radio"
              name={`${id}-answer`}
              value="no"
              checked={answer === "no"}
              onChange={() => chooseAnswer("no")}
              required
            />
            <span>Not referred</span>
          </label>
        </div>
        <small className="referral-question">
          Was this new client referred by an existing client?
        </small>
      </div>
      {answer === "yes" ? (
        <div className="referral-client-field">
          <label className="field-label" htmlFor={id}>
            Referring client *
          </label>
          <AppSelect
            id={id}
            className="field-select"
            value={referredByClientId}
            onChange={(event) => onReferrerChange(event.target.value)}
            required
          >
            <option value="" disabled>
              Choose the existing client who referred them
            </option>
            {options.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name} · {client.clientNumber || "Saved client"}
              </option>
            ))}
          </AppSelect>
          {options.length === 0 ? (
            <small className="field-help field-error">
              No existing client is available in this hub yet.
            </small>
          ) : null}
        </div>
      ) : null}
      <div className="referral-manual-note">
        <UserRoundCheck size={15} aria-hidden="true" />
        <span>
          The selected existing client receives one referral in their count. No
          bonus is calculated automatically; staff review and enter it manually.
        </span>
      </div>
    </fieldset>
  );
}
