import { setFollowUpEmailsAction } from "@/app/(workspace)/profile/actions";

export function ReminderSettings({ enabled }: { enabled: boolean }) {
  return (
    <section className="profile-card profile-reminders" aria-labelledby="reminders-heading">
      <header className="profile-card-header">
        <h2 id="reminders-heading">Email reminders</h2>
        <p>One email on days when an application is due for a follow-up. Nothing on other days.</p>
      </header>
      <div className="profile-reminders-row">
        <p className="profile-reminders-state">
          Follow-up emails are <strong>{enabled ? "on" : "off"}</strong>.
        </p>
        <form action={setFollowUpEmailsAction.bind(null, !enabled)}>
          <button className="button button-secondary" type="submit">
            {enabled ? "Turn off follow-up emails" : "Turn on follow-up emails"}
          </button>
        </form>
      </div>
    </section>
  );
}
