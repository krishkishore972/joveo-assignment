import { Scout } from "./scout";
import styles from "./page.module.css";

export default function Home() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Joveo technical assessment</p>
        <h1 className={styles.title}>Talent Market Scout</h1>
        <p className={styles.lead}>
          Describe a role and a location. Scout reads live job adverts, weighs
          what employers actually ask for, and returns an evidence-backed hiring
          brief you can download as JSON or Markdown.
        </p>
      </header>

      <main className={styles.main}>
        <Scout />
      </main>

      <footer className={styles.footer}>
        Job adverts come from the Adzuna API. Adverts are a sample of the
        market, not a census, and the brief states its own limits.
      </footer>
    </div>
  );
}
