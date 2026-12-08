import Link from "next/link";
import { completeFollowUpAction } from "@/app/(workspace)/applications/actions";
import type { DueFollowUp } from "@/lib/applications";
import { FollowUpDoneButton } from "./FollowUpDoneButton";

function describeDue(daysOverdue: number) {
  if (daysOverdue === 0) return "Due today";
  return daysOverdue === 1 ? "1 day overdue" : `${daysOverdue} days overdue`;
}

export function FollowUpList({ items }: { items: DueFollowUp[] }) {
  return (
    <section className="follow-ups" aria-labelledby="follow-ups-heading">
      <header className="follow-ups-header">
        <h2 id="follow-ups-heading">Follow-ups</h2>
        <span>{items.length === 0 ? "Nothing due" : `${items.length} due`}</span>
      </header>
      {items.length === 0 ? (
        <p className="follow-ups-empty">
          You&apos;re all caught up. Applications show up here when it&apos;s time to follow up.
        </p>
      ) : (
        <ul className="follow-ups-list">
          {items.map((item) => (
            <li className="follow-ups-row" key={item.id}>
              <Link className="follow-ups-link" href={`/applications?edit=${item.id}`}>
                <span className="follow-ups-company">{item.company}</span>
                <span className="follow-ups-role">{item.role}</span>
              </Link>
              <span className={item.daysOverdue > 0 ? "follow-ups-due is-overdue" : "follow-ups-due"}>
                {describeDue(item.daysOverdue)}
              </span>
              <form action={completeFollowUpAction.bind(null, item.id)}>
                <FollowUpDoneButton label={`Mark follow-up for ${item.company}, ${item.role} as done`} />
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
