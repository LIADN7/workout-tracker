import { AppShell } from '../components/AppShell.tsx';

/**
 * Application composition root.
 * Wires feature modules into the shell. Batch 1 has no features yet, so it only renders a
 * technical placeholder in Hebrew.
 */
export function App() {
  return (
    <AppShell
      title="מעקב אימונים"
      tagline="יישום אישי למעקב אחר אימוני כוח"
      footer="שלד טכני · גרסת תשתית"
      skipLinkLabel="דלג לתוכן הראשי"
    >
      <section className="card" aria-labelledby="foundation-heading">
        <p>
          <span className="status-badge">שלד טכני</span>
        </p>
        <h2 id="foundation-heading">התשתית מוכנה</h2>
        <p>זוהי מעטפת בסיסית בלבד. מעקב האימונים עצמו ייבנה בשלבים הבאים.</p>
      </section>
    </AppShell>
  );
}
