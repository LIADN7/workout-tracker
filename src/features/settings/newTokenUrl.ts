import { DATA_REPOSITORY_NAME, DATA_REPOSITORY_OWNER } from '../../domain/dataRepository.ts';

export const TOKEN_EXPIRY_DAYS = 90;

/**
 * GitHub's documented template for a new fine-grained token: it pre-fills the name, the owner,
 * the expiry and the permissions. GitHub has no parameter for choosing repositories, so the user
 * still selects the data repository, and nothing is created until the user generates the token.
 * https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
 */
export function newTokenUrl(): string {
  const parameters = new URLSearchParams({
    name: 'Workout Tracker sync',
    description: `Workout Tracker: read and write workouts in ${DATA_REPOSITORY_NAME} only.`,
    target_name: DATA_REPOSITORY_OWNER,
    expires_in: String(TOKEN_EXPIRY_DAYS),
    contents: 'write',
    metadata: 'read',
  });
  return `https://github.com/settings/personal-access-tokens/new?${parameters}`;
}
