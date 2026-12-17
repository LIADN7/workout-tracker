const SOURCES = [
  {
    author: 'Everkinetic',
    href: 'https://commons.wikimedia.org/wiki/File:Machine_bench_press_1.svg',
    licence: 'CC BY-SA 3.0',
    licenceHref: 'https://creativecommons.org/licenses/by-sa/3.0/deed.he',
    subject: 'איורי התרגילים',
  },
  {
    author: 'Pk0001',
    href: 'https://commons.wikimedia.org/wiki/File:Plank_exercise.svg',
    licence: 'CC BY-SA 4.0',
    licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/deed.he',
    subject: 'איור הפלאנק',
  },
  {
    author: 'CFCF',
    href: 'https://commons.wikimedia.org/wiki/File:Standing-calf-raises-1.svg',
    licence: 'CC BY-SA 4.0',
    licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/deed.he',
    subject: 'איורי הרמת העקבים, לפי Everkinetic',
  },
] as const;

const DETAILS_URL = 'https://github.com/LIADN7/workout-tracker/blob/main/docs/exercise-images.md';

/** Attribution required by the licences of the bundled illustrations. */
export function ImageCredits() {
  return (
    <section className="card credits" aria-labelledby="credits-title">
      <h2 id="credits-title">קרדיט לאיורים</h2>
      {SOURCES.map(({ author, href, licence, licenceHref, subject }) => (
        <p key={author}>
          {subject}:{' '}
          <a href={href} rel="noreferrer">
            <bdi>{author}</bdi>
          </a>{' '}
          דרך ויקישיתוף, ברישיון{' '}
          <a href={licenceHref} rel="noreferrer">
            <bdi>{licence}</bdi>
          </a>
          , ללא שינויים.
        </p>
      ))}
      <p>
        <a href={DETAILS_URL} rel="noreferrer">
          המקור של כל איור
        </a>
      </p>
    </section>
  );
}
